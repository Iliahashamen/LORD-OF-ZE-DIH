import {
  GAME_SOUND_IDS,
  MUSIC_FILES,
  SOUND_CATALOG,
  UI_SOUND_IDS,
  cooldownGroup,
  resolveMusicState,
} from "./catalog";
import { VoicePool, type PoolSlot } from "./pool";
import { attenuate2D, vary, type Listener2D, type PositionalConfig } from "./positional";
import {
  canPlay,
  canPlayGlobal,
  createRateLimitState,
  noteEnd,
  noteStart,
  type RateLimitState,
} from "./rateLimit";
import {
  DEFAULT_SETTINGS,
  type AudioManagerOptions,
  type AudioSettings,
  type BusId,
  type LoadGroup,
  type MixBusId,
  type MusicState,
  type PlayOptions,
  type SoundId,
  type VoiceLang,
} from "./types";
import { applyMuted, applyVolume, normalizeSettings } from "./volume";

type AudioContextCtor = typeof AudioContext;

interface Voice {
  id: SoundId;
  source: AudioBufferSourceNode;
  gain: GainNode;
  panner: StereoPannerNode | null;
  startedAt: number;
  slot: PoolSlot<Voice>;
}

interface PooledNodes {
  gain: GainNode;
  panner: StereoPannerNode | null;
}

interface MusicVoice {
  state: Exclude<MusicState, "none" | "battle">;
  source: AudioBufferSourceNode;
  gain: GainNode;
}

function getAudioContextCtor(): AudioContextCtor | null {
  const w = globalThis as typeof globalThis & {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function decodeAudio(ctx: AudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  const copy = data.slice(0);
  return new Promise((resolve, reject) => {
    let settled = false;
    const ok = (buf: AudioBuffer) => {
      if (!settled) {
        settled = true;
        resolve(buf);
      }
    };
    const fail = (err: unknown) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    };
    try {
      const ret = ctx.decodeAudioData(copy, ok, fail);
      if (ret && typeof ret.then === "function") ret.then(ok, fail);
    } catch (err) {
      fail(err);
    }
  });
}

/**
 * Browser RTS audio: Web Audio buses, Safari unlock, pooling limits,
 * lazy-loaded groups, and music crossfades. No game-engine dependencies.
 */
export class AudioManager {
  private readonly baseUrl: string;
  private readonly positional: PositionalConfig;
  private readonly maxVoices: number;
  private readonly musicCrossfade: number;

  private settings: AudioSettings;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private buses: Record<MixBusId, GainNode> | null = null;
  private readonly pool: VoicePool<Voice>;
  private readonly pooledNodes: PooledNodes[] = [];
  private readonly cooldowns = new Map<SoundId, number>();

  private unlocked = false;
  private unlocking: Promise<void> | null = null;
  private disposed = false;
  private hiddenSuspended = false;

  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly loading = new Map<string, Promise<AudioBuffer | null>>();
  private readonly loadedGroups = new Set<LoadGroup>();
  private gamePreload: Promise<void> | null = null;

  private readonly limits = new Map<SoundId, RateLimitState>();
  private listener: Listener2D = { x: 0, z: 0 };

  private musicState: MusicState = "none";
  private musicVoice: MusicVoice | null = null;
  private battleCalm: MusicVoice | null = null;
  private battleIntense: MusicVoice | null = null;
  private pendingMusic: MusicState | null = null;
  private intensity = 0;
  private language: VoiceLang = "en";

  private readonly onGesture = () => {
    void this.unlock();
  };
  private readonly onVisibility = () => {
    void this.handleVisibility();
  };

  constructor(options: AudioManagerOptions = {}) {
    this.baseUrl = (options.baseUrl ?? "./audio").replace(/\/$/, "");
    this.settings = normalizeSettings(options.settings);
    this.positional = {
      refDistance: options.refDistance ?? 28,
      maxDistance: options.maxDistance ?? 90,
      panWidth: 36,
    };
    this.maxVoices = options.maxVoices ?? 28;
    this.musicCrossfade = options.musicCrossfade ?? 1.2;
    this.language = options.language ?? "en";
    this.pool = new VoicePool<Voice>(this.maxVoices);
    for (const def of Object.values(SOUND_CATALOG)) {
      this.cooldowns.set(def.id, def.minIntervalMs);
    }
    if (options.cooldowns) {
      for (const [id, ms] of Object.entries(options.cooldowns) as [SoundId, number][]) {
        this.setCooldown(id, ms);
      }
    }

    if (typeof window !== "undefined") {
      window.addEventListener("pointerdown", this.onGesture, { passive: true });
      window.addEventListener("keydown", this.onGesture);
      window.addEventListener("touchend", this.onGesture, { passive: true });
      document.addEventListener("visibilitychange", this.onVisibility);
    }
  }

  /** Call from the first click/tap if you want an explicit unlock besides auto-listeners. */
  async unlock(): Promise<void> {
    if (this.disposed) return;
    if (this.unlocked && this.ctx?.state === "running") return;
    if (this.unlocking) return this.unlocking;
    this.unlocking = this.doUnlock();
    try {
      await this.unlocking;
    } finally {
      this.unlocking = null;
    }
  }

  isUnlocked(): boolean {
    return this.unlocked;
  }

  /** Load UI clicks/panels only. Safe to call before unlock; decode waits for a context. */
  async preloadUi(): Promise<void> {
    await this.ensureContext();
    await this.loadGroup("ui");
  }

  /** Lazy-load battle SFX, stingers, and music. Call after the first screen. */
  async preloadGame(): Promise<void> {
    if (this.gamePreload) return this.gamePreload;
    this.gamePreload = (async () => {
      await this.ensureContext();
      await this.loadGroup("game");
      await Promise.all(
        Object.values(MUSIC_FILES).map((file) => this.loadFile(file)),
      );
      if (this.pendingMusic) {
        this.pendingMusic = null;
      }
    })();
    return this.gamePreload;
  }

  play(id: SoundId, opts: PlayOptions = {}): void {
    if (this.disposed) return;
    void this.playInternal(id, opts);
  }

  setMusic(state: MusicState): void {
    if (this.disposed) return;
    this.musicState = state;
    if (state === "battle_intense") this.intensity = 1;
    if (state === "battle" || state === "battle_calm") this.intensity = Math.min(this.intensity, 0.35);
    void this.setMusicInternal(state);
  }

  getMusic(): MusicState {
    return this.musicState;
  }

  /**
   * 0 = battle-calm, 1 = battle-intense.
   * Only crossfades while the current music is a battle bed.
   */
  setBattleIntensity(value: number): void {
    const next = Math.min(1, Math.max(0, value));
    this.intensity = next;
    if (this.musicState === "battle" || this.musicState === "battle_calm" || this.musicState === "battle_intense") {
      this.musicState = "battle";
      this.applyBattleMix();
    }
  }

  setLanguage(language: VoiceLang): void {
    this.language = language === "ru" ? "ru" : "en";
  }

  getLanguage(): VoiceLang {
    return this.language;
  }

  getBattleIntensity(): number {
    return this.intensity;
  }

  setListener(x: number, z: number): void {
    this.listener = { x, z };
  }

  /** Override the cooldown for one sound id. Clash variants share `sword_clash`. */
  setCooldown(id: SoundId, ms: number): void {
    const key = cooldownGroup(id);
    const value = Number.isFinite(ms) ? Math.max(0, ms) : SOUND_CATALOG[key].minIntervalMs;
    this.cooldowns.set(key, value);
    if (key === "sword_clash") {
      this.cooldowns.set("sword_clash_1", value);
      this.cooldowns.set("sword_clash_2", value);
      this.cooldowns.set("sword_clash_3", value);
      this.cooldowns.set("sword_clash_4", value);
      this.cooldowns.set("sword_clash_5", value);
    }
  }

  getCooldown(id: SoundId): number {
    const key = cooldownGroup(id);
    return this.cooldowns.get(key) ?? SOUND_CATALOG[key].minIntervalMs;
  }

  setVolume(bus: BusId, value: number): void {
    this.settings = applyVolume(this.settings, bus, value);
    this.applyBusGains();
  }

  getVolume(bus: BusId): number {
    return this.settings[bus];
  }

  setMuted(muted: boolean): void {
    this.settings = applyMuted(this.settings, muted);
    this.applyBusGains();
  }

  toggleMute(): boolean {
    this.setMuted(!this.settings.muted);
    return this.settings.muted;
  }

  isMuted(): boolean {
    return this.settings.muted;
  }

  getSettings(): AudioSettings {
    return { ...this.settings };
  }

  applySettings(partial: Partial<AudioSettings>): void {
    this.settings = normalizeSettings({ ...this.settings, ...partial });
    this.applyBusGains();
  }

  async suspend(): Promise<void> {
    if (this.ctx && this.ctx.state === "running") {
      await this.ctx.suspend();
    }
  }

  async resume(): Promise<void> {
    if (!this.unlocked || !this.ctx) return;
    if (this.ctx.state !== "running") {
      await this.ctx.resume();
    }
  }

  dispose(): void {
    this.disposed = true;
    if (typeof window !== "undefined") {
      window.removeEventListener("pointerdown", this.onGesture);
      window.removeEventListener("keydown", this.onGesture);
      window.removeEventListener("touchend", this.onGesture);
      document.removeEventListener("visibilitychange", this.onVisibility);
    }
    this.stopMusicImmediate();
    for (const slot of this.pool.slots) {
      if (slot.payload) this.stopVoice(slot.payload);
    }
    if (this.ctx) {
      void this.ctx.close();
    }
    this.ctx = null;
    this.masterGain = null;
    this.limiter = null;
    this.buses = null;
    this.pooledNodes.length = 0;
  }

  private async doUnlock(): Promise<void> {
    const ctx = await this.ensureContext();
    if (!ctx) return;
    try {
      if (ctx.state !== "running") await ctx.resume();
      const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.start(0);
      this.unlocked = ctx.state === "running" || ctx.state === "suspended";
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      this.unlocked = ctx.state === "running";
    } catch {
      this.unlocked = false;
    }
  }

  private async ensureContext(): Promise<AudioContext | null> {
    if (this.ctx) return this.ctx;
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;
    const ctx = new Ctor();
    const master = ctx.createGain();
    const music = ctx.createGain();
    const sfx = ctx.createGain();
    const ui = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    // Brick-wall-ish master limiter so stacked battle voices cannot clip.
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    music.connect(master);
    sfx.connect(master);
    ui.connect(master);
    master.connect(limiter);
    limiter.connect(ctx.destination);
    this.ctx = ctx;
    this.masterGain = master;
    this.limiter = limiter;
    this.buses = { music, sfx, ui };
    this.pooledNodes.length = 0;
    for (let i = 0; i < this.maxVoices; i++) {
      const gain = ctx.createGain();
      const panner = typeof ctx.createStereoPanner === "function" ? ctx.createStereoPanner() : null;
      if (panner) gain.connect(panner);
      this.pooledNodes.push({ gain, panner });
    }
    this.applyBusGains();
    return ctx;
  }

  private applyBusGains(): void {
    if (!this.ctx || !this.masterGain || !this.buses) return;
    const now = this.ctx.currentTime;
    const muted = this.settings.muted ? 0 : 1;
    this.masterGain.gain.setTargetAtTime(this.settings.master * muted, now, 0.015);
    this.buses.music.gain.setTargetAtTime(this.settings.music, now, 0.015);
    this.buses.sfx.gain.setTargetAtTime(this.settings.sfx, now, 0.015);
    this.buses.ui.gain.setTargetAtTime(this.settings.ui, now, 0.015);
  }

  private async loadGroup(group: LoadGroup): Promise<void> {
    if (this.loadedGroups.has(group)) return;
    const ids = group === "ui" ? UI_SOUND_IDS : GAME_SOUND_IDS;
    const files = new Set<string>();
    for (const id of ids) {
      for (const file of SOUND_CATALOG[id].files) files.add(file);
    }
    await Promise.all([...files].map((file) => this.loadFile(file)));
    this.loadedGroups.add(group);
  }

  private async loadFile(rel: string): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(rel);
    if (cached) return cached;
    const inflight = this.loading.get(rel);
    if (inflight) return inflight;
    const task = this.fetchAndDecode(rel);
    this.loading.set(rel, task);
    try {
      return await task;
    } finally {
      this.loading.delete(rel);
    }
  }

  private candidates(rel: string): string[] {
    const stem = rel.replace(/\.(wav|mp3|m4a|ogg|aac)$/i, "");
    const music = stem.startsWith("music/");
    const order = music ? [".mp3", ".m4a", ".wav", ".ogg"] : [".wav", ".mp3", ".m4a", ".ogg"];
    const preferred = rel.includes(".") ? [rel] : [];
    return [...new Set([...preferred, ...order.map((ext) => stem + ext)])];
  }

  private async fetchAndDecode(rel: string): Promise<AudioBuffer | null> {
    const ctx = await this.ensureContext();
    if (!ctx) return null;
    for (const candidate of this.candidates(rel)) {
      try {
        const res = await fetch(`${this.baseUrl}/${candidate}`);
        if (!res.ok) continue;
        const data = await res.arrayBuffer();
        const buffer = await decodeAudio(ctx, data);
        this.buffers.set(rel, buffer);
        return buffer;
      } catch {
        /* try the next Safari/Chrome fallback */
      }
    }
    return null;
  }

  private pickFile(def: { id: SoundId; files: string[] }): string {
    if (def.id.startsWith("vo_")) {
      const match = def.files.find((file) => file.includes(`/vo/${this.language}/`) || file.startsWith(`vo/${this.language}/`));
      return match ?? def.files[0]!;
    }
    return def.files[Math.floor(Math.random() * def.files.length)] ?? def.files[0]!;
  }

  private limitState(id: SoundId): RateLimitState {
    let state = this.limits.get(id);
    if (!state) {
      state = createRateLimitState();
      this.limits.set(id, state);
    }
    return state;
  }

  private async playInternal(id: SoundId, opts: PlayOptions): Promise<void> {
    const def = SOUND_CATALOG[id];
    if (!def) return;
    if (!this.unlocked) await this.unlock();
    const ctx = this.ctx;
    const buses = this.buses;
    if (!ctx || !buses || ctx.state !== "running") return;

    if (def.group === "game" && !this.loadedGroups.has("game")) {
      void this.preloadGame();
    }
    if (def.group === "ui" && !this.loadedGroups.has("ui")) {
      void this.preloadUi();
    }

    const file = this.pickFile(def);
    const buffer = this.buffers.get(file) ?? (await this.loadFile(file));
    if (!buffer) return;

    const nowMs = performance.now();
    const group = cooldownGroup(id);
    const groupDef = SOUND_CATALOG[group];
    const state = this.limitState(group);
    const rule = {
      minIntervalMs: this.getCooldown(group),
      maxVoices: groupDef.maxVoices,
    };
    if (!canPlay(nowMs, state, rule)) return;
    if (!canPlayGlobal(this.pool.activeCount, this.maxVoices)) {
      this.stealOldest(def.bus);
      if (!canPlayGlobal(this.pool.activeCount, this.maxVoices)) return;
    }
    const slot = this.pool.acquire(nowMs);
    if (!slot) return;
    const nodes = this.pooledNodes[slot.index];
    if (!nodes) {
      this.pool.release(slot);
      return;
    }

    let spatialGain = 1;
    let pan = 0;
    if (def.positional && opts.x !== undefined && opts.z !== undefined) {
      const listener = {
        x: opts.listenerX ?? this.listener.x,
        z: opts.listenerZ ?? this.listener.z,
      };
      const spatial = attenuate2D(opts.x, opts.z, listener, this.positional);
      spatialGain = spatial.gain;
      pan = spatial.pan;
      if (spatialGain < 0.02) {
        this.pool.release(slot);
        return;
      }
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const pitch = vary(opts.pitch ?? 1, def.pitchVar);
    source.playbackRate.value = Math.max(0.5, Math.min(1.8, pitch));

    const gain = nodes.gain;
    const vol = def.gain * (opts.volume ?? 1) * vary(1, def.volumeVar) * spatialGain;
    gain.gain.value = Math.max(0, vol);

    const panner = def.positional ? nodes.panner : null;
    try {
      gain.disconnect();
      panner?.disconnect();
    } catch {
      /* first use */
    }
    source.connect(gain);
    if (panner) {
      panner.pan.value = pan;
      gain.connect(panner);
      panner.connect(buses[def.bus]);
    } else {
      gain.connect(buses[def.bus]);
    }

    const voice: Voice = { id: group, source, gain, panner, startedAt: nowMs, slot };
    slot.payload = voice;
    noteStart(nowMs, state);

    source.onended = () => {
      this.releaseVoice(voice);
    };
    try {
      source.start();
    } catch {
      this.releaseVoice(voice);
    }
  }

  private stealOldest(_bus: MixBusId): void {
    const slot = this.pool.stealOldest();
    if (slot?.payload) this.stopVoice(slot.payload);
  }

  private stopVoice(voice: Voice): void {
    try {
      voice.source.onended = null;
      voice.source.stop();
    } catch {
      /* already stopped */
    }
    this.releaseVoice(voice);
  }

  private releaseVoice(voice: Voice): void {
    if (!voice.slot.busy) return;
    noteEnd(this.limitState(voice.id));
    this.pool.release(voice.slot);
    try {
      voice.source.disconnect();
      voice.gain.disconnect();
      voice.panner?.disconnect();
    } catch {
      /* ignore */
    }
  }

  private async setMusicInternal(state: MusicState): Promise<void> {
    if (!this.unlocked) await this.unlock();
    const ctx = this.ctx;
    const buses = this.buses;
    if (!ctx || !buses) return;

    if (state === "none") {
      this.fadeOutMusic();
      return;
    }

    const resolved = resolveMusicState(state);
    if (resolved === "none") {
      this.fadeOutMusic();
      return;
    }
    if (resolved === "battle_calm" || resolved === "battle_intense" || state === "battle") {
      await this.startBattleBeds();
      return;
    }
    this.stopBattleBeds(true);
    if (this.musicVoice?.state === resolved) return;

    const file = MUSIC_FILES[resolved];
    const buffer = this.buffers.get(file) ?? (await this.loadFile(file));
    if (!buffer || !this.ctx || !this.buses) return;

    const loop = resolved === "menu";
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(1, now + this.musicCrossfade);
    source.connect(gain);
    gain.connect(buses.music);
    source.start();

    const previous = this.musicVoice;
    this.musicVoice = { state: resolved, source, gain };

    if (previous) {
      previous.gain.gain.cancelScheduledValues(now);
      previous.gain.gain.setValueAtTime(previous.gain.gain.value, now);
      previous.gain.gain.linearRampToValueAtTime(0, now + this.musicCrossfade);
      const stopAt = now + this.musicCrossfade + 0.05;
      try {
        previous.source.stop(stopAt);
      } catch {
        /* ignore */
      }
    }

    if (!loop) {
      source.onended = () => {
        if (this.musicVoice?.source === source) this.musicVoice = null;
      };
    }
  }

  private async startBattleBeds(): Promise<void> {
    const ctx = this.ctx;
    const buses = this.buses;
    if (!ctx || !buses) return;
    if (this.battleCalm && this.battleIntense) {
      this.applyBattleMix();
      return;
    }
    this.stopMusicImmediate();
    const calmBuf = this.buffers.get(MUSIC_FILES.battle_calm) ?? (await this.loadFile(MUSIC_FILES.battle_calm));
    const intenseBuf = this.buffers.get(MUSIC_FILES.battle_intense) ?? (await this.loadFile(MUSIC_FILES.battle_intense));
    if (!calmBuf || !intenseBuf || !this.ctx || !this.buses) return;
    this.battleCalm = this.spawnLoop(calmBuf, "battle_calm");
    this.battleIntense = this.spawnLoop(intenseBuf, "battle_intense");
    const now = this.ctx.currentTime;
    this.battleCalm.source.start(now);
    this.battleIntense.source.start(now);
    this.applyBattleMix(true);
  }

  private spawnLoop(buffer: AudioBuffer, state: "battle_calm" | "battle_intense"): MusicVoice {
    const ctx = this.ctx!;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain);
    gain.connect(this.buses!.music);
    return { state, source, gain };
  }

  private applyBattleMix(fadeIn = false): void {
    if (!this.ctx || !this.battleCalm || !this.battleIntense) return;
    const now = this.ctx.currentTime;
    const calm = 1 - this.intensity;
    const intense = this.intensity;
    const ramp = fadeIn ? this.musicCrossfade : 0.35;
    for (const [voice, target] of [
      [this.battleCalm, calm],
      [this.battleIntense, intense],
    ] as const) {
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
      voice.gain.gain.linearRampToValueAtTime(target, now + ramp);
    }
  }

  private stopBattleBeds(fade: boolean): void {
    if (!this.ctx) {
      this.battleCalm = null;
      this.battleIntense = null;
      return;
    }
    const now = this.ctx.currentTime;
    for (const voice of [this.battleCalm, this.battleIntense]) {
      if (!voice) continue;
      if (fade) {
        voice.gain.gain.cancelScheduledValues(now);
        voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
        voice.gain.gain.linearRampToValueAtTime(0, now + this.musicCrossfade);
        try {
          voice.source.stop(now + this.musicCrossfade + 0.05);
        } catch {
          /* ignore */
        }
      } else {
        try {
          voice.source.stop();
        } catch {
          /* ignore */
        }
      }
    }
    this.battleCalm = null;
    this.battleIntense = null;
  }

  private fadeOutMusic(): void {
    this.stopBattleBeds(true);
    if (!this.ctx || !this.musicVoice) {
      this.musicVoice = null;
      return;
    }
    const now = this.ctx.currentTime;
    const voice = this.musicVoice;
    this.musicVoice = null;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
    voice.gain.gain.linearRampToValueAtTime(0, now + this.musicCrossfade);
    try {
      voice.source.stop(now + this.musicCrossfade + 0.05);
    } catch {
      /* ignore */
    }
  }

  private stopMusicImmediate(): void {
    this.stopBattleBeds(false);
    if (!this.musicVoice) return;
    try {
      this.musicVoice.source.stop();
    } catch {
      /* ignore */
    }
    this.musicVoice = null;
  }

  private async handleVisibility(): Promise<void> {
    if (typeof document === "undefined" || !this.ctx) return;
    if (document.hidden) {
      this.hiddenSuspended = this.ctx.state === "running";
      await this.suspend();
    } else if (this.hiddenSuspended) {
      this.hiddenSuspended = false;
      await this.resume();
    }
  }
}

export function createAudioManager(options?: AudioManagerOptions): AudioManager {
  return new AudioManager(options);
}

export { DEFAULT_SETTINGS };

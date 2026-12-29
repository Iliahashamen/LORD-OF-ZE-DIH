import type { Settings } from "../save/storage";
import { onGameCue, type GameCueDetail } from "../game/events";
import { createAudioManager, type AudioManager } from "./index";
import type { SoundId, VoiceLang } from "./types";

type SfxName =
  | "click"
  | "place"
  | "built"
  | "train"
  | "sword"
  | "arrow"
  | "level"
  | "gold"
  | "alert"
  | "victory"
  | "defeat";

const CORE_TO_SOUND: Record<SfxName, SoundId> = {
  click: "ui_click",
  place: "building_placed",
  built: "construction_complete",
  train: "unit_trained",
  sword: "sword_clash",
  arrow: "arrow_shot",
  level: "hero_level_up",
  gold: "gold_tick",
  alert: "under_attack",
  victory: "victory",
  defeat: "defeat",
};

/** Existing bus cues plus stubs the core agent can emit later. */
const CUE_TO_SOUND: Record<string, SoundId> = {
  click: "ui_click",
  place: "building_placed",
  building_complete: "construction_complete",
  unit_trained: "unit_trained",
  gold: "gold_tick",
  gem: "gem_pickup",
  sword: "sword_clash",
  arrow: "arrow_shot",
  fire: "fire_arrow_shot",
  fire_arrow: "fire_arrow_shot",
  levelup: "hero_level_up",
  under_attack: "under_attack",
  victory: "victory",
  defeat: "defeat",
  resource_attack: "under_attack",
  power_ready: "ability_cast",
  heavy_step: "heavy_step",
  troll_step: "heavy_step",
  body_fling: "body_fling",
  building_collapse: "building_collapse",
  collapse: "building_collapse",
};

const CUE_TO_VO: Record<string, SoundId> = {
  resource_attack: "vo_resource_attack",
  under_attack: "vo_base_under_attack",
  building_complete: "vo_building_complete",
  unit_trained: "vo_unit_ready",
  levelup: "vo_hero_level",
  power_ready: "vo_power_ready",
  victory: "vo_victory",
  defeat: "vo_defeat",
};

/**
 * Drop-in replacement for the core stub engine.
 * main.ts keeps calling unlock / apply / play. Game cues are also honored
 * if the sim or UI starts emitting them through onGameCue.
 */
export class AudioEngine {
  readonly manager: AudioManager;
  private fightHeat = 0;
  private lastFightMs = 0;
  private inMatch = false;
  private lastPlayed = new Map<SoundId, number>();
  private lastVoMs = Number.NEGATIVE_INFINITY;
  private language: VoiceLang = "en";

  constructor(settings: Settings) {
    this.language = settings.lang === "ru" ? "ru" : "en";
    this.manager = createAudioManager({
      baseUrl: "./audio",
      language: this.language,
      settings: {
        master: settings.master,
        music: settings.music,
        sfx: settings.sfx,
        ui: settings.sfx,
        muted: settings.mute,
      },
    });
    onGameCue((cue, detail) => this.handleCue(cue, detail));
    void this.manager.preloadUi();
  }

  apply(settings: Settings): void {
    this.language = settings.lang === "ru" ? "ru" : "en";
    this.manager.setLanguage(this.language);
    this.manager.applySettings({
      master: settings.master,
      music: settings.music,
      sfx: settings.sfx,
      ui: settings.sfx,
      muted: settings.mute,
    });
  }

  unlock(): void {
    void this.manager.unlock().then(() => {
      if (!this.inMatch) this.manager.setMusic("menu");
    });
  }

  play(name: SfxName, x?: number, listenerX?: number): void {
    this.playSound(CORE_TO_SOUND[name], x, listenerX);
    const vo = this.voForPlay(name);
    if (vo) this.speak(vo);
  }

  private handleCue(cue: string, detail?: GameCueDetail): void {
    const kind = detail?.kind;
    let sound = CUE_TO_SOUND[cue];
    if ((cue === "arrow" || cue === "fire" || cue === "fire_arrow") && (kind === "fire" || cue !== "arrow")) {
      sound = "fire_arrow_shot";
    }
    if (cue === "under_attack" && (kind === "mine" || kind === "sawmill" || kind === "crystal")) {
      this.speak("vo_resource_attack");
    }
    if (sound) this.playSound(sound, detail?.x, undefined, detail?.z, kind);
    const vo = CUE_TO_VO[cue];
    if (vo) this.speak(vo);
    if (cue === "fire_arrow" || kind === "fire") {
      this.playSound("fire_arrow_hit", detail?.x, undefined, detail?.z);
    }
  }

  private voForPlay(name: SfxName): SoundId | null {
    if (name === "built") return "vo_building_complete";
    if (name === "train") return "vo_unit_ready";
    if (name === "level") return "vo_hero_level";
    if (name === "alert") return "vo_base_under_attack";
    if (name === "victory") return "vo_victory";
    if (name === "defeat") return "vo_defeat";
    return null;
  }

  private speak(id: SoundId): void {
    const now = performance.now();
    if (now - this.lastVoMs < 4200) return;
    this.lastVoMs = now;
    void this.manager.preloadGame();
    this.manager.setLanguage(this.language);
    this.manager.play(id);
  }

  private playSound(id: SoundId, x?: number, listenerX?: number, z?: number, kind?: string): void {
    const now = performance.now();
    const last = this.lastPlayed.get(id) ?? Number.NEGATIVE_INFINITY;
    if (now - last < 40) return;
    this.lastPlayed.set(id, now);

    if (id === "ui_click" || id === "ui_hover" || id === "panel_open" || id === "panel_close") {
      this.manager.play(id);
      if (this.manager.getMusic() === "victory" || this.manager.getMusic() === "defeat") {
        this.inMatch = false;
        this.manager.setMusic("menu");
      }
      return;
    }

    void this.manager.preloadGame();

    if (id === "victory" || id === "defeat") {
      this.inMatch = false;
      this.manager.play(id);
      this.manager.setMusic(id);
      return;
    }

    this.inMatch = true;
    if (this.manager.getMusic() === "none" || this.manager.getMusic() === "menu") {
      this.manager.setMusic("battle");
    }

    if (
      id === "sword_clash" ||
      id === "arrow_shot" ||
      id === "arrow_hit" ||
      id === "fire_arrow_shot" ||
      id === "fire_arrow_hit" ||
      id === "body_fling"
    ) {
      this.noteFight();
    }

    this.manager.play(id, {
      x,
      z: z ?? 0,
      listenerX,
      listenerZ: 0,
    });

    if (id === "arrow_shot" && x !== undefined) {
      this.manager.play("arrow_hit", { x, z: z ?? 0, listenerX, listenerZ: 0 });
    }
    if (id === "fire_arrow_shot" && x !== undefined) {
      this.manager.play("fire_arrow_hit", { x, z: z ?? 0, listenerX, listenerZ: 0 });
    }
    if (kind === "heavy" && (id === "sword_clash" || id === "body_fling")) {
      this.manager.play("heavy_step", { x, z: z ?? 0, listenerX, listenerZ: 0 });
      this.manager.play("body_fling", { x, z: z ?? 0, listenerX, listenerZ: 0 });
    }
  }

  private noteFight(): void {
    const now = performance.now();
    if (now - this.lastFightMs > 900) this.fightHeat *= 0.55;
    this.lastFightMs = now;
    this.fightHeat = Math.min(1, this.fightHeat + 0.14);
    this.manager.setBattleIntensity(this.fightHeat);
  }
}

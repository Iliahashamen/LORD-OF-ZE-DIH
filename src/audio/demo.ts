import { createAudioManager } from "./index";
import type { AudioSettings, BusId, MusicState, SoundId } from "./types";

const STORAGE_KEY = "lozd-audio-settings";

const SOUND_BUTTONS: { id: SoundId; label: string; positional?: boolean }[] = [
  { id: "ui_click", label: "UI click" },
  { id: "ui_hover", label: "UI hover" },
  { id: "panel_open", label: "Panel open" },
  { id: "panel_close", label: "Panel close" },
  { id: "building_placed", label: "Building placed", positional: true },
  { id: "construction_complete", label: "Construction complete", positional: true },
  { id: "unit_trained", label: "Unit trained", positional: true },
  { id: "gold_tick", label: "Gold tick" },
  { id: "gem_pickup", label: "Gem pickup", positional: true },
  { id: "sword_clash", label: "Sword clash", positional: true },
  { id: "sword_clash_1", label: "Clash 1", positional: true },
  { id: "sword_clash_2", label: "Clash 2", positional: true },
  { id: "sword_clash_3", label: "Clash 3", positional: true },
  { id: "sword_clash_4", label: "Clash 4", positional: true },
  { id: "sword_clash_5", label: "Clash 5", positional: true },
  { id: "arrow_shot", label: "Arrow shot", positional: true },
  { id: "arrow_hit", label: "Arrow hit", positional: true },
  { id: "fire_arrow_shot", label: "Fire arrow shot", positional: true },
  { id: "fire_arrow_hit", label: "Fire arrow hit", positional: true },
  { id: "heavy_step", label: "Troll footstep", positional: true },
  { id: "body_fling", label: "Body fling", positional: true },
  { id: "vo_base_under_attack", label: "VO base under attack" },
  { id: "vo_resource_attack", label: "VO resource attack" },
  { id: "vo_building_complete", label: "VO building complete" },
  { id: "vo_unit_ready", label: "VO unit ready" },
  { id: "vo_hero_level", label: "VO hero level" },
  { id: "vo_power_ready", label: "VO power ready" },
  { id: "vo_victory", label: "VO victory" },
  { id: "vo_defeat", label: "VO defeat" },
  { id: "catapult_impact", label: "Catapult impact", positional: true },
  { id: "building_collapse", label: "Building collapse", positional: true },
  { id: "hero_level_up", label: "Hero level-up" },
  { id: "ability_cast", label: "Ability cast", positional: true },
  { id: "under_attack", label: "Under attack horn" },
  { id: "victory", label: "Victory stinger" },
  { id: "defeat", label: "Defeat stinger" },
];

const MUSIC_BUTTONS: { state: MusicState; label: string }[] = [
  { state: "menu", label: "Menu loop" },
  { state: "battle", label: "Battle (calm)" },
  { state: "battle_calm", label: "Battle calm" },
  { state: "battle_intense", label: "Battle intense" },
  { state: "victory", label: "Victory music" },
  { state: "defeat", label: "Defeat music" },
  { state: "none", label: "Stop music" },
];

function loadSettings(): Partial<AudioSettings> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<AudioSettings>) : {};
  } catch {
    return {};
  }
}

function saveSettings(settings: AudioSettings): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

const audio = createAudioManager({
  baseUrl: "/audio",
  settings: loadSettings(),
});

const statusEl = document.querySelector("#status")!;
const sfxRoot = document.querySelector("#sfx-buttons")!;
const musicRoot = document.querySelector("#music-buttons")!;

function refreshStatus(): void {
  const s = audio.getSettings();
  statusEl.textContent = `unlocked=${audio.isUnlocked()}  music=${audio.getMusic()}  muted=${s.muted}  master=${s.master.toFixed(2)}  musicVol=${s.music.toFixed(2)}  sfx=${s.sfx.toFixed(2)}  ui=${s.ui.toFixed(2)}`;
}

function persist(): void {
  saveSettings(audio.getSettings());
  refreshStatus();
}

for (const item of SOUND_BUTTONS) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = item.label;
  btn.dataset.sound = item.id;
  btn.addEventListener("mouseenter", () => {
    if (item.id !== "ui_hover") audio.play("ui_hover");
  });
  btn.addEventListener("click", () => {
    audio.play("ui_click");
    if (item.positional) {
      const x = (Math.random() - 0.5) * 50;
      const z = (Math.random() - 0.5) * 50;
      audio.play(item.id, { x, z, listenerX: 0, listenerZ: 0 });
    } else {
      audio.play(item.id);
    }
    refreshStatus();
  });
  sfxRoot.appendChild(btn);
}

for (const item of MUSIC_BUTTONS) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "music";
  btn.textContent = item.label;
  btn.dataset.music = item.state;
  btn.addEventListener("click", () => {
    audio.play("ui_click");
    audio.setMusic(item.state);
    refreshStatus();
  });
  musicRoot.appendChild(btn);
}

document.querySelector("#unlock")!.addEventListener("click", async () => {
  await audio.unlock();
  await audio.preloadUi();
  refreshStatus();
});

document.querySelector("#preload-game")!.addEventListener("click", async () => {
  await audio.unlock();
  await audio.preloadGame();
  refreshStatus();
});

document.querySelector("#mute")!.addEventListener("click", () => {
  audio.toggleMute();
  persist();
});

document.querySelector("#spam-battle")!.addEventListener("click", () => {
  audio.setListener(0, 0);
  for (let i = 0; i < 40; i++) {
    const x = (Math.random() - 0.5) * 80;
    const z = (Math.random() - 0.5) * 80;
    audio.play("sword_clash", { x, z });
    if (i % 3 === 0) audio.play("arrow_shot", { x, z });
    if (i % 5 === 0) audio.play("arrow_hit", { x, z });
  }
  refreshStatus();
});

for (const bus of ["master", "music", "sfx", "ui"] as BusId[]) {
  const input = document.querySelector<HTMLInputElement>(`#vol-${bus}`)!;
  input.value = String(audio.getVolume(bus));
  input.addEventListener("input", () => {
    audio.setVolume(bus, Number(input.value));
    persist();
  });
}

document.querySelector("#intensity")!.addEventListener("input", (ev) => {
  const value = Number((ev.target as HTMLInputElement).value);
  audio.setBattleIntensity(value);
  refreshStatus();
});

void audio.preloadUi();
refreshStatus();

declare global {
  interface Window {
    lozdAudio: typeof audio;
  }
}
window.lozdAudio = audio;

export {};

import type { Settings } from "../save/storage";
import { onGameCue, type GameCue, type GameCueDetail } from "../game/events";
import { createAudioManager, type AudioManager } from "./index";
import type { SoundId } from "./types";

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

const CUE_TO_SOUND: Record<GameCue, SoundId> = {
  click: "ui_click",
  place: "building_placed",
  building_complete: "construction_complete",
  unit_trained: "unit_trained",
  gold: "gold_tick",
  gem: "gem_pickup",
  sword: "sword_clash",
  arrow: "arrow_shot",
  levelup: "hero_level_up",
  under_attack: "under_attack",
  victory: "victory",
  defeat: "defeat",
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

  constructor(settings: Settings) {
    this.manager = createAudioManager({
      baseUrl: "./audio",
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
  }

  private handleCue(cue: GameCue, detail?: GameCueDetail): void {
    this.playSound(CUE_TO_SOUND[cue], detail?.x, undefined, detail?.z);
  }

  private playSound(id: SoundId, x?: number, listenerX?: number, z?: number): void {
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

    if (id === "sword_clash" || id === "arrow_shot" || id === "arrow_hit") {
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
  }

  private noteFight(): void {
    const now = performance.now();
    if (now - this.lastFightMs > 900) this.fightHeat *= 0.5;
    this.lastFightMs = now;
    this.fightHeat = Math.min(1, this.fightHeat + 0.12);
    this.manager.setBattleIntensity(this.fightHeat);
  }
}

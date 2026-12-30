import { describe, expect, it } from "vitest";
import { SOUND_CATALOG, UI_SOUND_IDS, allCatalogFiles, cooldownGroup } from "../catalog";

describe("catalog", () => {
  it("keeps UI in the ui preload group", () => {
    expect(UI_SOUND_IDS.slice().sort()).toEqual(["panel_close", "panel_open", "ui_click", "ui_hover"]);
    for (const id of UI_SOUND_IDS) {
      expect(SOUND_CATALOG[id].group).toBe("ui");
    }
  });

  it("rate-limits gold ticks and under-attack horns", () => {
    expect(SOUND_CATALOG.gold_tick.minIntervalMs).toBe(250);
    expect(SOUND_CATALOG.sword_clash.minIntervalMs).toBe(120);
    expect(SOUND_CATALOG.gold_tick.maxVoices).toBe(1);
    expect(SOUND_CATALOG.under_attack.minIntervalMs >= 5000).toBeTruthy();
  });

  it("exposes three sword clash variants through sword_clash", () => {
    expect(SOUND_CATALOG.sword_clash.files.length).toBe(5);
    expect(SOUND_CATALOG.fire_arrow_hit.files[0]).toBe("sfx/fire_arrow_hit.wav");
    expect(Object.keys(SOUND_CATALOG).some((id) => id.startsWith("vo_"))).toBe(false);
    expect(cooldownGroup("sword_clash_2")).toBe("sword_clash");
  });

  it("lists every shipped file", () => {
    const files = allCatalogFiles();
    expect(files.includes("ui/ui_click.wav")).toBeTruthy();
    expect(files.includes("music/menu.mp3")).toBeTruthy();
    expect(files.includes("music/battle_intense.mp3")).toBeTruthy();
  });
});

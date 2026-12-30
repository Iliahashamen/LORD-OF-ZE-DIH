import type { BuildingKind, ItemId, UnitKind } from '../data/ids';
import { ITEMS } from '../data/items';
import { getLang, setLang, t, type Lang } from '../i18n';
import { SaveError, type MatchSave, type Settings } from '../save/storage';
import type { Match } from '../sim/match';
import type { Command } from '../sim/types';
import { hudHtml, patchHud } from './hud';
import { hintCount, hintHtml, hintsDone, markHintsDone } from './hints';
import { confirmHtml, endHtml, loadTipCount, loadTipKey, loadingHtml, menuHtml, modesHtml, pauseHtml, saveDialogHtml, setupHtml, type SetupState } from './menus';
import { drawStatGraph } from './graph';
import { drawMinimap } from './minimap';
import { drawPalantir } from './palantir';
import { placePlotButtons } from './plots';
import { powersHtml, unlockPower } from './powers';
import { settingsHtml } from './settings';
import { applyUiTheme } from './theme';
import { timelineSamples } from './timeline';

export type Screen = 'loading' | 'menu' | 'modes' | 'setup' | 'game' | 'end';

export interface UiHost {
  root: HTMLElement;
  getMatch: () => Match | null;
  getScreen: () => Screen;
  isPaused: () => boolean;
  getSetup: () => SetupState;
  getSettings: () => Settings;
  getSelected: () => Iterable<number>;
  hasSave: () => boolean;
  loadSave: () => MatchSave | null;
  exportText: (save: MatchSave) => string;
  importText: (text: string) => MatchSave;
  storeSave: (save: MatchSave) => void;
  onAct: (name: string) => void;
  onBuild: (kind: BuildingKind) => void;
  onFree: (kind: BuildingKind) => void;
  onSelectPlot: (plotId: number) => void;
  onFortress: (kind: BuildingKind, plotId: number) => void;
  onCommand: (cmd: Command) => void;
  onSettings: (next: Settings) => void;
  onLang: (lang: Lang) => void;
  onToast: (text: string) => void;
}

export class GameUi {
  toast = '';
  toastOn = false;
  alert = false;
  hintStep = hintsDone() ? -1 : 0;
  settingsOpen = false;
  confirmNew = false;
  dialog: 'export' | 'import' | null = null;
  dialogText = '';
  settingsReturn: Screen = 'menu';
  powersOpen = false;
  private loadTip = 0;
  private loadTimer = 0;
  private palantirRaf = 0;

  constructor(private host: UiHost) {
    applyUiTheme();
  }

  showToast(text: string, alert = false): void {
    this.toast = text;
    this.toastOn = true;
    this.alert = alert;
    const el = this.host.root.querySelector('.toast');
    if (el) {
      el.textContent = text;
      el.classList.remove('hidden');
    }
  }

  hideToast(): void {
    this.toastOn = false;
    this.alert = false;
    this.host.root.querySelector('.toast')?.classList.add('hidden');
  }

  render(): void {
    const screen = this.host.getScreen();
    const match = this.host.getMatch();
    if (this.dialog) {
      this.host.root.innerHTML = saveDialogHtml(this.dialog, this.dialogText);
    } else if (this.confirmNew) {
      this.host.root.innerHTML = confirmHtml();
    } else if (this.settingsOpen) {
      this.host.root.innerHTML = settingsHtml(this.host.getSettings());
    } else if (screen === 'loading') {
      this.host.root.innerHTML = loadingHtml(this.loadTip);
      this.startLoadTips();
    } else if (screen === 'menu') {
      this.stopLoadTips();
      this.host.root.innerHTML = menuHtml(this.host.hasSave());
    } else if (screen === 'modes') {
      this.host.root.innerHTML = modesHtml();
    } else if (screen === 'setup') {
      this.host.root.innerHTML = setupHtml(this.host.getSetup());
    } else if (screen === 'end' && match) {
      this.host.root.innerHTML = endHtml(match);
      drawStatGraph(this.host.root, timelineSamples());
    } else {
      this.stopLoadTips();
    }
    if (screen === 'game' && match && !this.dialog && !this.confirmNew && !this.settingsOpen) {
      this.host.root.innerHTML = hudHtml(match, {
        selected: this.host.getSelected(),
        toast: this.toast,
        toastOn: this.toastOn,
        paused: this.host.isPaused(),
        alert: this.alert,
      });
      if (this.host.isPaused()) this.host.root.insertAdjacentHTML('beforeend', pauseHtml());
      else if (this.hintStep >= 0) this.host.root.insertAdjacentHTML('beforeend', hintHtml(this.hintStep));
      drawMinimap(this.host.root, match);
      drawPalantir(this.host.root);
      placePlotButtons(this.host.root);
      if (this.powersOpen) this.host.root.insertAdjacentHTML('beforeend', powersHtml(match));
      this.startPalantir();
      this.bindTips();
    } else {
      this.stopPalantir();
    }
    this.bind();
  }

  private startPalantir(): void {
    if (this.palantirRaf) return;
    const loop = () => {
      if (this.host.getScreen() !== 'game' || this.settingsOpen || this.dialog) {
        this.palantirRaf = 0;
        return;
      }
      drawPalantir(this.host.root);
      placePlotButtons(this.host.root);
      this.palantirRaf = window.requestAnimationFrame(loop);
    };
    this.palantirRaf = window.requestAnimationFrame(loop);
  }

  private stopPalantir(): void {
    if (!this.palantirRaf) return;
    window.cancelAnimationFrame(this.palantirRaf);
    this.palantirRaf = 0;
  }

  tickHud(): void {
    const match = this.host.getMatch();
    if (match && this.host.getScreen() === 'game' && !this.settingsOpen && !this.dialog) {
      patchHud(this.host.root, match);
      drawMinimap(this.host.root, match);
      drawPalantir(this.host.root);
      placePlotButtons(this.host.root);
    }
  }

  openSettings(): void {
    this.settingsReturn = this.host.getScreen();
    this.settingsOpen = true;
    this.render();
  }

  closeSettings(): void {
    this.settingsOpen = false;
    this.render();
  }

  openExport(): void {
    const save = this.host.loadSave();
    this.dialog = 'export';
    this.dialogText = save ? this.host.exportText(save) : '';
    this.render();
  }

  openImport(): void {
    this.dialog = 'import';
    this.dialogText = '';
    this.render();
  }

  closeDialog(): void {
    this.dialog = null;
    this.dialogText = '';
    this.render();
  }

  private startLoadTips(): void {
    if (this.loadTimer) return;
    this.loadTimer = window.setInterval(() => {
      if (this.host.getScreen() !== 'loading') {
        this.stopLoadTips();
        return;
      }
      this.loadTip = (this.loadTip + 1) % loadTipCount();
      const el = this.host.root.querySelector('[data-load-tip]');
      if (el) el.textContent = t(loadTipKey(this.loadTip));
    }, 1600);
  }

  private stopLoadTips(): void {
    if (!this.loadTimer) return;
    window.clearInterval(this.loadTimer);
    this.loadTimer = 0;
  }

  private bind(): void {
    const root = this.host.root;
    root.querySelectorAll<HTMLElement>('[data-act]').forEach((el) => {
      el.addEventListener('click', () => this.handleAct(el.dataset.act!));
    });
    root.querySelectorAll<HTMLElement>('[data-build]').forEach((el) => {
      el.addEventListener('click', () => this.host.onBuild(el.dataset.build as BuildingKind));
    });
    root.querySelectorAll<HTMLElement>('[data-plot]').forEach((el) => {
      if (el.dataset.fortress) return;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.host.onSelectPlot(Number(el.dataset.plot));
      });
    });
    root.querySelectorAll<HTMLElement>('[data-fortress]').forEach((el) => {
      el.addEventListener('click', () => this.host.onFortress(el.dataset.fortress as BuildingKind, Number(el.dataset.plot)));
    });
    root.querySelectorAll<HTMLElement>('[data-free]').forEach((el) => {
      el.addEventListener('click', () => this.host.onFree(el.dataset.free as BuildingKind));
    });
    root.querySelectorAll<HTMLElement>('[data-train]').forEach((el) => {
      el.addEventListener('click', () => this.host.onCommand({ type: 'train', buildingId: Number(el.dataset.bid), unit: el.dataset.train as UnitKind }));
    });
    root.querySelectorAll<HTMLElement>('[data-up]').forEach((el) => {
      el.addEventListener('click', () => this.host.onCommand({ type: 'upgrade', buildingId: Number(el.dataset.bid), upgrade: el.dataset.up as 'fireSwords' }));
    });
    root.querySelectorAll<HTMLElement>('[data-mine]').forEach((el) => {
      el.addEventListener('click', () => this.host.onCommand({ type: 'upgradeMine', buildingId: Number(el.dataset.mine) }));
    });
    root.querySelectorAll<HTMLElement>('[data-item]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = el.dataset.item as ItemId;
        const def = ITEMS.find((item) => item.id === id);
        const match = this.host.getMatch();
        if (def?.consumable && match?.players[0].items.includes(id)) this.host.onCommand({ type: 'useItem', item: id });
        else this.host.onCommand({ type: 'buyItem', item: id });
      });
    });
    root.querySelectorAll<HTMLInputElement>('[data-set]').forEach((el) => {
      el.addEventListener('input', () => {
        const settings = { ...this.host.getSettings() };
        const key = el.dataset.set as keyof Settings;
        if (key === 'mute') settings.mute = el.checked;
        else (settings[key] as number) = Number(el.value);
        this.host.onSettings(settings);
      });
    });
    root.querySelectorAll<HTMLElement>('[data-q]').forEach((el) => {
      el.addEventListener('click', () => {
        const settings = { ...this.host.getSettings(), quality: el.dataset.q as Settings['quality'] };
        this.host.onSettings(settings);
        this.render();
      });
    });
    root.querySelectorAll<HTMLElement>('[data-power]').forEach((el) => {
      el.addEventListener('click', () => {
        const match = this.host.getMatch();
        if (!match) return;
        if (unlockPower(match, el.dataset.power!)) this.host.onToast(t('power.bought'));
        else this.host.onToast(t('power.locked'));
        this.render();
      });
    });
    root.querySelectorAll<HTMLElement>('[data-lang]').forEach((el) => {
      el.addEventListener('click', () => {
        const lang = el.dataset.lang as Lang;
        this.host.onLang(lang);
        this.render();
      });
    });
  }

  private bindTips(): void {
    const tip = this.host.root.querySelector<HTMLElement>('#tooltip');
    if (!tip) return;
    this.host.root.querySelectorAll<HTMLElement>('[data-tip]').forEach((el) => {
      el.addEventListener('pointerenter', (ev) => {
        const raw = el.dataset.tip ?? '';
        const [title, body, cost] = raw.split('|');
        tip.innerHTML = `<b>${title ?? ''}</b>${body ? `<div>${body}</div>` : ''}${cost ? `<div class="cost">${cost}</div>` : ''}`;
        tip.classList.remove('hidden');
        const x = Math.min(window.innerWidth - 280, (ev as PointerEvent).clientX + 14);
        const y = Math.min(window.innerHeight - 90, (ev as PointerEvent).clientY + 16);
        tip.style.left = `${x}px`;
        tip.style.top = `${y}px`;
      });
      el.addEventListener('pointerleave', () => tip.classList.add('hidden'));
    });
  }

  private handleAct(name: string): void {
    if (name === 'powers') {
      this.powersOpen = true;
      this.render();
      return;
    }
    if (name === 'close-powers') {
      this.powersOpen = false;
      this.render();
      return;
    }
    if (name === 'settings') {
      this.openSettings();
      return;
    }
    if (name === 'close-settings') {
      this.closeSettings();
      return;
    }
    if (name === 'export') {
      this.openExport();
      return;
    }
    if (name === 'import') {
      this.openImport();
      return;
    }
    if (name === 'close-dialog') {
      this.closeDialog();
      if (this.settingsOpen) this.render();
      return;
    }
    if (name === 'copy-save') {
      const box = this.host.root.querySelector<HTMLTextAreaElement>('[data-save-box]');
      const text = box?.value ?? this.dialogText;
      void navigator.clipboard?.writeText(text).catch(() => undefined);
      this.host.onToast(t('settings.exported'));
      return;
    }
    if (name === 'apply-import') {
      const box = this.host.root.querySelector<HTMLTextAreaElement>('[data-save-box]');
      try {
        const save = this.host.importText(box?.value ?? '');
        this.host.storeSave(save);
        this.closeDialog();
        this.host.onToast(t('settings.imported'));
      } catch (error) {
        this.host.onToast(error instanceof SaveError ? error.message : t('settings.importFail'));
      }
      return;
    }
    if (name === 'new' && this.host.hasSave()) {
      this.confirmNew = true;
      this.render();
      return;
    }
    if (name === 'keep') {
      this.confirmNew = false;
      this.render();
      return;
    }
    if (name === 'confirm-new') {
      this.confirmNew = false;
      this.host.onAct('new');
      return;
    }
    if (name === 'hint-next') {
      if (this.hintStep + 1 >= hintCount()) {
        this.hintStep = -1;
        markHintsDone();
      } else this.hintStep += 1;
      this.render();
      return;
    }
    if (name === 'hint-skip') {
      this.hintStep = -1;
      markHintsDone();
      this.render();
      return;
    }
    this.host.onAct(name);
  }
}

export function applyLang(lang: Lang): void {
  setLang(lang);
  document.documentElement.lang = lang;
}

export function currentLang(): Lang {
  return getLang();
}

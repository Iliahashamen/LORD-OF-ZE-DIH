import { setLang } from '../i18n';
import { isPlayableFaction } from '../data';
import { startBattle } from '../battle';
import { battleConfigFromLoadout } from '../flow';
import { demoContext } from './state';
import { openArmyPrep } from './open';

export async function bootArmyPrepPreview(districtId: string, factionRaw = 'humans', langRaw = 'en'): Promise<void> {
  const faction = isPlayableFaction(factionRaw) ? factionRaw : 'humans';
  setLang(langRaw === 'ru' ? 'ru' : 'en');
  document.body.style.background = '#14110e';
  const canvas = document.querySelector<HTMLCanvasElement>('#view');
  if (canvas) canvas.style.display = 'none';
  const loadout = await openArmyPrep(districtId, demoContext(faction));
  if (!loadout) {
    void bootArmyPrepPreview(districtId, faction, langRaw);
    return;
  }
  if (canvas) canvas.style.display = 'block';
  startBattle(battleConfigFromLoadout(loadout, faction), () => {
    void bootArmyPrepPreview(districtId, faction, langRaw);
  });
}

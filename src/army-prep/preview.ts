import { setLang } from '../i18n';
import { isPlayableFaction } from '../data';
import { demoContext } from './state';
import { openArmyPrep } from './open';

export async function bootArmyPrepPreview(districtId: string, factionRaw = 'humans', langRaw = 'en'): Promise<void> {
  const faction = isPlayableFaction(factionRaw) ? factionRaw : 'humans';
  setLang(langRaw === 'ru' ? 'ru' : 'en');
  document.body.style.background = '#14110e';
  const canvas = document.querySelector<HTMLCanvasElement>('#view');
  if (canvas) canvas.style.display = 'none';
  await openArmyPrep(districtId, demoContext(faction));
}

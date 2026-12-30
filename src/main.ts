import './style.css';
import './td/game.css';
import { bootTd } from './td/game';
import { bootBattlePreview } from './battle';
import { bootCampaign } from './campaign/game';

const params = new URLSearchParams(location.search);
const prep = params.get('armyPrep') ?? params.get('prep');
const battle = params.get('battle');

if (prep) {
  void import('./army-prep/preview').then((mod) => {
    void mod.bootArmyPrepPreview(prep, params.get('faction') ?? 'humans', params.get('lang') ?? 'en');
  });
} else if (battle) {
  bootBattlePreview(battle);
} else if (params.has('campaign')) {
  bootCampaign();
} else {
  bootTd();
}

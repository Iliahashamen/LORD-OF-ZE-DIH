import './style.css';
import { bootCampaign } from './campaign/game';
import { bootBattlePreview } from './battle';
import { wireCampaignBattles } from './flow';

const params = new URLSearchParams(location.search);
const prep = params.get('armyPrep') ?? params.get('prep');
const battle = params.get('battle');

if (prep) {
  void import('./army-prep/preview').then((mod) => {
    void mod.bootArmyPrepPreview(prep, params.get('faction') ?? 'humans', params.get('lang') ?? 'en');
  });
} else if (battle) {
  bootBattlePreview(battle);
} else {
  wireCampaignBattles();
  bootCampaign();
}

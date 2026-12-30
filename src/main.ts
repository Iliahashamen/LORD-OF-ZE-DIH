import './style.css';
import './td/game.css';
import { bootTd } from './td/game';
import { bootBattlePreview } from './battle';
import { bootCampaign } from './campaign/game';

const params = new URLSearchParams(location.search);
const battle = params.get('battle');
if (battle) bootBattlePreview(battle);
else if (params.has('campaign')) bootCampaign();
else bootTd();

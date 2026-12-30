import './style.css';
import './td/game.css';
import { bootTd } from './td/game';
import { bootBattlePreview } from './battle';

const battle = new URLSearchParams(location.search).get('battle');
if (battle) bootBattlePreview(battle);
else bootTd();

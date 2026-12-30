import './style.css';
import './td/game.css';
import { bootTd } from './td/game';

const params = new URLSearchParams(location.search);
const prep = params.get('armyPrep') ?? params.get('prep');

if (prep) {
  void import('./army-prep/preview').then((mod) => {
    void mod.bootArmyPrepPreview(prep, params.get('faction') ?? 'humans', params.get('lang') ?? 'en');
  });
} else {
  bootTd();
}

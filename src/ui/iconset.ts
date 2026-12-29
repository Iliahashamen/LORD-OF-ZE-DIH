/** Original gold-on-iron command icons. Crisp SVG, no borrowed art. */

export type IconId =
  | 'townhall'
  | 'house'
  | 'burrow'
  | 'mine'
  | 'sawmill'
  | 'barracks'
  | 'archery'
  | 'stables'
  | 'beastpit'
  | 'tower'
  | 'wall'
  | 'gate'
  | 'catapult'
  | 'crystal'
  | 'builder'
  | 'swordsman'
  | 'archer'
  | 'spearman'
  | 'orcgrunt'
  | 'orcarcher'
  | 'cavalry'
  | 'troll'
  | 'king'
  | 'zazi'
  | 'rally'
  | 'crownstrike'
  | 'warhowl'
  | 'toothsmash'
  | 'stanceSword'
  | 'stanceBow'
  | 'ringOfJu'
  | 'megaBihSword'
  | 'yablaka'
  | 'braceletOfSoften'
  | 'fireSwords'
  | 'fireArrows'
  | 'mineUpgrade'
  | 'gold'
  | 'gem'
  | 'hero'
  | 'powers';

const GOLD = '#e0c48a';
const GOLD_DK = '#b08940';
const GOLD_LT = '#f3e2b4';
const IRON = '#2a221c';
const WOOD = '#3a2818';
const GEM = '#b07ad4';
const GEM_DK = '#6a3a8a';
const FLAME = '#d4783a';

function tile(body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
    <defs>
      <linearGradient id="tile" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#3d2c1e"/>
        <stop offset="1" stop-color="#16100c"/>
      </linearGradient>
      <linearGradient id="au" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${GOLD_LT}"/>
        <stop offset="0.55" stop-color="${GOLD}"/>
        <stop offset="1" stop-color="${GOLD_DK}"/>
      </linearGradient>
    </defs>
    <rect x="1.5" y="1.5" width="61" height="61" rx="11" fill="url(#tile)" stroke="#5a4630" stroke-width="2"/>
    <rect x="4.5" y="4.5" width="55" height="55" rx="8.5" fill="none" stroke="${GOLD}" stroke-opacity="0.28" stroke-width="1"/>
    ${body}
  </svg>`;
}

const ICONS: Record<IconId, string> = {
  townhall: tile(`
    <path d="M12 48 V30 H20 V22 H26 V30 H38 V22 H44 V30 H52 V48 Z" fill="url(#au)" stroke="${IRON}" stroke-width="1.3"/>
    <path d="M18 22 L22 14 L26 22 Z M38 22 L42 14 L46 22 Z" fill="${GOLD_LT}"/>
    <path d="M28 48 V36 H36 V48" fill="${WOOD}"/>
    <path d="M14 48 H50 V52 H14 Z" fill="${GOLD_DK}"/>
    <circle cx="32" cy="28" r="2.4" fill="${WOOD}"/>
    <path d="M30 12 H34 V16 H30 Z" fill="${GOLD_LT}"/>
  `),
  house: tile(`
    <path d="M14 34 L32 16 L50 34 V50 H14 Z" fill="url(#au)" stroke="${IRON}" stroke-width="1.4"/>
    <path d="M27 50 V38 H37 V50" fill="${WOOD}"/>
    <rect x="18" y="36" width="7" height="7" fill="${WOOD}"/>
    <path d="M42 20 V14 H46 V24" fill="${GOLD_DK}"/>
  `),
  burrow: tile(`
    <ellipse cx="32" cy="42" rx="18" ry="10" fill="${GOLD_DK}"/>
    <path d="M16 42 Q32 18 48 42" fill="url(#au)" stroke="${IRON}" stroke-width="1.4"/>
    <ellipse cx="32" cy="42" rx="7" ry="8" fill="${WOOD}"/>
    <path d="M24 28 L20 22 M40 28 L44 22" stroke="${GOLD_LT}" stroke-width="2" stroke-linecap="round"/>
  `),
  mine: tile(`
    <path d="M10 50 L18 28 H46 L54 50 Z" fill="#4a3424" stroke="${GOLD_DK}" stroke-width="1.4"/>
    <path d="M22 50 V36 Q32 24 42 36 V50" fill="${IRON}"/>
    <path d="M16 18 L30 32" stroke="url(#au)" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M14 16 L20 22 L12 24 Z" fill="${GOLD_LT}"/>
    <circle cx="46" cy="42" r="4.2" fill="url(#au)"/>
    <circle cx="40" cy="48" r="3.2" fill="${GOLD}"/>
    <path d="M44 40 L48 44" stroke="${GOLD_LT}" stroke-width="1.2"/>
  `),
  sawmill: tile(`
    <circle cx="30" cy="30" r="13" fill="none" stroke="url(#au)" stroke-width="3.2"/>
    <circle cx="30" cy="30" r="4" fill="${GOLD_LT}"/>
    <path d="M30 17 V12 M30 48 V43 M17 30 H12 M48 30 H43 M21 21 L17 17 M39 39 L43 43 M39 21 L43 17 M21 39 L17 43" stroke="${GOLD}" stroke-width="2"/>
    <rect x="40" y="42" width="14" height="6" rx="1" fill="${GOLD_DK}" transform="rotate(-18 47 45)"/>
  `),
  barracks: tile(`
    <path d="M16 46 V26 H48 V46 Z" fill="url(#au)" stroke="${IRON}" stroke-width="1.4"/>
    <path d="M14 26 L32 16 L50 26 Z" fill="${GOLD_DK}"/>
    <path d="M24 20 L40 40 M40 20 L24 40" stroke="${WOOD}" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M22 18 L26 22 M42 18 L38 22" stroke="${GOLD_LT}" stroke-width="2"/>
  `),
  archery: tile(`
    <path d="M22 14 Q12 32 22 50" fill="none" stroke="url(#au)" stroke-width="3"/>
    <path d="M22 14 L22 50" stroke="${GOLD_DK}" stroke-width="1.4"/>
    <path d="M24 32 H50" stroke="${GOLD_LT}" stroke-width="2.2"/>
    <path d="M46 28 L52 32 L46 36 Z" fill="${GOLD_LT}"/>
    <path d="M26 28 L30 32 L26 36" fill="${GOLD_DK}"/>
  `),
  stables: tile(`
    <path d="M14 48 V32 L32 18 L50 32 V48 Z" fill="${GOLD_DK}" stroke="${IRON}" stroke-width="1.3"/>
    <path d="M26 48 V38 H38 V48" fill="${WOOD}"/>
    <path d="M20 30 Q24 22 34 24 Q40 18 46 24 Q50 28 46 34 Q40 32 36 34 Q30 38 24 34 Q18 34 20 30 Z" fill="url(#au)"/>
    <circle cx="44" cy="26" r="1.5" fill="${IRON}"/>
    <path d="M22 34 L20 40" stroke="${GOLD_LT}" stroke-width="1.6"/>
  `),
  beastpit: tile(`
    <ellipse cx="32" cy="46" rx="18" ry="8" fill="${WOOD}" stroke="${GOLD_DK}" stroke-width="1.5"/>
    <ellipse cx="32" cy="28" rx="11" ry="10" fill="url(#au)" stroke="${IRON}" stroke-width="1.2"/>
    <circle cx="27" cy="26" r="2" fill="${IRON}"/>
    <circle cx="37" cy="26" r="2" fill="${IRON}"/>
    <path d="M30 33 H34 L32 38 Z" fill="${GOLD_LT}"/>
    <path d="M18 40 Q32 34 46 40" fill="none" stroke="${GOLD}" stroke-width="2"/>
  `),
  tower: tile(`
    <path d="M22 50 V24 H42 V50 Z" fill="url(#au)" stroke="${IRON}" stroke-width="1.4"/>
    <path d="M20 24 H24 V18 H28 V24 H36 V18 H40 V24 H44 V28 H20 Z" fill="${GOLD_DK}"/>
    <rect x="29" y="32" width="6" height="10" fill="${WOOD}"/>
    <path d="M32 14 L34 18 H30 Z" fill="${GOLD_LT}"/>
  `),
  wall: tile(`
    <path d="M12 28 H18 V22 H24 V28 H30 V22 H36 V28 H42 V22 H48 V28 H52 V48 H12 Z" fill="url(#au)" stroke="${IRON}" stroke-width="1.4"/>
    <path d="M12 36 H52 M22 28 V48 M32 28 V48 M42 28 V48" stroke="${GOLD_DK}" stroke-width="1.2"/>
  `),
  gate: tile(`
    <path d="M16 50 V30 Q32 14 48 30 V50 Z" fill="url(#au)" stroke="${IRON}" stroke-width="1.4"/>
    <path d="M24 50 V34 Q32 24 40 34 V50 Z" fill="${WOOD}"/>
    <path d="M28 36 V50 M32 34 V50 M36 36 V50" stroke="${GOLD_DK}" stroke-width="1.3"/>
    <circle cx="32" cy="42" r="1.6" fill="${GOLD_LT}"/>
  `),
  catapult: tile(`
    <path d="M14 46 H50" stroke="${GOLD_DK}" stroke-width="3" stroke-linecap="round"/>
    <circle cx="20" cy="48" r="4" fill="url(#au)"/>
    <circle cx="44" cy="48" r="4" fill="url(#au)"/>
    <path d="M22 44 L40 22" stroke="url(#au)" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M36 18 H46 L42 26 Z" fill="${GOLD_LT}"/>
    <circle cx="46" cy="16" r="4" fill="${GOLD}"/>
  `),
  crystal: tile(`
    <path d="M32 12 L46 28 L32 52 L18 28 Z" fill="${GEM}" stroke="${GEM_DK}" stroke-width="1.4"/>
    <path d="M32 12 L32 52 M18 28 H46" stroke="${GOLD_LT}" stroke-opacity="0.55" stroke-width="1.2"/>
    <path d="M32 12 L38 28 L32 34 L26 28 Z" fill="#d8b4f0" opacity="0.7"/>
  `),
  builder: tile(`
    <path d="M20 44 L36 20" stroke="url(#au)" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M32 16 L46 24 L42 30 L28 22 Z" fill="${GOLD_LT}" stroke="${IRON}" stroke-width="1.2"/>
    <rect x="18" y="42" width="10" height="6" rx="1" fill="${GOLD_DK}"/>
    <path d="M40 40 H50 V48 H40 Z" fill="${GOLD}"/>
  `),
  swordsman: tile(`
    <circle cx="32" cy="20" r="7" fill="url(#au)" stroke="${IRON}" stroke-width="1.2"/>
    <path d="M22 30 Q32 26 42 30 L40 48 H24 Z" fill="${GOLD_DK}"/>
    <path d="M42 18 L50 46" stroke="${GOLD_LT}" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M46 22 H54" stroke="${GOLD}" stroke-width="2"/>
    <path d="M26 18 H38" stroke="${IRON}" stroke-width="1.4"/>
  `),
  archer: tile(`
    <circle cx="28" cy="20" r="7" fill="url(#au)" stroke="${IRON}" stroke-width="1.2"/>
    <path d="M18 30 Q28 26 38 32 L36 48 H22 Z" fill="${GOLD_DK}"/>
    <path d="M40 16 Q52 32 40 48" fill="none" stroke="${GOLD_LT}" stroke-width="2.4"/>
    <path d="M40 16 V48" stroke="${GOLD_DK}" stroke-width="1.2"/>
    <path d="M30 32 H50" stroke="${GOLD}" stroke-width="1.8"/>
  `),
  spearman: tile(`
    <circle cx="28" cy="22" r="7" fill="url(#au)" stroke="${IRON}" stroke-width="1.2"/>
    <path d="M18 32 Q28 28 38 32 L36 50 H22 Z" fill="${GOLD_DK}"/>
    <path d="M44 10 V52" stroke="${GOLD_LT}" stroke-width="2.4"/>
    <path d="M44 10 L40 18 H48 Z" fill="${GOLD}"/>
    <path d="M18 34 H28" stroke="${GOLD}" stroke-width="2"/>
  `),
  orcgrunt: tile(`
    <path d="M18 24 Q20 12 32 12 Q44 12 46 24 Q48 34 40 38 H24 Q16 34 18 24 Z" fill="url(#au)" stroke="${IRON}" stroke-width="1.2"/>
    <path d="M20 30 L14 38 M44 30 L50 38" stroke="${GOLD_LT}" stroke-width="2.4" stroke-linecap="round"/>
    <circle cx="26" cy="23" r="2" fill="${IRON}"/>
    <circle cx="38" cy="23" r="2" fill="${IRON}"/>
    <path d="M20 42 H44 L42 54 H22 Z" fill="${GOLD_DK}"/>
    <path d="M46 28 L54 18 L56 22 L50 34 Z" fill="${GOLD_LT}"/>
    <path d="M48 32 L54 50" stroke="${GOLD}" stroke-width="2.4"/>
  `),
  orcarcher: tile(`
    <path d="M16 24 Q18 12 28 12 Q40 12 42 24 Q43 32 36 36 H20 Q14 32 16 24 Z" fill="url(#au)" stroke="${IRON}" stroke-width="1.2"/>
    <path d="M18 30 L13 36 M40 30 L45 36" stroke="${GOLD_LT}" stroke-width="2.2"/>
    <circle cx="24" cy="23" r="1.8" fill="${IRON}"/>
    <circle cx="34" cy="23" r="1.8" fill="${IRON}"/>
    <path d="M18 40 H36 L34 54 H20 Z" fill="${GOLD_DK}"/>
    <path d="M44 14 Q56 32 44 52" fill="none" stroke="${GOLD_LT}" stroke-width="2.6"/>
    <path d="M44 14 V52" stroke="${GOLD_DK}" stroke-width="1.3"/>
    <path d="M32 32 H52" stroke="${GOLD}" stroke-width="1.8"/>
  `),
  cavalry: tile(`
    <path d="M12 42 Q16 30 28 32 L34 28 Q42 20 50 26 Q56 30 52 38 L48 46 H16 Z" fill="url(#au)" stroke="${IRON}" stroke-width="1.2"/>
    <path d="M46 24 L54 22 L50 30 Z" fill="${GOLD_LT}"/>
    <circle cx="48" cy="28" r="1.5" fill="${IRON}"/>
    <circle cx="30" cy="20" r="5.5" fill="${GOLD_DK}" stroke="${IRON}" stroke-width="1"/>
    <path d="M26 26 H36 L34 34 H28 Z" fill="${GOLD}"/>
    <path d="M18 46 L16 54 M28 46 V54 M40 46 L42 54 M48 44 L52 52" stroke="${GOLD_DK}" stroke-width="2.2"/>
    <path d="M34 16 L46 10" stroke="${GOLD_LT}" stroke-width="2"/>
  `),
  troll: tile(`
    <ellipse cx="32" cy="22" rx="13" ry="12" fill="url(#au)" stroke="${IRON}" stroke-width="1.2"/>
    <circle cx="26" cy="20" r="2.2" fill="${IRON}"/>
    <circle cx="38" cy="20" r="2.2" fill="${IRON}"/>
    <path d="M29 28 H35 L32 36 Z" fill="${GOLD_LT}"/>
    <path d="M16 36 Q32 30 48 36 L46 52 H18 Z" fill="${GOLD_DK}"/>
    <path d="M14 38 L8 52 M50 38 L56 52" stroke="${GOLD}" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M22 18 Q18 12 24 14" fill="none" stroke="${GOLD_LT}" stroke-width="1.6"/>
  `),
  king: tile(`
    <path d="M18 22 L24 12 L32 18 L40 12 L46 22 Z" fill="${GOLD_LT}" stroke="${IRON}" stroke-width="1.1"/>
    <circle cx="24" cy="12" r="1.6" fill="${GOLD}"/>
    <circle cx="32" cy="16" r="1.6" fill="${GOLD}"/>
    <circle cx="40" cy="12" r="1.6" fill="${GOLD}"/>
    <circle cx="32" cy="32" r="8.5" fill="url(#au)" stroke="${IRON}" stroke-width="1.2"/>
    <path d="M20 42 Q32 36 44 42 L42 54 H22 Z" fill="${GOLD_DK}"/>
    <circle cx="29" cy="31" r="1.4" fill="${IRON}"/>
    <circle cx="35" cy="31" r="1.4" fill="${IRON}"/>
    <path d="M28 36 Q32 39 36 36" fill="none" stroke="${IRON}" stroke-width="1.2"/>
  `),
  zazi: tile(`
    <path d="M16 26 Q18 12 32 12 Q46 12 48 26 Q50 36 40 40 H24 Q14 36 16 26 Z" fill="url(#au)" stroke="${IRON}" stroke-width="1.2"/>
    <path d="M20 32 L12 42 M44 32 L52 42" stroke="${GOLD_LT}" stroke-width="2.8" stroke-linecap="round"/>
    <circle cx="26" cy="24" r="2.2" fill="${IRON}"/>
    <circle cx="38" cy="24" r="2.2" fill="${IRON}"/>
    <path d="M22 44 H42 L40 54 H24 Z" fill="${GOLD_DK}"/>
    <path d="M18 16 H46 L42 20 H22 Z" fill="${GOLD_DK}"/>
    <path d="M30 34 H34 L32 40 Z" fill="${GOLD_LT}"/>
  `),
  rally: tile(`
    <path d="M20 14 V50" stroke="${GOLD_DK}" stroke-width="2.4"/>
    <path d="M20 16 H46 L40 26 L46 36 H20 Z" fill="url(#au)" stroke="${IRON}" stroke-width="1.2"/>
    <circle cx="32" cy="26" r="3" fill="${WOOD}"/>
    <path d="M28 44 H40" stroke="${GOLD_LT}" stroke-width="2"/>
  `),
  crownstrike: tile(`
    <path d="M16 28 L22 16 L32 24 L42 16 L48 28 Z" fill="url(#au)" stroke="${IRON}" stroke-width="1.2"/>
    <path d="M32 30 L28 42 H34 L30 52 L40 38 H34 L38 30 Z" fill="${GOLD_LT}"/>
  `),
  warhowl: tile(`
    <path d="M18 28 Q20 16 32 16 Q44 16 46 28 Q44 40 32 42 Q20 40 18 28 Z" fill="url(#au)" stroke="${IRON}" stroke-width="1.2"/>
    <ellipse cx="32" cy="32" rx="6" ry="5" fill="${WOOD}"/>
    <path d="M48 22 Q56 32 48 42" fill="none" stroke="${GOLD_LT}" stroke-width="2"/>
    <path d="M52 18 Q62 32 52 46" fill="none" stroke="${GOLD}" stroke-width="1.6"/>
  `),
  toothsmash: tile(`
    <path d="M22 12 Q32 8 42 12 L40 30 Q32 38 24 30 Z" fill="url(#au)" stroke="${IRON}" stroke-width="1.2"/>
    <path d="M26 30 L24 46 H40 L38 30" fill="${GOLD_DK}"/>
    <path d="M18 50 H46" stroke="${GOLD_LT}" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M20 46 L28 52 M44 46 L36 52" stroke="${GOLD}" stroke-width="2"/>
  `),
  stanceSword: tile(`
    <path d="M32 10 L36 40 H28 Z" fill="url(#au)" stroke="${IRON}" stroke-width="1.1"/>
    <path d="M22 40 H42" stroke="${GOLD_LT}" stroke-width="3" stroke-linecap="round"/>
    <path d="M32 40 V52" stroke="${GOLD_DK}" stroke-width="3"/>
    <circle cx="32" cy="54" r="2.4" fill="${GOLD}"/>
  `),
  stanceBow: tile(`
    <path d="M22 12 Q10 32 22 52" fill="none" stroke="url(#au)" stroke-width="3.2"/>
    <path d="M22 12 V52" stroke="${GOLD_DK}" stroke-width="1.4"/>
    <path d="M24 32 H50" stroke="${GOLD_LT}" stroke-width="2.2"/>
    <path d="M46 28 L52 32 L46 36 Z" fill="${GOLD_LT}"/>
  `),
  ringOfJu: tile(`
    <circle cx="32" cy="34" r="14" fill="none" stroke="url(#au)" stroke-width="5"/>
    <circle cx="32" cy="34" r="8" fill="none" stroke="${GOLD_DK}" stroke-width="1.4"/>
    <path d="M32 12 Q36 18 32 22 Q28 18 32 12 Z" fill="${GEM}"/>
    <circle cx="32" cy="20" r="3.2" fill="${GOLD_LT}"/>
  `),
  megaBihSword: tile(`
    <path d="M32 8 L38 38 H26 Z" fill="url(#au)" stroke="${IRON}" stroke-width="1.2"/>
    <path d="M18 38 H46" stroke="${GOLD_LT}" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M32 38 V52" stroke="${GOLD_DK}" stroke-width="3.4"/>
    <circle cx="32" cy="54" r="3" fill="${GOLD}"/>
    <path d="M28 16 H36" stroke="${GOLD_LT}" stroke-width="1.4"/>
  `),
  yablaka: tile(`
    <path d="M32 20 Q20 22 20 36 Q20 50 32 52 Q44 50 44 36 Q44 22 32 20 Z" fill="url(#au)" stroke="${IRON}" stroke-width="1.2"/>
    <path d="M32 20 Q34 12 40 12" fill="none" stroke="${GOLD_DK}" stroke-width="2"/>
    <path d="M36 14 Q42 16 40 22" fill="${GOLD_LT}"/>
    <path d="M26 30 Q28 28 30 32" fill="none" stroke="${WOOD}" stroke-width="1.4"/>
  `),
  braceletOfSoften: tile(`
    <ellipse cx="32" cy="34" rx="16" ry="12" fill="none" stroke="url(#au)" stroke-width="5"/>
    <ellipse cx="32" cy="34" rx="10" ry="7" fill="none" stroke="${GOLD_DK}" stroke-width="1.4"/>
    <circle cx="32" cy="22" r="3.4" fill="${GOLD_LT}"/>
    <path d="M20 34 H16 M48 34 H44" stroke="${GOLD}" stroke-width="2"/>
  `),
  fireSwords: tile(`
    <path d="M24 12 L28 38 H20 Z" fill="url(#au)"/>
    <path d="M40 12 L44 38 H36 Z" fill="url(#au)"/>
    <path d="M16 38 H32 M32 38 H48" stroke="${GOLD_LT}" stroke-width="2.4"/>
    <path d="M24 40 V50 M40 40 V50" stroke="${GOLD_DK}" stroke-width="2.4"/>
    <path d="M22 18 Q18 12 24 8 Q22 14 26 16" fill="${FLAME}"/>
    <path d="M42 18 Q38 12 44 8 Q42 14 46 16" fill="${FLAME}"/>
  `),
  fireArrows: tile(`
    <path d="M14 40 L46 16" stroke="url(#au)" stroke-width="2.6"/>
    <path d="M42 14 L50 14 L46 22 Z" fill="${GOLD_LT}"/>
    <path d="M16 42 L12 50 L22 46 Z" fill="${GOLD_DK}"/>
    <path d="M40 20 Q36 12 44 10 Q40 16 46 18" fill="${FLAME}"/>
    <path d="M18 36 L48 48" stroke="${GOLD}" stroke-width="2"/>
  `),
  mineUpgrade: tile(`
    <path d="M12 50 L20 30 H44 L52 50 Z" fill="#4a3424" stroke="${GOLD_DK}" stroke-width="1.3"/>
    <path d="M22 50 V38 Q32 28 42 38 V50" fill="${IRON}"/>
    <path d="M32 24 V10 M26 16 L32 10 L38 16" fill="none" stroke="${GOLD_LT}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
  `),
  gold: tile(`
    <ellipse cx="32" cy="40" rx="14" ry="6" fill="${GOLD_DK}"/>
    <ellipse cx="32" cy="34" rx="14" ry="6" fill="url(#au)" stroke="${IRON}" stroke-width="1.1"/>
    <ellipse cx="32" cy="28" rx="14" ry="6" fill="${GOLD_LT}" stroke="${IRON}" stroke-width="1.1"/>
    <path d="M26 28 H38" stroke="${GOLD_DK}" stroke-width="1.4"/>
  `),
  gem: tile(`
    <path d="M32 12 L48 28 L32 52 L16 28 Z" fill="${GEM}" stroke="${GEM_DK}" stroke-width="1.4"/>
    <path d="M16 28 H48 L32 12 Z" fill="#d4a8ee"/>
    <path d="M32 12 L32 52" stroke="#f0d8ff" stroke-opacity="0.45" stroke-width="1.2"/>
  `),
  hero: tile(`
    <path d="M18 24 L24 14 L32 20 L40 14 L46 24 Z" fill="${GOLD_LT}" stroke="${IRON}" stroke-width="1.1"/>
    <circle cx="32" cy="32" r="8" fill="url(#au)"/>
    <path d="M22 42 Q32 38 42 42 L40 52 H24 Z" fill="${GOLD_DK}"/>
  `),
  powers: tile(`
    <circle cx="32" cy="32" r="16" fill="none" stroke="url(#au)" stroke-width="2.4"/>
    <circle cx="32" cy="32" r="6" fill="${GOLD_LT}"/>
    <path d="M32 12 V20 M32 44 V52 M12 32 H20 M44 32 H52" stroke="${GOLD}" stroke-width="2"/>
    <path d="M20 20 L25 25 M44 20 L39 25 M20 44 L25 39 M44 44 L39 39" stroke="${GOLD_DK}" stroke-width="1.8"/>
  `),
};

export const ICON_IDS = Object.keys(ICONS) as IconId[];

const cache = new Map<IconId, string>();

export function iconSvg(id: IconId): string {
  return ICONS[id];
}

export function iconSrc(id: IconId): string {
  const hit = cache.get(id);
  if (hit) return hit;
  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(ICONS[id])}`;
  cache.set(id, src);
  return src;
}

export function hasIcon(id: string): id is IconId {
  return id in ICONS;
}

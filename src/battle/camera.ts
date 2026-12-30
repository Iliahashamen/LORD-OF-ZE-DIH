export {
  ZOOM_STEPS,
  clampCamera,
  createCamera,
  drawZoom,
  jumpCamera,
  panCamera,
  snapCamera,
  stepZoom,
  tickCamera,
  tweenZoom,
  zoomCameraAt,
  zoomCameraBy,
  holdBattlePoint,
  viewRect,
  type Camera,
  type ViewInset,
} from '../render/projection';
import type { ViewInset } from '../render/projection';

export type { ViewInset };

/** Top command bar and bottom army bar. Battle pan keeps units inside this band. */
export const BATTLE_INSET: ViewInset = { top: 84, bottom: 168 };

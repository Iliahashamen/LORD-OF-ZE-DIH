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
} from '../render/projection';
import type { ViewInset } from '../render/projection';

/** Top command bar and bottom army bar. Battle pan keeps units inside this band. */
export const BATTLE_INSET: ViewInset = { top: 84, bottom: 168 };

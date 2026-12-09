import type { WallDef } from "./levels";

/** Společné konstanty fyziky a validace úrovní (musí sedět s GameScene). */
export const BALL_RADIUS = 11;

export const DESIGN_WIDTH = 360;
export const DESIGN_HEIGHT = 640;

/** Vnitřní hrany obvodu (souřadnice odpovídají středům segmentů). */
export const FRAME_TOP = 32;
export const FRAME_BOTTOM = 608;
export const FRAME_INNER_LEFT = 32;
export const FRAME_INNER_RIGHT = 328;
const FRAME_H_SPAN = FRAME_BOTTOM - FRAME_TOP;

/** Vodorovné úseky do rohů (svislé segmenty končí na y=32 / y=608). */
const PERIMETER_H_SPAN = 344;

export const PERIMETER_WALLS: WallDef[] = [
  { cx: 180, cy: 20, w: PERIMETER_H_SPAN, h: 24 },
  { cx: 180, cy: 620, w: PERIMETER_H_SPAN, h: 24 },
  { cx: 20, cy: 320, w: 24, h: FRAME_H_SPAN },
  { cx: 340, cy: 320, w: 24, h: FRAME_H_SPAN }
];

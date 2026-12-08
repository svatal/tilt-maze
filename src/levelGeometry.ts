/**
 * Kontroly návrhu úrovní. Volají je jen unit testy (tests/levelRules.test.ts), ne hra.
 */

import {
  BALL_RADIUS,
  DESIGN_HEIGHT,
  DESIGN_WIDTH,
  FRAME_BOTTOM,
  FRAME_INNER_LEFT,
  FRAME_INNER_RIGHT,
  FRAME_TOP,
  PERIMETER_WALLS
} from "./constants";
import { MAX_FLOOR_HEIGHT_GRAD, floorHeightGradient } from "./floorHeight";
import {
  auditShortestPathClearance,
  hasClearStraightCorridor,
  isFreePoint,
  isLevelSolvable,
  maxFreeVerticalRun,
  pathToGoalLengthRatio,
  shortestPathVisitsRect
} from "./levelSolvability";
import type { LevelDef, LevelRule, WallDef } from "./levels";

/** Kulička (⌀ 2r + rezerva) neprojede užší štěrbinou ani kratším volným úsekem. */
const NARROW_FACE_GAP_MAX = 2 * BALL_RADIUS + 4;

const WALL_EPS = 0.5;
/** Min. mezera mezi obrysem pasti a obdélníkem zdi (logická kolize — ne vizuální halo). */
const TRAP_WALL_CLEARANCE = 1;

function isPerimeterWall(w: WallDef): boolean {
  return PERIMETER_WALLS.some(
    (p) =>
      Math.abs(p.cx - w.cx) < WALL_EPS &&
      Math.abs(p.cy - w.cy) < WALL_EPS &&
      Math.abs(p.w - w.w) < WALL_EPS &&
      Math.abs(p.h - w.h) < WALL_EPS
  );
}

function interiorWalls(lvl: LevelDef): WallDef[] {
  return lvl.walls.filter((w) => !isPerimeterWall(w));
}

const TYPICAL_WALL_THICKNESS = 14;

function wallAabbOverlapDepth(a: WallDef, b: WallDef): { ox: number; oy: number } | null {
  const hwA = a.w / 2;
  const hhA = a.h / 2;
  const hwB = b.w / 2;
  const hhB = b.h / 2;
  const ox = Math.min(a.cx + hwA, b.cx + hwB) - Math.max(a.cx - hwA, b.cx - hwB);
  const oy = Math.min(a.cy + hhA, b.cy + hhB) - Math.max(a.cy - hhA, b.cy - hhB);
  if (ox <= 0.5 || oy <= 0.5) return null;
  return { ox, oy };
}

/** Vnitřní zdi nesmí do sebe přesahovat více než jako čisté T-spoje (≈ tloušťka segmentu). */
function interiorWallOverlapViolations(lvl: LevelDef): string[] {
  const walls = interiorWalls(lvl);
  const viol: string[] = [];
  const T = TYPICAL_WALL_THICKNESS;
  for (let i = 0; i < walls.length; i++) {
    for (let j = i + 1; j < walls.length; j++) {
      const o = wallAabbOverlapDepth(walls[i], walls[j]);
      if (!o) continue;
      const m = Math.max(o.ox, o.oy);
      const n = Math.min(o.ox, o.oy);
      if (m > T + 0.5 && n > T / 2 + 0.5) {
        viol.push(
          `přesah ${o.ox.toFixed(1)}×${o.oy.toFixed(1)} mezi (${walls[i].cx},${walls[i].cy}) a (${walls[j].cx},${walls[j].cy})`
        );
      }
    }
  }
  return viol;
}

function wallBox(w: WallDef) {
  return { l: w.cx - w.w / 2, r: w.cx + w.w / 2, t: w.cy - w.h / 2, b: w.cy + w.h / 2 };
}

function axisOverlap(a: number, b: number, c: number, d: number): number {
  return Math.min(b, d) - Math.max(a, c);
}

function gapChannelBlocked(walls: WallDef[], rect: { l: number; r: number; t: number; b: number }, skip: WallDef[]): boolean {
  if (rect.r - rect.l < 0.5 || rect.b - rect.t < 0.5) return true;
  for (const w of walls) {
    if (skip.includes(w)) continue;
    const b = wallBox(w);
    if (axisOverlap(b.l, b.r, rect.l, rect.r) > 0 && axisOverlap(b.t, b.b, rect.t, rect.b) > 0) {
      return true;
    }
  }
  return false;
}

function isHorizontalSlab(w: WallDef): boolean {
  return w.w > w.h + WALL_EPS;
}

function isVerticalSlab(w: WallDef): boolean {
  return w.h >= w.w - WALL_EPS;
}

/**
 * Štěrbiny mezi tvářemi zdí (vnitřní i obvod), kde by se kulička (⌀ 2r) nevešla,
 * ale štěrbina je úzká — logická chyba, ne záměrná chodba (ty jsou ≥ DOOR/GAP).
 */
function narrowWallFaceGapViolations(lvl: LevelDef): string[] {
  const walls = lvl.walls;
  const viol: string[] = [];
  const maxG = NARROW_FACE_GAP_MAX;
  const hz = walls.filter(isHorizontalSlab);
  const vz = walls.filter(isVerticalSlab);

  const push = (msg: string, rect: { l: number; r: number; t: number; b: number }, skip: WallDef[]) => {
    if (!gapChannelBlocked(walls, rect, skip)) viol.push(msg);
  };

  for (const v of vz) {
    const vb = wallBox(v);
    for (const h of hz) {
      const hb = wallBox(h);
      const xOv = axisOverlap(vb.l, vb.r, hb.l, hb.r);
      if (xOv < 6) continue;
      const gBelow = hb.t - vb.b;
      if (gBelow > WALL_EPS && gBelow < maxG) {
        push(
          `svislá–spodní vodorovná mezera ${gBelow.toFixed(1)}px u (${v.cx},${v.cy})↔(${h.cx},${h.cy})`,
          { l: Math.max(vb.l, hb.l), r: Math.min(vb.r, hb.r), t: vb.b, b: hb.t },
          [v, h]
        );
      }
      const gAbove = vb.t - hb.b;
      if (gAbove > WALL_EPS && gAbove < maxG) {
        push(
          `vodorovná–horní svislá mezera ${gAbove.toFixed(1)}px u (${h.cx},${h.cy})↔(${v.cx},${v.cy})`,
          { l: Math.max(vb.l, hb.l), r: Math.min(vb.r, hb.r), t: hb.b, b: vb.t },
          [v, h]
        );
      }
    }
  }

  for (let i = 0; i < hz.length; i++) {
    for (let j = i + 1; j < hz.length; j++) {
      if (Math.abs(hz[i].cy - hz[j].cy) > 3) continue;
      const a = wallBox(hz[i]);
      const b = wallBox(hz[j]);
      let g = 0;
      let rect: { l: number; r: number; t: number; b: number };
      if (b.l > a.r) {
        g = b.l - a.r;
        rect = { l: a.r, r: b.l, t: Math.min(a.t, b.t), b: Math.max(a.b, b.b) };
      } else if (a.l > b.r) {
        g = a.l - b.r;
        rect = { l: b.r, r: a.l, t: Math.min(a.t, b.t), b: Math.max(a.b, b.b) };
      } else continue;
      if (g > WALL_EPS && g < maxG) {
        push(
          `vodorovná–vodorovná mezera ${g.toFixed(1)}px u (${hz[i].cx},${hz[i].cy})↔(${hz[j].cx},${hz[j].cy})`,
          rect,
          [hz[i], hz[j]]
        );
      }
    }
  }

  for (const h of hz) {
    const hb = wallBox(h);
    for (const v of vz) {
      const vb = wallBox(v);
      const yOv = axisOverlap(hb.t, hb.b, vb.t, vb.b);
      if (yOv < 6) continue;
      const gR = vb.l - hb.r;
      if (gR > WALL_EPS && gR < maxG) {
        push(
          `konec vodorovné–svislá mezera ${gR.toFixed(1)}px u (${h.cx},${h.cy})↔(${v.cx},${v.cy})`,
          { l: hb.r, r: vb.l, t: Math.max(hb.t, vb.t), b: Math.min(hb.b, vb.b) },
          [h, v]
        );
      }
      const gL = hb.l - vb.r;
      if (gL > WALL_EPS && gL < maxG) {
        push(
          `svislá–konec vodorovné mezera ${gL.toFixed(1)}px u (${v.cx},${v.cy})↔(${h.cx},${h.cy})`,
          { l: vb.r, r: hb.l, t: Math.max(hb.t, vb.t), b: Math.min(hb.b, vb.b) },
          [v, h]
        );
      }
    }
  }

  return viol;
}

/** Past (kruh) protíná obdélník zdi, pokud vzdálenost středů < r + tolerance. */
function trapOverlapsWall(
  trap: { x: number; y: number; r: number },
  wall: WallDef,
  clearance: number = TRAP_WALL_CLEARANCE
): boolean {
  const hw = wall.w / 2;
  const hh = wall.h / 2;
  const dx = Math.abs(trap.x - wall.cx) - hw;
  const dy = Math.abs(trap.y - wall.cy) - hh;
  const adx = Math.max(0, dx);
  const ady = Math.max(0, dy);
  return Math.hypot(adx, ady) < trap.r + clearance;
}

function trapOverlapsAnyWall(lvl: LevelDef, clearance: number = TRAP_WALL_CLEARANCE): boolean {
  for (const t of lvl.traps) {
    for (const w of lvl.walls) {
      if (trapOverlapsWall(t, w, clearance)) return true;
    }
  }
  return false;
}

function isSpawnAndGoalClear(lvl: LevelDef, ballRadius: number = BALL_RADIUS): boolean {
  if (!isFreePoint(lvl.start.x, lvl.start.y, ballRadius, lvl)) return false;
  if (!isFreePoint(lvl.goal.x, lvl.goal.y, lvl.goal.r + ballRadius, lvl)) return false;
  for (const t of lvl.traps) {
    if (Math.hypot(lvl.goal.x - t.x, lvl.goal.y - t.y) < lvl.goal.r + t.r + 4) return false;
  }
  return true;
}

export type LevelCheck =
  | "solvable"
  | "clearStartAndGoal"
  | "trapsClearOfWalls"
  | "wallsOnBoard"
  | "noWallOverlap"
  | "noNarrowGaps"
  | "maxSlopeGradient"
  | LevelRule["kind"];

export type LevelProblem = { check: LevelCheck; detail: string };

/** Obecné kontroly pro každou úroveň plus její vlastní `rules`. Prázdné pole = úroveň je v pořádku. */
export function validateLevel(lvl: LevelDef): LevelProblem[] {
  const results: [LevelCheck, string | null][] = [
    ["solvable", isLevelSolvable(lvl) ? null : `BFS nenajde cestu s poloměrem ${BALL_RADIUS}`],
    ["clearStartAndGoal", isSpawnAndGoalClear(lvl) ? null : "start nebo cíl koliduje se zdí nebo pastí"],
    ["trapsClearOfWalls", trapOverlapsAnyWall(lvl) ? "past protíná zeď" : null],
    ["wallsOnBoard", lvl.walls.every(wallInsideBoard) ? null : "zeď přesahuje desku"],
    ["noWallOverlap", interiorWallOverlapViolations(lvl).join("; ") || null],
    ["noNarrowGaps", narrowWallFaceGapViolations(lvl).join("; ") || null],
    ["maxSlopeGradient", slopeGradientProblem(lvl)],
    ...lvl.rules.map((rule): [LevelCheck, string | null] => [rule.kind, ruleProblem(lvl, rule)])
  ];
  return results.flatMap(([check, detail]) => (detail === null ? [] : [{ check, detail }]));
}

function wallInsideBoard(w: WallDef): boolean {
  return w.cx - w.w / 2 >= 0 && w.cx + w.w / 2 <= DESIGN_WIDTH && w.cy - w.h / 2 >= 0 && w.cy + w.h / 2 <= DESIGN_HEIGHT;
}

/** Numerický gradient na mřížce smí MAX_FLOOR_HEIGHT_GRAD překročit jen o chybu diference. */
const SLOPE_GRADIENT_TOLERANCE = 1.0005;

function slopeGradientProblem(lvl: LevelDef): string | null {
  let maxG = 0;
  for (let y = FRAME_TOP; y < FRAME_BOTTOM; y += 4) {
    for (let x = FRAME_INNER_LEFT; x < FRAME_INNER_RIGHT; x += 4) {
      const g = floorHeightGradient(x, y, lvl.slopes);
      maxG = Math.max(maxG, Math.hypot(g.dx, g.dy));
    }
  }
  return maxG > MAX_FLOOR_HEIGHT_GRAD * SLOPE_GRADIENT_TOLERANCE ? `|∇h| ${maxG.toFixed(4)} > ${MAX_FLOOR_HEIGHT_GRAD}` : null;
}

function ruleProblem(lvl: LevelDef, rule: LevelRule): string | null {
  switch (rule.kind) {
    case "goalAcrossBoard":
      return goalAcrossBoardProblem(lvl);
    case "noTraps":
      return lvl.traps.length > 0 ? `${lvl.traps.length} pastí` : null;
    case "noInteriorWalls": {
      const n = interiorWalls(lvl).length;
      return n > 0 ? `${n} vnitřních zdí` : null;
    }
    case "minTraps":
      return lvl.traps.length < rule.n ? `${lvl.traps.length} pastí < ${rule.n}` : null;
    case "minSlopes":
      return lvl.slopes.length < rule.n ? `${lvl.slopes.length} sklonů < ${rule.n}` : null;
    case "noStraightShot":
      return hasClearStraightCorridor(lvl) ? "přímá trasa start → cíl není blokovaná" : null;
    case "minPathRatio": {
      const ratio = pathToGoalLengthRatio(lvl);
      return ratio == null || ratio < rule.ratio ? `BFS cesta / přímka ${ratio?.toFixed(2) ?? "—"} < ${rule.ratio}` : null;
    }
    case "noCenterShaft": {
      let free = 0;
      for (let y = 130; y <= 580; y += 22) {
        if (isFreePoint(DESIGN_WIDTH / 2, y, BALL_RADIUS, lvl)) free++;
      }
      return free > 12 ? `volná středová šachta (${free} vzorků)` : null;
    }
    case "noFreeEdgeRun": {
      const run = Math.max(...rule.xs.map((x) => maxFreeVerticalRun(lvl, x, rule.yMin, rule.yMax, BALL_RADIUS, 2)));
      return run >= NARROW_FACE_GAP_MAX ? `volný svislý úsek ${run}px ≥ ${NARROW_FACE_GAP_MAX}px` : null;
    }
    case "routeClearance": {
      const audit = auditShortestPathClearance(lvl, rule.px);
      if (!audit) return `bez cesty s rezervou ${rule.px}px`;
      const minCorridor = 2 * (BALL_RADIUS + rule.px);
      if (audit.minWallSurfaceClearance < rule.px) return `rezerva ke zdi ${audit.minWallSurfaceClearance.toFixed(1)}px`;
      if (audit.minTrapSurfaceClearance < rule.px) return `rezerva k pasti ${audit.minTrapSurfaceClearance.toFixed(1)}px`;
      if (audit.minCorridorFaceWidth < minCorridor) return `úžina ${audit.minCorridorFaceWidth.toFixed(1)}px < ${minCorridor}px`;
      return null;
    }
    case "routeThrough":
      return shortestPathVisitsRect(lvl, rule.x0, rule.x1, rule.y0, rule.y1) ? null : "nejkratší cesta obchází povinný úsek";
  }
}

/** Míření přes desku: start dole, cíl nahoře, cíl mimo rohy i střed. */
function goalAcrossBoardProblem(lvl: LevelDef): string | null {
  const midY = DESIGN_HEIGHT / 2;
  if (!(lvl.start.y > midY && lvl.goal.y < midY)) {
    return "cíl musí být v horní polovině a start v dolní";
  }
  const cornerDist = 52;
  const nearLeft = lvl.goal.x < cornerDist;
  const nearRight = lvl.goal.x > DESIGN_WIDTH - cornerDist;
  const nearTop = lvl.goal.y < cornerDist;
  const nearBottom = lvl.goal.y > DESIGN_HEIGHT - cornerDist;
  if ((nearLeft && nearTop) || (nearRight && nearTop) || (nearLeft && nearBottom) || (nearRight && nearBottom)) {
    return "cíl nesmí být v rohu";
  }
  const centerR = 70;
  if (Math.hypot(lvl.goal.x - DESIGN_WIDTH / 2, lvl.goal.y - DESIGN_HEIGHT / 2) < centerR) {
    return "cíl nesmí být uprostřed desky";
  }
  return null;
}

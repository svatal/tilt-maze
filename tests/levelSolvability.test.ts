import { describe, expect, it } from "vitest";
import {
  ROUTE_MIN_CORRIDOR_FACE_PX,
  ROUTE_TRAP_SURFACE_CLEARANCE_PX,
  ROUTE_WALL_SURFACE_CLEARANCE_PX,
  auditShortestPathClearance,
  isLevelSolvable,
  shortestPathBypassesRectYBand,
  shortestPathVisitsRect
} from "../src/levelSolvability";
import { LEVELS } from "../src/levels";
import { BALL_RADIUS } from "../src/constants";

describe("levelSolvability", () => {
  it("existuje přesně 15 úrovní", () => {
    expect(LEVELS).toHaveLength(15);
    expect(LEVELS.map((l) => l.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  });

  it("úroveň 14: cesta musí vést koridorem — nelze obcházet z boku", () => {
    const l14 = LEVELS.find((l) => l.id === 14)!;
    const x0 = 118;
    const x1 = 242;
    const y0 = 300;
    const y1 = 520;
    expect(isLevelSolvable(l14)).toBe(true);
    expect(shortestPathVisitsRect(l14, x0, x1, y0, y1)).toBe(true);
    expect(shortestPathBypassesRectYBand(l14, x0, x1, y0, y1)).toBe(false);
  });

  it("úroveň 9: uzavřený bypass a vnitřní trasa se zadanou rezervou", () => {
    const l9 = LEVELS.find((l) => l.id === 9)!;
    const audit = auditShortestPathClearance(l9);
    expect(audit).not.toBeNull();
    expect(audit!.maxFreeRunAtBypass).toBeLessThan(26);
    expect(isLevelSolvable(l9, BALL_RADIUS + ROUTE_WALL_SURFACE_CLEARANCE_PX)).toBe(true);
    expect(audit!.minWallSurfaceClearance).toBeGreaterThanOrEqual(ROUTE_WALL_SURFACE_CLEARANCE_PX);
    expect(audit!.minTrapSurfaceClearance).toBeGreaterThanOrEqual(ROUTE_TRAP_SURFACE_CLEARANCE_PX);
    expect(audit!.minCorridorFaceWidth).toBeGreaterThanOrEqual(ROUTE_MIN_CORRIDOR_FACE_PX);
  });
});

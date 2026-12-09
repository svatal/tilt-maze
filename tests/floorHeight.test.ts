import { describe, expect, it } from "vitest";
import {
  MAX_FLOOR_HEIGHT_GRAD,
  bowlCircularAmplitude,
  composeBoardHoleAndFloorTilts,
  featureHeightAt,
  floorHeightAt,
  floorHeightGradient,
  floorHeightTilt,
  type FloorBowlCircle,
  type FloorRamp
} from "../src/floorHeight";
import { LEVELS } from "../src/levels";

const basin: FloorBowlCircle = {
  shape: "bowl",
  cx: 180,
  cy: 320,
  r: 50,
  amplitude: -bowlCircularAmplitude(50)
};
const hill: FloorBowlCircle = {
  shape: "bowl",
  cx: 180,
  cy: 320,
  r: 50,
  amplitude: bowlCircularAmplitude(50)
};

const ramp: FloorRamp = { shape: "ramp", lowSide: "top", split: 220, band: 40 };

describe("floorHeight", () => {
  it("součet výšek z features", () => {
    expect(floorHeightAt(180, 320, [])).toBe(0);
    expect(featureHeightAt(180, 320, basin)).toBe(-bowlCircularAmplitude(50));
    expect(featureHeightAt(180, 320, hill)).toBe(bowlCircularAmplitude(50));
  });

  it("jamka: gradient směřuje ke středu (tilt dolů do jamky)", () => {
    const t = floorHeightTilt(228, 320, [basin]);
    expect(t.ax).toBeLessThan(0);
    expect(Math.hypot(t.ax, t.ay)).toBeGreaterThan(0.12);
  });

  it("kopec: opačný směr než jamka", () => {
    const b = floorHeightTilt(210, 330, [basin]);
    const h = floorHeightTilt(210, 330, [hill]);
    expect(Math.sign(b.ax)).toBe(-Math.sign(h.ax) || (b.ax === 0 && h.ax === 0));
  });

  it("stupňová rampa: dvě rovinné nástupnice přes celou šířku", () => {
    expect(featureHeightAt(20, 120, ramp)).toBe(0);
    expect(featureHeightAt(340, 120, ramp)).toBe(0);
    expect(featureHeightAt(20, 400, ramp)).toBeCloseTo(0.44, 10);
    expect(featureHeightAt(340, 400, ramp)).toBeCloseTo(0.44, 10);
  });

  it.each([
    { lowSide: "top", low: [180, 150], high: [180, 250] },
    { lowSide: "bottom", low: [180, 250], high: [180, 150] },
    { lowSide: "left", low: [150, 300], high: [250, 300] },
    { lowSide: "right", low: [250, 300], high: [150, 300] }
  ] as const)("rampa s nížinou $lowSide: výška 0 → 0,011·band přes pásmo", ({ lowSide, low, high }) => {
    const r: FloorRamp = { shape: "ramp", lowSide, split: 200, band: 40 };
    expect(featureHeightAt(low[0], low[1], r)).toBe(0);
    expect(featureHeightAt(high[0], high[1], r)).toBeCloseTo(0.44, 10);
    expect(featureHeightAt(200, 200, r)).toBeCloseTo(0.22, 10);
  });

  it("stupňová rampa: gradient jen v pásmu sklonu", () => {
    const onSlope = floorHeightGradient(180, 225, [ramp]);
    expect(Math.abs(onSlope.dy)).toBeCloseTo(MAX_FLOOR_HEIGHT_GRAD, 3);
    const highPlateau = floorHeightGradient(180, 500, [ramp]);
    expect(Math.abs(highPlateau.dy)).toBeLessThan(1e-6);
    const lowPlateau = floorHeightGradient(180, 80, [ramp]);
    expect(Math.abs(lowPlateau.dy)).toBeLessThan(1e-6);
  });

  it("stupňová rampa: na vysoké nástupnici nulový tilt", () => {
    const t = floorHeightTilt(180, 520, [ramp]);
    expect(t.ax).toBe(0);
    expect(t.ay).toBe(0);
  });

  it("mesa: nížiny nahoře i dole, plochý střed", () => {
    const m = LEVELS[14].slopes[0];
    expect(m.shape).toBe("mesa");
    expect(featureHeightAt(180, 50, m)).toBeLessThan(0.02);
    expect(featureHeightAt(180, 590, m)).toBeLessThan(0.02);
    const mid = featureHeightAt(180, 318, m);
    expect(mid).toBeGreaterThan(0.4);
    expect(floorHeightGradient(180, 318, [m]).dx).toBe(0);
    expect(Math.abs(floorHeightGradient(180, 318, [m]).dy)).toBeLessThan(1e-6);
  });

  describe("úroveň 13: eliptický kopec", () => {
    const level = LEVELS.find((l) => l.id === 13)!;
    const hillRect = level.slopes[0];
    if (hillRect?.shape !== "bowlRect") throw new Error("úroveň 13 má mít jako první sklon bowlRect");
    const { cx, cy, w, h } = hillRect;
    const peak = MAX_FLOOR_HEIGHT_GRAD * (h / 2);

    it("vrchol 0,011·h/2 uprostřed, kužel klesá k nule na okraji elipsy", () => {
      expect(h).toBeLessThan(w);
      const at = (x: number, y: number) => floorHeightAt(x, y, level.slopes);
      expect(at(cx, cy)).toBeCloseTo(peak, 10);
      expect(at(cx + w / 4, cy)).toBeCloseTo(peak / 2, 10);
      expect(at(cx, cy - h / 4)).toBeCloseTo(peak / 2, 10);
      expect(at(cx + w / 4, cy + h / 4)).toBeCloseTo(peak * (1 - Math.SQRT1_2), 10);
      expect(at(cx - w / 2, cy)).toBeCloseTo(0, 10);
      expect(at(cx, cy + h / 2)).toBeCloseTo(0, 10);
      expect(at(cx, cy - h / 2 - 10)).toBe(0);
    });

    it("u okraje tilt míří od vrcholu: na kratší poloose |∇h|=0,011 → 2,2·sin(atan(0,011·48))", () => {
      const top = floorHeightTilt(cx, cy - (3 / 8) * h, level.slopes);
      expect(top.ax).toBeCloseTo(0, 10);
      expect(top.ay).toBeCloseTo(-1.02721, 4);
      const bottom = floorHeightTilt(cx, cy + (3 / 8) * h, level.slopes);
      expect(bottom.ay).toBeCloseTo(1.02721, 4);
      const right = floorHeightTilt(cx + (3 / 8) * w, cy, level.slopes);
      expect(right.ax).toBeGreaterThan(0);
      expect(right.ax).toBeLessThan(-top.ay);
      expect(right.ay).toBeCloseTo(0, 10);
    });
  });

  it("composeBoardHoleAndFloorTilts přičte sklon jamky: |∇h|=0,011 → 2,2·sin(atan(0,011·48)) ke středu", () => {
    const c = composeBoardHoleAndFloorTilts(0.2, 0, 228, 320, null, [], [basin]);
    expect(c.ax).toBeCloseTo(0.2 - 1.02721, 4);
    expect(c.ay).toBeCloseTo(0, 10);
  });
});

import { describe, expect, it } from "vitest";
import { PERIMETER_WALLS } from "../src/constants";
import { bowlCircularAmplitude } from "../src/floorHeight";
import { validateLevel, type LevelCheck } from "../src/levelGeometry";
import { LEVELS, type LevelDef, type WallDef } from "../src/levels";

const failedChecks = (level: LevelDef): LevelCheck[] => validateLevel(level).map((p) => p.check);

const level = (id: number): LevelDef => LEVELS.find((l) => l.id === id)!;
const withWalls = (id: number, ...extra: WallDef[]): LevelDef => ({ ...level(id), walls: [...level(id).walls, ...extra] });

const BROKEN: { check: LevelCheck; defect: string; level: LevelDef }[] = [
  { check: "solvable", defect: "zeď přes celou desku odřízne cíl", level: withWalls(2, { cx: 180, cy: 200, w: 296, h: 14 }) },
  { check: "clearStartAndGoal", defect: "start uvnitř zdi", level: { ...level(2), start: { x: 228, y: 395 } } },
  { check: "clearStartAndGoal", defect: "cíl zasahuje do rámu", level: { ...level(2), goal: { x: 278, y: 40, r: 24 } } },
  {
    check: "trapsClearOfWalls",
    defect: "past leží na zdi",
    level: { ...level(6), traps: [{ x: 90, y: 450, r: 16 }, ...level(6).traps.slice(1)] }
  },
  { check: "wallsOnBoard", defect: "zeď trčí za okraj desky", level: withWalls(2, { cx: 350, cy: 300, w: 40, h: 14 }) },
  { check: "noWallOverlap", defect: "dvě zdi se kříží", level: withWalls(2, { cx: 228, cy: 400, w: 100, h: 30 }) },
  { check: "noNarrowGaps", defect: "štěrbina 7 px mezi zdmi", level: withWalls(2, { cx: 200, cy: 330, w: 14, h: 100 }) },
  {
    check: "maxSlopeGradient",
    defect: "jamka s dvojnásobnou hloubkou",
    level: { ...level(11), slopes: [{ shape: "bowl", cx: 178, cy: 390, r: 76, amplitude: -2 * bowlCircularAmplitude(76) }] }
  },
  { check: "goalAcrossBoard", defect: "cíl ve spodní polovině", level: { ...level(1), goal: { x: 248, y: 450, r: 26 } } },
  { check: "goalAcrossBoard", defect: "cíl v rohu", level: { ...level(1), goal: { x: 318, y: 40, r: 26 } } },
  { check: "goalAcrossBoard", defect: "cíl uprostřed desky", level: { ...level(1), goal: { x: 180, y: 300, r: 26 } } },
  { check: "noTraps", defect: "výuková úroveň s pastí", level: { ...level(1), traps: [{ x: 180, y: 400, r: 14 }] } },
  { check: "noTraps", defect: "úroveň jen se zdmi s pastí", level: { ...level(2), traps: [{ x: 300, y: 250, r: 12 }] } },
  { check: "noInteriorWalls", defect: "výuková úroveň s vnitřní zdí", level: withWalls(1, { cx: 180, cy: 400, w: 100, h: 14 }) },
  { check: "noInteriorWalls", defect: "slalom s vnitřní zdí", level: withWalls(10, { cx: 180, cy: 560, w: 40, h: 14 }) },
  { check: "minTraps", defect: "slalom jen se třemi pastmi", level: { ...level(10), traps: level(10).traps.slice(0, 3) } },
  { check: "noStraightShot", defect: "start a cíl bez překážky mezi nimi", level: { ...level(2), walls: PERIMETER_WALLS } },
  {
    check: "minPathRatio",
    defect: "krátká objížďka jedné zdi",
    level: { ...level(3), goal: { x: 298, y: 100, r: 15 }, walls: [...PERIMETER_WALLS, { cx: 180, cy: 350, w: 14, h: 200 }] }
  },
  {
    check: "noCenterShaft",
    defect: "serpentína bez prostřední zdi",
    level: { ...level(3), walls: level(3).walls.filter((w) => !(w.cx === 180 && w.h > w.w)) }
  },
  {
    check: "noFreeEdgeRun",
    defect: "slalom bez pastí u levého kraje",
    level: { ...level(10), traps: level(10).traps.filter((t) => t.x !== 51) }
  },
  {
    check: "noFreeEdgeRun",
    defect: "otevřený obchvat podél levého kraje",
    level: { ...level(9), walls: level(9).walls.filter((w) => w.cx !== 46) }
  },
  { check: "minSlopes", defect: "sklonová úroveň bez sklonu", level: { ...level(11), slopes: [] } },
  {
    check: "routeClearance",
    defect: "past zúží průchod pod 2·(r + 6) px",
    level: { ...level(9), traps: [...level(9).traps, { x: 180, y: 408, r: 18 }] }
  },
  {
    check: "routeThrough",
    defect: "zavřený koridor pastí, trasa vede volným pruhem vlevo",
    level: {
      ...level(14),
      walls: [...level(14).walls.filter((w) => !(w.cx === 68 && w.h === 14)), { cx: 180, cy: 450, w: 124, h: 14 }]
    }
  }
];

describe("pravidla úrovní", () => {
  it("dodané úrovně projdou všemi kontrolami", () => {
    for (const lvl of LEVELS) {
      expect(validateLevel(lvl), `úroveň ${lvl.id}`).toEqual([]);
    }
  });

  it.each(BROKEN)("$check odhalí: $defect", ({ check, level: broken }) => {
    expect(failedChecks(broken)).toContain(check);
  });
});

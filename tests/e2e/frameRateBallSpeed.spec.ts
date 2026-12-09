import type { Page } from "@playwright/test";
import { expect, test } from "./tiltTest";
import { dismissSensorBannerIfPresent, startGameFromMenu } from "./helpers/playwrightTilt";

/**
 * Stejný náklon musí kuličku rozjet stejně při 30, 60 i 120 Hz.
 *
 * Test zastaví smyčku Phaseru a krokuje ji sám s virtuálním časem. Obnovovací frekvence je tak přesná
 * a nezávisí na rychlosti stroje. Matter si fyzikální kroky po 1000/60 ms odměřuje sám, stejně jako ve hře.
 */

/** Úroveň 1 nemá vnitřní zdi, pasti ani svahy. Nad startem je volno až k rámu. */
const START = { x: 72, y: 560 };
/** Kurzor nad středem plochy: náklon „nahoru“ jako telefon skloněný asi o 4°. Za RUN_MS kulička nedojede na MAX_SPEED. */
const POINTER_NY = -0.4;
/** Phaser po focusu 120 snímků ořezává delta na 1000/60 ms. Matter průměruje posledních 100 snímků. */
const WARMUP_FRAMES = 150;
const RUN_MS = 400;
/** Poloha kuličky se čte každých 100 ms virtuálního času. */
const SAMPLE_MS = 100;

type Roll = { ys: number[]; steps: number; sceneDeltaMs: number };

async function rollUp(page: Page, hz: number, query = ""): Promise<Roll> {
  await startGameFromMenu(page, 0, query);
  await dismissSensorBannerIfPresent(page);
  await page.evaluate(({ x, y }) => {
    (window as unknown as { __e2ePlaceBall?: (px: number, py: number) => void }).__e2ePlaceBall?.(x, y);
  }, START);

  await page.getByRole("button", { name: "Myš", exact: true }).click();
  const box = await page.locator("#game-container canvas").boundingBox();
  if (!box) throw new Error("Chybí canvas pro ovládání myší");
  await page.mouse.move(box.x + box.width / 2, box.y + (box.height / 2) * (1 + POINTER_NY));

  return page.evaluate(
    ({ hz, warmupFrames, runMs, sampleMs }) => {
      type Loop = { sleep: () => void; step: (time: number) => void; lastTime: number; delta: number };
      type Body = { position: { x: number; y: number } };
      const w = window as unknown as {
        __tiltMazeGame: { loop: Loop };
        __tiltMazeScene: {
          ball: { body: Body };
          matter: { world: { on: (ev: string, fn: () => void) => void } };
        };
        __e2eUnpinBall: () => void;
      };
      const loop = w.__tiltMazeGame.loop;
      const scene = w.__tiltMazeScene;
      loop.sleep();
      let time = loop.lastTime;
      const frameMs = 1000 / hz;
      const frame = () => {
        time += frameMs;
        loop.step(time);
      };

      for (let i = 0; i < warmupFrames; i++) frame();

      let steps = 0;
      scene.matter.world.on("afterupdate", () => steps++);
      w.__e2eUnpinBall();
      const ys = [scene.ball.body.position.y];
      const framesPerSample = Math.round(sampleMs / frameMs);
      for (let s = 0; s < runMs / sampleMs; s++) {
        for (let i = 0; i < framesPerSample; i++) frame();
        ys.push(scene.ball.body.position.y);
      }
      return { ys, steps, sceneDeltaMs: loop.delta };
    },
    { hz, warmupFrames: WARMUP_FRAMES, runMs: RUN_MS, sampleMs: SAMPLE_MS }
  );
}

/** Rychlost v px/s v každém 100ms úseku jízdy. */
function speeds(roll: Roll): number[] {
  return roll.ys.slice(1).map((y, i) => ((roll.ys[i] - y) / SAMPLE_MS) * 1000);
}

/** Rychlost na konci jízdy a zrychlení mezi posledními dvěma úseky, kdy je vyhlazení náklonu ustálené. */
function measure(roll: Roll): { speed: number; accel: number } {
  const v = speeds(roll);
  const speed = v[v.length - 1];
  return { speed, accel: ((speed - v[v.length - 2]) / SAMPLE_MS) * 1000 };
}

async function rollAtRates(page: Page, query = ""): Promise<Record<number, { speed: number; accel: number }>> {
  const out: Record<number, { speed: number; accel: number }> = {};
  for (const hz of [30, 60, 120]) {
    const roll = await rollUp(page, hz, query);
    expect(roll.sceneDeltaMs, "scéna dostává snímky po 1000/hz ms").toBeCloseTo(1000 / hz, 6);
    expect(roll.steps, "Matter krokuje po 1000/60 ms při každé frekvenci").toBe((RUN_MS / 1000) * 60);
    out[hz] = measure(roll);
  }
  return out;
}

test("E2E: rychlost a zrychlení kuličky nezávisí na obnovovací frekvenci", async ({ page }) => {
  const m = await rollAtRates(page);
  for (const hz of [30, 120]) {
    expect(m[hz].speed / m[60].speed, `rychlost při ${hz} Hz vůči 60 Hz`).toBeGreaterThan(0.9);
    expect(m[hz].speed / m[60].speed, `rychlost při ${hz} Hz vůči 60 Hz`).toBeLessThan(1.1);
    expect(m[hz].accel / m[60].accel, `zrychlení při ${hz} Hz vůči 60 Hz`).toBeGreaterThan(0.97);
    expect(m[hz].accel / m[60].accel, `zrychlení při ${hz} Hz vůči 60 Hz`).toBeLessThan(1.03);
  }
});

test("E2E: při 60 Hz jede kulička stejně jako s ?smooth=old", async ({ page }) => {
  const now = measure(await rollUp(page, 60));
  const old = measure(await rollUp(page, 60, "smooth=old"));
  expect(now.speed).toBeCloseTo(old.speed, 6);
  expect(now.accel).toBeCloseTo(old.accel, 6);
});

test("E2E: ?smooth=old tlačí kuličku jednou za snímek, zrychlení roste s frekvencí", async ({ page }) => {
  const m = await rollAtRates(page, "smooth=old");
  expect(m[30].accel / m[60].accel).toBeLessThan(0.75);
  expect(m[120].accel / m[60].accel).toBeGreaterThan(1.3);
});

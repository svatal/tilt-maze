import { expect, test } from "./tiltTest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startGameFromMenu } from "./helpers/playwrightTilt";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "../..");
const basePath = (process.env.E2E_BASE_PATH ?? "/tilt-maze/").replace(/\/?$/, "/");

type SceneTilt = {
  tilt: {
    getSensorSnapshot: () => { orientValid: number };
    update: (d: number, s: number) => { ax: number; ay: number };
  };
};

test.beforeAll(() => {
  if (!fs.existsSync(path.join(root, "dist", "index.html"))) {
    throw new Error("Spusťte nejdřív npm run build (chybí dist/)");
  }
});

test("E2E: start s nakloněným telefonem polohu nevynuluje, tlačítko Kalibrovat ano", async ({ page }) => {
  await startGameFromMenu(page, 0, "", { beta: 20, gamma: 0 });
  await page.waitForFunction(() => {
    const scene = (window as unknown as { __tiltMazeScene?: SceneTilt }).__tiltMazeScene;
    return (scene?.tilt.getSensorSnapshot().orientValid ?? 0) > 0;
  });
  const settle = () =>
    page.evaluate(() => {
      const scene = (window as unknown as { __tiltMazeScene?: SceneTilt }).__tiltMazeScene!;
      let out = { ax: 0, ay: 0 };
      for (let i = 0; i < 60; i++) out = scene.tilt.update(16, 1);
      return out;
    });
  expect(Math.hypot(...Object.values(await settle()))).toBeGreaterThan(0.5);

  await page.locator("#btn-cal").click();
  expect(Math.hypot(...Object.values(await settle()))).toBeLessThan(0.05);
});

test("E2E: po návratu do menu kontrola senzorů neukáže banner přes menu", async ({ page }) => {
  await page.goto(`${basePath}?e2e=1`, { waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("main-menu")).toBeVisible({ timeout: 15000 });
  await page.locator('button[data-level-index="0"]').click();
  await expect(page.locator("#tilt-maze-ui")).toBeVisible();
  await page.locator("#btn-menu").click();
  await expect(page.getByTestId("main-menu")).toBeVisible({ timeout: 10000 });
  // Banner se ukazuje jen jednou za relaci. Bez záznamu by ho běžící kontrola zobrazila znovu.
  await page.evaluate(() => sessionStorage.clear());
  await page.waitForTimeout(2500);
  await expect(page.locator("#tilt-maze-sensor-warn")).toHaveCount(0);
  await expect(page.locator("#tilt-maze-sensor-desktop-hint")).toHaveCount(0);
});

test("E2E: bez DeviceOrientationEvent (HTTP na IP v LAN) se úroveň spustí", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  await page.addInitScript(() => {
    const w = window as unknown as { DeviceOrientationEvent?: unknown; DeviceMotionEvent?: unknown };
    delete w.DeviceOrientationEvent;
    delete w.DeviceMotionEvent;
  });
  await page.goto(`${basePath}?e2e=1`, { waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("main-menu")).toBeVisible({ timeout: 15000 });
  await page.locator('button[data-level-index="0"]').click();
  await expect(page.locator("#tilt-maze-ui")).toBeVisible({ timeout: 10000 });
  expect(errors, errors.join("\n")).toEqual([]);
});

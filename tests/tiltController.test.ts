import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MOUSE_MAX_FORCE, type PlayAreaRect } from "../src/mouseTiltMapping";
import { TiltController, type TiltControllerOptions, type TiltOutput } from "../src/tilt";
import { createFakeEventTarget, keydown, type FakeEventTarget } from "./support/fakeEventTarget";

const G = 9.81;
const sinDeg = (deg: number) => Math.sin((deg * Math.PI) / 180);
const cosDeg = (deg: number) => Math.cos((deg * Math.PI) / 180);

/** Herní plocha 200×400 px se středem (200, 250). */
const AREA: PlayAreaRect = { left: 100, top: 50, width: 200, height: 400 };
const RIGHT_EDGE = { clientX: 300, clientY: 250 };
const CENTER = { clientX: 200, clientY: 250 };

/** GravitySensor z Generic Sensor API. Hodnoty posílá test přes `read`. */
class FakeGravitySensor {
  static current: FakeGravitySensor | null = null;
  private readonly events = createFakeEventTarget();
  readonly addEventListener = this.events.addEventListener;
  readonly removeEventListener = this.events.removeEventListener;
  x = 0;
  y = 0;
  z = 0;
  running = false;

  constructor() {
    FakeGravitySensor.current = this;
  }

  start() {
    this.running = true;
  }

  stop() {
    this.running = false;
  }

  read(x: number, y: number, z: number) {
    Object.assign(this, { x, y, z });
    this.events.dispatch("reading");
  }

  fail() {
    this.events.dispatch("error", { error: new Error("NotReadableError") });
  }

  listenerCount() {
    return this.events.listenerCount();
  }
}

let virtualTime = 0;
let win: FakeEventTarget;
const controllers: TiltController[] = [];

beforeEach(() => {
  virtualTime = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => virtualTime);
  vi.useFakeTimers();
  win = createFakeEventTarget();
  vi.stubGlobal("window", win);
  FakeGravitySensor.current = null;
});

afterEach(() => {
  for (const c of controllers.splice(0)) c.destroy();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function startController(options: TiltControllerOptions = {}): Promise<TiltController> {
  const c = new TiltController(options);
  controllers.push(c);
  await c.startSensors();
  return c;
}

/** Posouvá virtuální čas po 50 ms, aby kontrola zdraví viděla správné performance.now(). */
function advance(ms: number) {
  for (let left = ms; left > 0; left -= 50) {
    const step = Math.min(50, left);
    virtualTime += step;
    vi.advanceTimersByTime(step);
  }
}

/** Asi 2 s snímků po 16 ms. Čas senzorů mezitím stojí, takže se vyhlazení ustálí. */
function settle(c: TiltController): TiltOutput {
  let out = { ax: 0, ay: 0 };
  for (let i = 0; i < 120; i++) out = c.update(16, 1);
  return out;
}

/** Ustálený směr síly po osách jako −1, 0 nebo 1. |hodnota| pod 0,05 je nula. */
function direction(c: TiltController) {
  const out = settle(c);
  const axis = (v: number) => (Math.abs(v) < 0.05 ? 0 : Math.sign(v));
  return { x: axis(out.ax), y: axis(out.ay) };
}

function orientation(gamma: number | null, beta: number | null) {
  win.dispatch("deviceorientation", { gamma, beta });
}

function motion(x: number | null, y: number | null, z: number | null = G) {
  win.dispatch("devicemotion", { accelerationIncludingGravity: { x, y, z } });
}

/**
 * Zdroj naklonění. Gravitační vektor je v konvenci W3C: telefon položený displejem nahoru
 * čte (0, 0, +9,81), zvednutá horní hrana dává kladné y, pravá hrana dolů záporné x.
 */
type Source = {
  name: string;
  install?: () => void;
  /** Horní hrana zvednutá o `deg` stupňů (záporné = sklopená). */
  pitch: (deg: number) => void;
  /** Pravá hrana skloněná dolů o `deg` stupňů (záporné = levá). */
  roll: (deg: number) => void;
};

const ORIENTATION: Source = {
  name: "deviceorientation",
  pitch: (deg) => orientation(0, deg),
  roll: (deg) => orientation(deg, 0)
};

const MOTION: Source = {
  name: "devicemotion",
  pitch: (deg) => motion(0, G * sinDeg(deg), G * cosDeg(deg)),
  roll: (deg) => motion(-G * sinDeg(deg), 0, G * cosDeg(deg))
};

const GRAVITY: Source = {
  name: "GravitySensor",
  install: () => vi.stubGlobal("GravitySensor", FakeGravitySensor),
  pitch: (deg) => FakeGravitySensor.current!.read(0, G * sinDeg(deg), G * cosDeg(deg)),
  roll: (deg) => FakeGravitySensor.current!.read(-G * sinDeg(deg), 0, G * cosDeg(deg))
};

/** Spustí senzory zdroje a zkalibruje na telefon položený naplocho. */
async function startFlat(src: Source): Promise<TiltController> {
  src.install?.();
  const c = await startController();
  src.pitch(0);
  c.calibrate();
  return c;
}

function healthCallbacks() {
  return {
    onSensorDesktopHint: vi.fn(),
    onSensorDataStale: vi.fn(),
    onSensorDataRecovered: vi.fn()
  };
}

describe("TiltController: senzory", () => {
  it.each([
    { pose: "pravá hrana dolů (γ > 0)", gamma: 20, beta: 0, expected: { x: 1, y: 0 } },
    { pose: "levá hrana dolů (γ < 0)", gamma: -20, beta: 0, expected: { x: -1, y: 0 } },
    { pose: "jen γ, β chybí", gamma: 20, beta: null, expected: { x: 1, y: 0 } }
  ])("deviceorientation, $pose: kulička se kutálí ke klesající hraně", async ({ gamma, beta, expected }) => {
    const c = await startController();
    orientation(gamma, beta);
    expect(direction(c)).toEqual(expected);
  });

  it.each([ORIENTATION, MOTION, GRAVITY])(
    "$name: zvednutá horní hrana posílá kuličku dolů, sklopená nahoru",
    async (src) => {
      const c = await startFlat(src);
      src.pitch(20);
      expect(direction(c)).toEqual({ x: 0, y: 1 });
      src.pitch(-20);
      expect(direction(c)).toEqual({ x: 0, y: -1 });
    }
  );

  // Znaménko osy x u devicemotion a GravitySensor záměrně nepřipínáme: dnes je opačné než u deviceorientation.
  it.each([MOTION, GRAVITY])("$name: náklon do strany působí jen vodorovně a opačný náklon opačně", async (src) => {
    const c = await startFlat(src);
    src.roll(20);
    const one = settle(c);
    src.roll(-20);
    const other = settle(c);
    expect(Math.abs(one.ax)).toBeGreaterThan(0.1);
    expect(other.ax).toBeCloseTo(-one.ax, 2);
    expect(one.ay).toBeCloseTo(0, 2);
    expect(other.ay).toBeCloseTo(0, 2);
  });

  it.each([MOTION, GRAVITY])("$name: kalibrace udělá z aktuální polohy nulu", async (src) => {
    src.install?.();
    const c = await startController();
    src.pitch(20);
    c.calibrate();
    expect(direction(c)).toEqual({ x: 0, y: 0 });
    src.pitch(35);
    expect(direction(c)).toEqual({ x: 0, y: 1 });
  });

  it.each([ORIENTATION, MOTION, GRAVITY])("$name: když data přestanou chodit, náklon do 1 s odezní", async (src) => {
    const c = await startFlat(src);
    src.pitch(20);
    advance(200);
    expect(direction(c)).toEqual({ x: 0, y: 1 });
    advance(800);
    expect(direction(c)).toEqual({ x: 0, y: 0 });
  });

  it("deviceorientation má přednost před devicemotion", async () => {
    const c = await startController();
    ORIENTATION.pitch(20);
    MOTION.roll(20);
    expect(direction(c)).toEqual({ x: 0, y: 1 });
  });

  it("devicemotion: událost bez os nesmaže poslední platný náklon", async () => {
    const c = await startController();
    MOTION.pitch(20);
    motion(null, null, null);
    expect(direction(c)).toEqual({ x: 0, y: 1 });
  });

  it("devicemotion: prudký náraz nedá neomezenou sílu", async () => {
    const c = await startController();
    motion(0, 40, 0);
    const hard = settle(c);
    motion(0, 80, 0);
    const harder = settle(c);
    expect(hard.ay).toBeGreaterThan(1);
    expect(harder.ay).toBeCloseTo(hard.ay, 3);
  });

  it("stopSensors zastaví GravitySensor a odebere jeho posluchače", async () => {
    const c = await startFlat(GRAVITY);
    const sensor = FakeGravitySensor.current!;
    expect(sensor.running).toBe(true);
    c.stopSensors();
    expect(sensor.running).toBe(false);
    expect(sensor.listenerCount()).toBe(0);
  });
});

describe("TiltController: myš", () => {
  it("zapnutá myš přebije čerstvý senzor, po vypnutí řídí zase senzor", async () => {
    const onMouseTiltVisual = vi.fn();
    const c = await startController({ getPlayArea: () => AREA, onMouseTiltVisual });
    ORIENTATION.roll(-20);
    expect(direction(c)).toEqual({ x: -1, y: 0 });

    c.setMouseArmed(true);
    win.dispatch("pointermove", RIGHT_EDGE);
    const out = settle(c);
    expect(out.ax).toBeCloseTo(MOUSE_MAX_FORCE, 2);
    expect(out.ay).toBeCloseTo(0, 2);
    expect(onMouseTiltVisual).toHaveBeenLastCalledWith(1, 0, true);

    win.dispatch("pointermove", CENTER);
    expect(direction(c)).toEqual({ x: 0, y: 0 });

    c.setMouseArmed(false);
    expect(direction(c)).toEqual({ x: -1, y: 0 });
  });

  it("klávesa M přepíná myš, ne však při psaní do pole ani při držení klávesy", async () => {
    const onMouseArmedChange = vi.fn();
    const c = await startController({ getPlayArea: () => AREA, onMouseArmedChange });
    win.dispatch("keydown", keydown("m"));
    expect(c.isMouseArmed()).toBe(true);
    expect(onMouseArmedChange).toHaveBeenLastCalledWith(true);

    win.dispatch("keydown", keydown("M", { repeat: true }));
    win.dispatch("keydown", keydown("m", { target: { tagName: "INPUT" } }));
    expect(c.isMouseArmed()).toBe(true);

    win.dispatch("keydown", keydown("M"));
    expect(c.isMouseArmed()).toBe(false);
    expect(onMouseArmedChange).toHaveBeenLastCalledWith(false);
  });

  it("destroy odebere všechny posluchače okna včetně myši", async () => {
    const c = await startController({ getPlayArea: () => AREA });
    c.destroy();
    expect(win.listenerCount()).toBe(0);
  });
});

describe("TiltController: upozornění na senzory", () => {
  it("platná data z devicemotion skryjí upozornění při další kontrole", async () => {
    const cb = healthCallbacks();
    await startController(cb);
    for (let t = 0; t < 3000; t += 100) {
      MOTION.pitch(20);
      advance(100);
    }
    expect(cb.onSensorDataRecovered).toHaveBeenCalled();
    expect(cb.onSensorDataStale).not.toHaveBeenCalled();
    expect(cb.onSensorDesktopHint).not.toHaveBeenCalled();
  });

  it("výpadek dat: po ~2 s plné varování, nová platná orientace ho hned zruší", async () => {
    const cb = healthCallbacks();
    await startController(cb);
    MOTION.pitch(20);
    advance(2500);
    expect(cb.onSensorDataStale).toHaveBeenCalled();

    cb.onSensorDataRecovered.mockClear();
    orientation(10, 30);
    expect(cb.onSensorDataRecovered).toHaveBeenCalledTimes(1);
    expect(cb.onSensorDesktopHint).not.toHaveBeenCalled();
  });

  it.each([
    { name: "téměř vodorovný telefon (γ 2°, β −1,5°) je platný senzor", sample: () => orientation(2, -1.5), stale: false },
    { name: "devicemotion se samými nulami je blokovaný senzor", sample: () => motion(0, 0, 0), stale: true }
  ])("$name", async ({ sample, stale }) => {
    const cb = healthCallbacks();
    await startController(cb);
    for (let t = 0; t < 2500; t += 100) {
      sample();
      advance(100);
    }
    expect(cb.onSensorDataStale.mock.calls.length > 0).toBe(stale);
    expect(cb.onSensorDesktopHint).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: "GravitySensor hlásí jen chyby",
      install: () => vi.stubGlobal("GravitySensor", FakeGravitySensor),
      afterStart: () => FakeGravitySensor.current!.fail()
    },
    {
      name: "GravitySensor nejde vytvořit",
      install: () =>
        vi.stubGlobal(
          "GravitySensor",
          class {
            constructor() {
              throw new Error("SecurityError");
            }
          }
        ),
      afterStart: () => {}
    }
  ])("$name: plné varování hned při první kontrole, ne desktopová nápověda", async ({ install, afterStart }) => {
    install();
    const cb = healthCallbacks();
    await startController(cb);
    afterStart();
    advance(400);
    expect(cb.onSensorDataStale).toHaveBeenCalled();
    expect(cb.onSensorDesktopHint).not.toHaveBeenCalled();
  });

  it("myš, která řídí, drží upozornění zticha i bez senzorů", async () => {
    const cb = healthCallbacks();
    const c = await startController({ ...cb, getPlayArea: () => AREA });
    c.setMouseArmed(true);
    win.dispatch("pointermove", RIGHT_EDGE);
    advance(5000);
    expect(cb.onSensorDesktopHint).not.toHaveBeenCalled();
    expect(cb.onSensorDataStale).not.toHaveBeenCalled();
  });
});

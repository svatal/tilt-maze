import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TiltController, requestIOSMotionPermission } from "../src/tilt";

type EvFn = (ev: Event) => void;

function makeWindowStub() {
  const listeners = new Map<string, Set<EvFn>>();
  return {
    addEventListener(type: string, fn: EvFn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: EvFn) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type: string, ev: object) {
      for (const fn of [...(listeners.get(type) ?? [])]) fn(ev as Event);
    },
    listenerCount(...types: string[]) {
      return types.reduce((n, t) => n + (listeners.get(t)?.size ?? 0), 0);
    }
  };
}

const SENSOR_EVENTS = ["deviceorientation", "devicemotion"];

/** Dost snímků na to, aby vyhlazení (SMOOTH) dokonvergovalo k hrubé hodnotě. */
function settle(c: TiltController) {
  let out = { ax: 0, ay: 0 };
  for (let i = 0; i < 60; i++) out = c.update(16, 1);
  return out;
}

describe("TiltController: životní cyklus senzorů", () => {
  let virtualTime = 0;
  let win: ReturnType<typeof makeWindowStub>;

  beforeEach(() => {
    virtualTime = 0;
    vi.spyOn(performance, "now").mockImplementation(() => virtualTime);
    vi.useFakeTimers();
    win = makeWindowStub();
    vi.stubGlobal("window", win);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("start senzorů polohu nevynuluje, kalibrace vezme aktuální polohu", async () => {
    const c = new TiltController();
    await c.startSensors();

    virtualTime = 100;
    win.dispatch("deviceorientation", { gamma: 0, beta: 20 });
    expect(settle(c).ay).toBeCloseTo(Math.sin((20 * Math.PI) / 180) * 2.2, 2);

    c.calibrate();
    const held = settle(c);
    expect(Math.abs(held.ax)).toBeLessThan(0.01);
    expect(Math.abs(held.ay)).toBeLessThan(0.01);

    win.dispatch("deviceorientation", { gamma: 0, beta: 30 });
    expect(settle(c).ay).toBeCloseTo(Math.sin((10 * Math.PI) / 180) * 2.2, 2);

    c.destroy();
  });

  it("stopSensors odebere posluchače senzorů a zastaví kontrolu zdraví", async () => {
    const onSensorDataStale = vi.fn();
    const onSensorDesktopHint = vi.fn();
    const c = new TiltController({ onSensorDataStale, onSensorDesktopHint });
    await c.startSensors();
    expect(win.listenerCount(...SENSOR_EVENTS)).toBe(2);

    c.stopSensors();
    expect(win.listenerCount(...SENSOR_EVENTS)).toBe(0);

    virtualTime = 5000;
    vi.advanceTimersByTime(5000);
    expect(onSensorDataStale).not.toHaveBeenCalled();
    expect(onSensorDesktopHint).not.toHaveBeenCalled();

    c.destroy();
  });

  it("destroy během čekání na oprávnění nenechá posluchače ani časovač", async () => {
    let grant!: () => void;
    const pending = new Promise<{ state: PermissionState }>((resolve) => {
      grant = () => resolve({ state: "granted" });
    });
    vi.stubGlobal("navigator", { permissions: { query: () => pending } });

    const onSensorDataStale = vi.fn();
    const onSensorDesktopHint = vi.fn();
    const c = new TiltController({ onSensorDataStale, onSensorDesktopHint });
    const starting = c.startSensors();
    c.destroy();
    grant();
    await starting;

    expect(win.listenerCount(...SENSOR_EVENTS, "keydown")).toBe(0);
    virtualTime = 5000;
    vi.advanceTimersByTime(5000);
    expect(onSensorDataStale).not.toHaveBeenCalled();
    expect(onSensorDesktopHint).not.toHaveBeenCalled();
  });
});

describe("requestIOSMotionPermission", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("bez DeviceOrientationEvent (nezabezpečený kontext) vrátí true, ne výjimku", async () => {
    expect("DeviceOrientationEvent" in globalThis).toBe(false);
    await expect(requestIOSMotionPermission()).resolves.toBe(true);
  });

  it("zamítnutí na iOS vrátí false", async () => {
    vi.stubGlobal("DeviceOrientationEvent", { requestPermission: () => Promise.resolve("denied") });
    vi.stubGlobal("DeviceMotionEvent", { requestPermission: () => Promise.resolve("denied") });
    await expect(requestIOSMotionPermission()).resolves.toBe(false);
  });
});

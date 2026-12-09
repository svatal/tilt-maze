import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TiltController } from "../src/tilt";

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
    }
  };
}

const STEP_BETA = 20;
const STEP_AY = Math.sin((STEP_BETA * Math.PI) / 180) * 2.2;

describe("TiltController: vyhlazení náklonu", () => {
  let virtualTime = 0;
  let win: ReturnType<typeof makeWindowStub>;

  beforeEach(() => {
    virtualTime = 100;
    vi.spyOn(performance, "now").mockImplementation(() => virtualTime);
    win = makeWindowStub();
    vi.stubGlobal("window", win);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  /** Jakou část skoku v náklonu výstup urazí za 100 ms při dané obnovovací frekvenci. */
  async function responseAfter100ms(hz: number, search = ""): Promise<number> {
    vi.stubGlobal("location", { search });
    const c = new TiltController();
    await c.startSensors();
    win.dispatch("deviceorientation", { gamma: 0, beta: STEP_BETA });
    const dt = 1000 / hz;
    let ay = 0;
    for (let i = 0; i < Math.round(100 / dt); i++) {
      virtualTime += dt;
      ay = c.update(dt).ay;
    }
    c.destroy();
    return ay / STEP_AY;
  }

  it("odezva za 100 ms nezávisí na obnovovací frekvenci", async () => {
    const at60 = await responseAfter100ms(60);
    expect(await responseAfter100ms(30)).toBeCloseTo(at60, 9);
    expect(await responseAfter100ms(120)).toBeCloseTo(at60, 9);
  });

  it("při 60 Hz odpovídá původnímu vyhlazení (?smooth=old)", async () => {
    expect(await responseAfter100ms(60)).toBeCloseTo(await responseAfter100ms(60, "?smooth=old"), 9);
  });

  it("?smooth=old vrátí původní vyhlazení, rychlejší s vyšší frekvencí", async () => {
    const old30 = await responseAfter100ms(30, "?smooth=old");
    const old60 = await responseAfter100ms(60, "?smooth=old");
    const old120 = await responseAfter100ms(120, "?smooth=old");
    expect(old30).toBeLessThan(old60 - 0.1);
    expect(old120).toBeGreaterThan(old60 + 0.1);
  });
});

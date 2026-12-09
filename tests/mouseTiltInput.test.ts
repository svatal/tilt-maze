import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { MouseTiltInput } from "../src/mouseTiltInput";
import { MOUSE_MAX_FORCE, type PlayAreaRect } from "../src/mouseTiltMapping";
import { createFakeEventTarget, keydown, type FakeEventTarget } from "./support/fakeEventTarget";

/** Herní plocha 200×400 px, levý horní roh (100, 50), střed (200, 250). */
const AREA: PlayAreaRect = { left: 100, top: 50, width: 200, height: 400 };
const RIGHT_EDGE = { clientX: 300, clientY: 250 };
const TOP_EDGE = { clientX: 200, clientY: 50 };
const NEAR_CENTER = { clientX: 203, clientY: 254 };
const LEFT_OF_AREA = { clientX: 40, clientY: 250 };

const NEUTRAL = { x: 0, y: 0 };
const FULL_RIGHT = { x: MOUSE_MAX_FORCE, y: 0 };

describe("MouseTiltInput", () => {
  let win: FakeEventTarget;
  let input: MouseTiltInput;
  let onArmedChange: Mock<(armed: boolean) => void>;
  let onPointerTiltChange: Mock<(x: number, y: number, nx: number, ny: number, active: boolean) => void>;

  beforeEach(() => {
    win = createFakeEventTarget();
    vi.stubGlobal("window", win);
    onArmedChange = vi.fn();
    onPointerTiltChange = vi.fn();
    input = new MouseTiltInput({ getPlayArea: () => AREA, onArmedChange, onPointerTiltChange });
  });

  afterEach(() => {
    input.destroy();
    vi.unstubAllGlobals();
  });

  function moveTo(p: { clientX: number; clientY: number }) {
    win.dispatch("pointermove", p);
  }

  function armedAtRightEdge() {
    input.setArmed(true);
    moveTo(RIGHT_EDGE);
    expect(input.getRawTilt()).toEqual(FULL_RIGHT);
  }

  it("vypnutá myš nenaklání, ať je kurzor kdekoli", () => {
    moveTo(RIGHT_EDGE);
    expect(input.isArmed()).toBe(false);
    expect(input.getRawTilt()).toEqual(NEUTRAL);
  });

  it("zapnutá myš naklání od středu ke kurzoru, na okraji plnou silou", () => {
    input.setArmed(true);
    moveTo(RIGHT_EDGE);
    expect(input.getRawTilt()).toEqual(FULL_RIGHT);
    expect(onPointerTiltChange).toHaveBeenLastCalledWith(MOUSE_MAX_FORCE, 0, 1, 0, true);

    moveTo(TOP_EDGE);
    expect(input.getRawTilt()).toEqual({ x: 0, y: -MOUSE_MAX_FORCE });
  });

  it("kurzor kousek od středu nechá desku rovně", () => {
    input.setArmed(true);
    moveTo(NEAR_CENTER);
    expect(input.getRawTilt()).toEqual(NEUTRAL);
  });

  it("zapnutí s kurzorem už na okraji naklání hned, bez dalšího pohybu", () => {
    moveTo(RIGHT_EDGE);
    input.setArmed(true);
    expect(input.getRawTilt()).toEqual(FULL_RIGHT);
  });

  it("kurzor mimo herní plochu = neutrál, myš zůstane zapnutá", () => {
    armedAtRightEdge();
    moveTo(LEFT_OF_AREA);
    expect(input.getRawTilt()).toEqual(NEUTRAL);
    expect(input.snapshot().pointerInside).toBe(false);
    expect(input.isArmed()).toBe(true);
    expect(onPointerTiltChange).toHaveBeenLastCalledWith(0, 0, 0, 0, false);
  });

  it("kurzor opustí okno (pointerleave) = neutrál", () => {
    armedAtRightEdge();
    win.dispatch("pointerleave");
    expect(input.getRawTilt()).toEqual(NEUTRAL);
    expect(input.snapshot().pointerInside).toBe(false);
    expect(onPointerTiltChange).toHaveBeenLastCalledWith(0, 0, 0, 0, false);
  });

  it("toggleArmed zapíná a vypíná; vypnutí vrátí neutrál", () => {
    input.toggleArmed();
    expect(input.isArmed()).toBe(true);
    expect(onArmedChange).toHaveBeenLastCalledWith(true);
    moveTo(RIGHT_EDGE);

    input.toggleArmed();
    expect(input.isArmed()).toBe(false);
    expect(onArmedChange).toHaveBeenLastCalledWith(false);
    expect(input.getRawTilt()).toEqual(NEUTRAL);
    expect(onPointerTiltChange).toHaveBeenLastCalledWith(0, 0, 0, 0, false);
  });

  it("Escape vypne zapnutou myš; vypnuté myši Escape nebere", () => {
    armedAtRightEdge();
    const esc = keydown("Escape");
    win.dispatch("keydown", esc);
    expect(input.isArmed()).toBe(false);
    expect(input.getRawTilt()).toEqual(NEUTRAL);
    expect(esc.defaultPrevented).toBe(true);

    const second = keydown("Escape");
    win.dispatch("keydown", second);
    expect(second.defaultPrevented).toBe(false);
  });

  it("ztráta fokusu okna myš vypne; návrat fokusu ji znovu nezapne", () => {
    armedAtRightEdge();
    win.dispatch("blur");
    expect(input.isArmed()).toBe(false);
    expect(input.getRawTilt()).toEqual(NEUTRAL);
    expect(input.snapshot().windowFocused).toBe(false);

    win.dispatch("focus");
    expect(input.snapshot().windowFocused).toBe(true);
    expect(input.isArmed()).toBe(false);
  });

  it("destroy odebere všechny posluchače okna a vrátí neutrál", () => {
    armedAtRightEdge();
    input.destroy();
    expect(win.listenerCount()).toBe(0);
    expect(input.getRawTilt()).toEqual(NEUTRAL);
  });
});

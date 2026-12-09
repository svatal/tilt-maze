type Listener = (ev: Event) => void;

/** Náhrada `window` (nebo senzoru) pro testy v Node: drží posluchače a umí jim poslat událost. */
export function createFakeEventTarget() {
  const listeners = new Map<string, Set<Listener>>();
  return {
    addEventListener(type: string, fn: Listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: Listener) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type: string, ev: object = {}) {
      for (const fn of [...(listeners.get(type) ?? [])]) fn(ev as Event);
    },
    listenerCount(): number {
      let n = 0;
      for (const set of listeners.values()) n += set.size;
      return n;
    }
  };
}

export type FakeEventTarget = ReturnType<typeof createFakeEventTarget>;

export type FakeKeydown = {
  key: string;
  repeat: boolean;
  target: { tagName: string } | null;
  defaultPrevented: boolean;
  preventDefault: () => void;
};

export function keydown(key: string, opts: { repeat?: boolean; target?: { tagName: string } } = {}): FakeKeydown {
  return {
    key,
    repeat: opts.repeat ?? false,
    target: opts.target ?? null,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    }
  };
}

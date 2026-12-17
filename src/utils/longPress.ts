/** How long Enter or the send button is held before the language choice opens. */
export const HOLD_MS = 1500;

/** One hold: start() arms a timer, end() returns true when it was a short press (the timer had not fired). */
export function createHold(ms: number, onHold: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let fired = false;
  return {
    start() {
      if (timer !== undefined) return;
      fired = false;
      timer = setTimeout(() => {
        timer = undefined;
        fired = true;
        onHold();
      }, ms);
    },
    /** Ends the press. True: released before the time, so it counts as a normal press. */
    end(): boolean {
      const armed = timer !== undefined;
      if (armed) clearTimeout(timer);
      timer = undefined;
      return armed;
    },
    /** True once the timer has fired for the current press (and the release must not send). */
    get fired() {
      return fired;
    },
    reset() {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      fired = false;
    },
  };
}

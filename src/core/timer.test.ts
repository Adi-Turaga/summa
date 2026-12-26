import { it, expect } from "vitest";
import { SessionClock } from "./timer";
it("uses active monotonic time, excludes pauses, and clamps remaining time", () => {
  let now = 0;
  const c = new SessionClock(() => now);
  c.resume();
  now = 1520;
  expect(c.elapsed()).toBe(1520);
  c.pause();
  now = 90000;
  expect(c.elapsed()).toBe(1520);
  c.resume();
  now += 480;
  expect(c.elapsed()).toBe(2000);
  expect(c.remaining(1)).toBe(0);
  expect(c.remaining(3)).toBe(1000);
  c.resume();
  expect(c.elapsed()).toBe(2000);
});

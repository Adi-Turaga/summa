import { describe, it, expect } from "vitest";
import { aggregate, equivalent, streaks, summarize } from "./analytics";
import { Attempt, defaults, Session } from "./types";
export const attempt = (overrides: Partial<Attempt> = {}): Attempt => ({
  id: crypto.randomUUID(),
  sessionId: "one",
  op: "add",
  a: 12,
  b: 7,
  answer: 19,
  submitted: 19,
  correct: true,
  responseMs: 1000,
  incorrectAttempts: 0,
  skipped: false,
  timestamp: new Date().toISOString(),
  difficulty: "2 × 1 digits",
  ...overrides,
});
export const session = (overrides: Partial<Session> = {}): Session => ({
  id: "one",
  type: "game",
  startedAt: new Date().toISOString(),
  duration: 60,
  elapsed: 60000,
  settings: structuredClone(defaults),
  attempts: [
    attempt(),
    attempt({ responseMs: 3000, incorrectAttempts: 1 }),
    attempt({ correct: false, skipped: true }),
  ],
  ...overrides,
});
describe("statistics", () => {
  it("scores accuracy, CPM, streaks, average and median", () => {
    const result = summarize(session());
    expect(result.accuracy).toBeCloseTo(200 / 3, 10);
    expect(result).toMatchObject({
      correct: 2,
      incorrect: 1,
      skipped: 1,
      cpm: 2,
      average: 2000,
      median: 2000,
      longest: 1,
    });
  });
  it("handles empty sessions", () => {
    const m = summarize(session({ attempts: [], elapsed: 0 }));
    expect(m.accuracy).toBe(0);
    expect(m.cpm).toBe(0);
    expect(m.median).toBe(0);
    expect(aggregate([]).correct).toBe(0);
  });
  it("weights aggregate accuracy and pace by actual totals", () => {
    const m = aggregate([
      session(),
      session({ elapsed: 120000, attempts: [attempt()] }),
    ]);
    expect(m.correct).toBe(3);
    expect(m.accuracy).toBe(75);
    expect(m.cpm).toBe(1);
  });
  it("only compares scores for equivalent settings", () => {
    const a = session();
    expect(equivalent(a, session())).toBe(true);
    expect(equivalent(a, session({ duration: 120 }))).toBe(false);
    expect(equivalent(a, session({ type: "practice" }))).toBe(false);
    expect(
      equivalent(a, session({ settings: { ...defaults, negative: true } })),
    ).toBe(false);
  });
  it("tracks consecutive local calendar days", () => {
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    expect(
      streaks([session(), session({ startedAt: yesterday.toISOString() })]),
    ).toEqual({ current: 2, longest: 2 });
  });
});

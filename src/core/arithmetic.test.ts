import { describe, it, expect } from "vitest";
import { digits, generate, ProblemQueue, validateAnswer } from "./arithmetic";
import { defaults, names, Operation, presets, Settings } from "./types";
describe("arithmetic engine", () => {
  for (const difficulty of ["Easy", "Medium", "Hard"] as const) {
    for (const op of Object.keys(names) as Operation[])
      it(`${difficulty} ${op}: correctness and independent ranges`, () => {
        const settings = {
          ...defaults,
          difficulty,
          ranges: presets[difficulty],
        };
        for (let i = 0; i < 350; i++) {
          const p = generate(settings, op),
            range = settings.ranges[op];
          expect(digits(p.a)).toBeGreaterThanOrEqual(range.a[0]);
          expect(digits(p.a)).toBeLessThanOrEqual(range.a[1]);
          expect(digits(p.b)).toBeGreaterThanOrEqual(range.b[0]);
          expect(digits(p.b)).toBeLessThanOrEqual(range.b[1]);
          const expected =
            op === "add"
              ? p.a + p.b
              : op === "subtract"
                ? p.a - p.b
                : op === "multiply"
                  ? p.a * p.b
                  : p.a / p.b;
          expect(p.answer).toBe(expected);
          expect(Number.isInteger(p.answer)).toBe(true);
          expect(p.answer).toBeGreaterThanOrEqual(0);
          expect(p.b).not.toBe(0);
          if (difficulty === "Easy" && op === "divide")
            expect(p.answer).toBeLessThanOrEqual(9);
        }
      });
  }
  it("preserves mixed-digit operands", () => {
    const settings: Settings = {
      ...defaults,
      ranges: { ...defaults.ranges, add: { a: [1, 1], b: [3, 3] } },
    };
    for (let i = 0; i < 100; i++) {
      const p = generate(settings, "add");
      expect(digits(p.a)).toBe(1);
      expect(digits(p.b)).toBe(3);
    }
  });
  it("allows negative answers explicitly", () => {
    const settings = {
      ...defaults,
      negative: true,
      ranges: {
        ...defaults.ranges,
        subtract: {
          a: [1, 1] as [number, number],
          b: [3, 3] as [number, number],
        },
      },
    };
    expect(generate(settings, "subtract").answer).toBeLessThan(0);
    expect(() =>
      generate({ ...settings, negative: false }, "subtract"),
    ).toThrow("nonnegative");
  });
  it("validates numeric input without coercing incomplete or invalid answers", () => {
    expect(validateAnswer("42", 42)).toBe(true);
    expect(validateAnswer("-3", -3)).toBe(true);
    for (const s of ["", "-", "4.2", "42x", "4e1", "0x2a"])
      expect(validateAnswer(s, 42)).toBe(false);
    expect(validateAnswer("", 0)).toBe(false);
  });
  it("balances enabled operations and avoids nearby duplicates", () => {
    const q = new ProblemQueue(defaults),
      counts: Record<string, number> = {};
    let previous = "";
    for (let i = 0; i < 400; i++) {
      const p = q.next();
      counts[p.op] = (counts[p.op] || 0) + 1;
      const key = `${p.op}:${p.a}:${p.b}`;
      expect(key).not.toBe(previous);
      previous = key;
    }
    expect(Object.values(counts)).toEqual([100, 100, 100, 100]);
  });
  it("only uses enabled operations", () => {
    const q = new ProblemQueue({ ...defaults, operations: ["divide"] });
    for (let i = 0; i < 100; i++) expect(q.next().op).toBe("divide");
    expect(() => new ProblemQueue({ ...defaults, operations: [] })).toThrow(
      "Enable",
    );
  });
});

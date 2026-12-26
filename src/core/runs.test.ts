import { describe, expect, it } from "vitest";
import { participantName, runScope } from "./runs";
import { defaults, Session } from "./types";
import { validateImport } from "./storage";
const legacy: Session = {
  id: "old",
  type: "game",
  startedAt: new Date().toISOString(),
  duration: 60,
  elapsed: 60000,
  settings: defaults,
  attempts: [],
};
describe("named server runs", () => {
  it("preserves old history as local and validates server names", () => {
    expect(runScope(legacy)).toBe("local");
    expect(
      validateImport({ settings: defaults, sessions: [legacy] }).sessions,
    ).toEqual([legacy]);
    expect(participantName("  Zoë  ")).toBe("Zoë");
    for (const name of ["", "  ", "x".repeat(41), "bad\nname", null])
      expect(() => participantName(name)).toThrow();
    expect(() =>
      validateImport({
        settings: defaults,
        sessions: [{ ...legacy, scope: "server" }],
      }),
    ).toThrow();
    const named: Session = {
      ...legacy,
      scope: "server",
      participantName: "Alice",
    };
    expect(runScope(named)).toBe("server");
    expect(
      validateImport({ settings: defaults, sessions: [named] }).sessions[0]
        .participantName,
    ).toBe("Alice");
  });
});

import type { DatabaseSync as DatabaseType } from "node:sqlite";
import { createRequire } from "node:module";
const { DatabaseSync } = createRequire(import.meta.url)(
  "node:sqlite",
) as typeof import("node:sqlite");
import { beforeAll, afterAll, expect, it, vi } from "vitest";
import { defaults, Session } from "./types";
const state = vi.hoisted(() => ({ db: null as unknown as DatabaseType }));
vi.mock("@tauri-apps/plugin-sql", () => ({
  default: {
    load: async () => ({
      execute: async (query: string, args: unknown[] = []) =>
        state.db
          .prepare(query.replace(/\$\d+/g, "?"))
          .run(...(args as (string | number)[])),
      select: async (query: string, args: unknown[] = []) =>
        state.db
          .prepare(query.replace(/\$\d+/g, "?"))
          .all(...(args as (string | number)[])),
    }),
  },
}));
import {
  deleteSession,
  initialize,
  loadSessions,
  saveSession,
  saveSettings,
  loadSettings,
  resetSessions,
} from "./storage";
beforeAll(async () => {
  state.db = new DatabaseSync(":memory:");
  Object.defineProperty(window, "__TAURI_INTERNALS__", {
    value: {},
    configurable: true,
  });
  await initialize();
});
afterAll(() => {
  state.db.close();
  delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
});
it("creates native SQLite tables, saves sessions and attempts, upserts records, and resets", async () => {
  const s: Session = {
    id: "sql-one",
    type: "game",
    startedAt: new Date().toISOString(),
    duration: 60,
    elapsed: 60000,
    settings: defaults,
    attempts: [
      {
        id: "attempt-one",
        sessionId: "sql-one",
        op: "add",
        a: 1,
        b: 2,
        answer: 3,
        submitted: 3,
        correct: true,
        responseMs: 1000,
        incorrectAttempts: 0,
        skipped: false,
        difficulty: "1 × 1 digits",
        timestamp: new Date().toISOString(),
      },
    ],
  };
  await saveSettings({ ...defaults, theme: "dark" });
  expect((await loadSettings()).theme).toBe("dark");
  await saveSession(s);
  await saveSession(s);
  expect(await loadSessions()).toEqual([s]);
  expect(
    state.db.prepare("SELECT COUNT(*) AS count FROM attempts").get()?.count,
  ).toBe(1);
  expect(state.db.prepare("SELECT score FROM records").get()?.score).toBe(1);
  const remaining = { ...s, id: "sql-two", attempts: [] };
  await saveSession(remaining);
  await deleteSession(s.id);
  expect(await loadSessions()).toEqual([remaining]);
  expect(
    state.db.prepare("SELECT COUNT(*) AS count FROM attempts").get()?.count,
  ).toBe(0);
  expect(state.db.prepare("SELECT score FROM records").get()?.score).toBe(0);
  await resetSessions();
  expect(await loadSessions()).toEqual([]);
  expect(
    state.db.prepare("SELECT COUNT(*) AS count FROM attempts").get()?.count,
  ).toBe(0);
});

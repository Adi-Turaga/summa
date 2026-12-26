import { it, expect } from "vitest";
import { defaults, Session } from "./types";
import {
  deleteSession,
  loadSessions,
  loadSettings,
  resetSessions,
  saveSession,
  saveSettings,
  validateImport,
} from "./storage";
const s: Session = {
  id: "save-one",
  type: "practice",
  startedAt: new Date().toISOString(),
  duration: 0,
  elapsed: 600,
  settings: defaults,
  attempts: [],
};
it("persists preferences across reloads", async () => {
  await saveSettings({ ...defaults, theme: "dark" });
  expect((await loadSettings()).theme).toBe("dark");
});
it("saves and updates sessions idempotently", async () => {
  await saveSession(s);
  await saveSession({ ...s, elapsed: 999 });
  expect(await loadSessions()).toEqual([{ ...s, elapsed: 999 }]);
  await resetSessions();
  expect(await loadSessions()).toEqual([]);
});
it("rejects invalid import data", () => {
  expect(() => validateImport({ sessions: [] })).toThrow();
  expect(
    validateImport({ settings: defaults, sessions: [s] }).sessions,
  ).toHaveLength(1);
});

it("deletes only the selected run and its recovery checkpoint", async () => {
  await saveSession(s);
  await saveSession({ ...s, id: "keep" });
  localStorage.setItem("summa.active", JSON.stringify(s));
  await deleteSession(s.id);
  expect((await loadSessions()).map((session) => session.id)).toEqual(["keep"]);
  expect(localStorage.getItem("summa.active")).toBeNull();
  await resetSessions();
});

it("clears one history scope without deleting the other", async () => {
  const server: Session = {
    ...s,
    id: "named-server",
    scope: "server",
    participantName: "Alice",
  };
  await saveSession(s);
  await saveSession(server);
  await resetSessions("local");
  expect(await loadSessions()).toEqual([server]);
  await resetSessions("server");
  expect(await loadSessions()).toEqual([]);
});

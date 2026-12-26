import { RunScope, runScope, participantName } from "./runs";
import { serverHost, serverMode, serverRequest } from "./server";
import { defaults, Session, Settings } from "./types";
import { validateSettings } from "./preferences";
import { native, notify } from "./platform";
interface SQL {
  execute(query: string, values?: unknown[]): Promise<unknown>;
  select<T>(query: string, values?: unknown[]): Promise<T>;
}
let db: SQL | null = null;
const localSessions = (): Session[] =>
  JSON.parse(localStorage.getItem("summa.sessions") ?? "[]");
export function pendingSessions(): Session[] {
  return JSON.parse(localStorage.getItem("summa.pending-sessions") ?? "[]");
}
async function flushPendingSessions() {
  for (const session of pendingSessions()) {
    // Old phone uploads predate named server runs; keep them queued until joining.
    if (!serverHost() && runScope(session) === "local") {
      const name = sessionStorage.getItem("summa.participant-name");
      if (!name) continue;
      session.scope = "server";
      session.participantName = participantName(name);
    }
    await serverRequest("sessions", "POST", session);
    localStorage.setItem(
      "summa.pending-sessions",
      JSON.stringify(pendingSessions().filter((s) => s.id !== session.id)),
    );
  }
}

export async function initialize() {
  if ("__TAURI_INTERNALS__" in window) {
    const Database = (await import("@tauri-apps/plugin-sql")).default;
    db = await Database.load("sqlite:summa.db");
    await db.execute(
      "CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY, data TEXT NOT NULL)",
    );
    await db.execute(
      "CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, data TEXT NOT NULL)",
    );
    await db.execute(
      "CREATE TABLE IF NOT EXISTS attempts (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, data TEXT NOT NULL)",
    );
    await db.execute(
      "CREATE TABLE IF NOT EXISTS records (key TEXT PRIMARY KEY, score INTEGER NOT NULL)",
    );
  }
}
export async function loadSettings(): Promise<Settings> {
  if (serverMode()) return serverRequest<Settings>("settings");
  const rows = db
    ? await db.select<{ data: string }[]>(
        "SELECT data FROM settings WHERE id=1",
      )
    : [];
  const raw = rows[0]?.data ?? localStorage.getItem("summa.settings");
  return raw ? validateSettings(JSON.parse(raw)) : structuredClone(defaults);
}
export async function saveSettings(settings: Settings) {
  if (serverMode()) {
    await serverRequest("settings", "PUT", settings);
    return;
  }
  const data = JSON.stringify(settings);
  if (db)
    await db.execute(
      "INSERT OR REPLACE INTO settings (id,data) VALUES (1,$1)",
      [data],
    );
  else localStorage.setItem("summa.settings", data);
}
export async function loadSessions(): Promise<Session[]> {
  if (serverMode()) {
    await flushPendingSessions();
    const shared = await serverRequest<Session[]>("sessions");
    return serverHost() ? shared : [...localSessions(), ...shared];
  }
  return db
    ? (await db.select<{ data: string }[]>("SELECT data FROM sessions")).map(
        (r) => JSON.parse(r.data),
      )
    : JSON.parse(localStorage.getItem("summa.sessions") || "[]");
}
export async function saveSession(s: Session) {
  if (serverMode() && (serverHost() || runScope(s) === "server")) {
    localStorage.setItem(
      "summa.pending-sessions",
      JSON.stringify([
        ...pendingSessions().filter((session) => session.id !== s.id),
        s,
      ]),
    );
    await flushPendingSessions();
    return;
  }
  if (db) {
    await db.execute(
      "INSERT OR REPLACE INTO sessions (id,data) VALUES ($1,$2)",
      [s.id, JSON.stringify(s)],
    );
    for (const a of s.attempts)
      await db.execute(
        "INSERT OR REPLACE INTO attempts (id,session_id,data) VALUES ($1,$2,$3)",
        [a.id, s.id, JSON.stringify(a)],
      );
    const key = JSON.stringify([
      s.type,
      s.duration,
      s.settings.ranges,
      [...s.settings.operations].sort(),
      s.settings.negative,
      s.settings.autoSubmit,
      s.settings.adaptive,
    ]);
    await db.execute(
      "INSERT INTO records (key,score) VALUES ($1,$2) ON CONFLICT(key) DO UPDATE SET score=MAX(score,excluded.score)",
      [key, s.attempts.filter((a) => a.correct).length],
    );
  } else {
    const all = localSessions();
    localStorage.setItem(
      "summa.sessions",
      JSON.stringify([...all.filter((x) => x.id !== s.id), s]),
    );
  }
}
export async function deleteSession(id: string, scope: RunScope = "local") {
  if (serverMode() && (serverHost() || scope === "server")) {
    await serverRequest("sessions/" + encodeURIComponent(id), "DELETE");
    localStorage.setItem(
      "summa.pending-sessions",
      JSON.stringify(pendingSessions().filter((s) => s.id !== id)),
    );
    const recovery = localStorage.getItem("summa.active");
    if (recovery && (JSON.parse(recovery) as Session).id === id)
      localStorage.removeItem("summa.active");
    return;
  }
  if (db) {
    await db.execute("DELETE FROM attempts WHERE session_id=$1", [id]);
    await db.execute("DELETE FROM sessions WHERE id=$1", [id]);
    await db.execute("DELETE FROM records");
    for (const session of await loadSessions()) await saveSession(session);
  } else {
    const all = localSessions();
    localStorage.setItem(
      "summa.sessions",
      JSON.stringify(all.filter((session) => session.id !== id)),
    );
  }
  const recovery = localStorage.getItem("summa.active");
  if (recovery && (JSON.parse(recovery) as Session).id === id)
    localStorage.removeItem("summa.active");
}
export async function resetSessions(scope?: RunScope) {
  if (serverMode() && (serverHost() || scope !== "local")) {
    await serverRequest(
      "sessions" + (scope ? "?scope=" + scope : ""),
      "DELETE",
    );
    localStorage.setItem(
      "summa.pending-sessions",
      JSON.stringify(
        pendingSessions().filter((s) => scope && runScope(s) !== scope),
      ),
    );
  } else if (db) {
    if (scope) {
      for (const session of await loadSessions())
        if (runScope(session) === scope) await deleteSession(session.id, scope);
    } else {
      await db.execute("DELETE FROM attempts");
      await db.execute("DELETE FROM sessions");
      await db.execute("DELETE FROM records");
    }
  } else {
    localStorage.setItem(
      "summa.sessions",
      JSON.stringify(
        localSessions().filter((s) => scope && runScope(s) !== scope),
      ),
    );
  }
  const active = localStorage.getItem("summa.active");
  if (active && (!scope || runScope(JSON.parse(active)) === scope))
    localStorage.removeItem("summa.active");
}
export async function download(
  name: string,
  data: string,
  type = "application/json",
) {
  try {
    if (native()) {
      const { save } = await import("@tauri-apps/plugin-dialog");
      const path = await save({
        defaultPath: name,
        filters: [
          {
            name: type === "text/csv" ? "CSV data" : "Summa progress",
            extensions: [type === "text/csv" ? "csv" : "json"],
          },
        ],
      });
      if (!path) return;
      await (await import("@tauri-apps/plugin-fs")).writeTextFile(path, data);
      notify("Export saved to " + path);
      return;
    }
    const url = URL.createObjectURL(new Blob([data], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e) {
    notify("Export failed: " + String(e));
  }
}
export function validateImport(data: unknown): {
  settings: Settings;
  sessions: Session[];
} {
  if (!data || typeof data !== "object") throw Error("Invalid progress file.");
  const d = data as { settings: Settings; sessions: Session[] };
  const settings = validateSettings(d.settings);
  if (!Array.isArray(d.sessions)) throw Error("Invalid sessions.");
  for (const s of d.sessions) {
    if (
      typeof s.id !== "string" ||
      !s.id ||
      !Number.isFinite(Date.parse(s.startedAt)) ||
      !Number.isFinite(s.elapsed) ||
      s.elapsed < 0 ||
      !Number.isFinite(s.duration) ||
      s.duration < 0 ||
      !["game", "practice"].includes(s.type) ||
      !Array.isArray(s.attempts)
    )
      throw Error("Invalid session data.");
    if (s.scope !== undefined && s.scope !== "local" && s.scope !== "server")
      throw Error("Invalid run scope.");
    if (s.scope === "server" || s.participantName !== undefined)
      participantName(s.participantName);
    validateSettings(s.settings);
    for (const a of s.attempts)
      if (
        typeof a.id !== "string" ||
        a.sessionId !== s.id ||
        !["add", "subtract", "multiply", "divide"].includes(a.op) ||
        ![a.a, a.b, a.answer, a.responseMs, a.incorrectAttempts].every(
          Number.isFinite,
        ) ||
        a.responseMs < 0 ||
        a.incorrectAttempts < 0 ||
        typeof a.correct !== "boolean" ||
        typeof a.skipped !== "boolean" ||
        (a.submitted !== null && !Number.isFinite(a.submitted))
      )
        throw Error("Invalid attempt data.");
  }
  return { settings, sessions: d.sessions };
}

import JoinServer from "./components/JoinServer";
import { RunScope, runScope } from "./core/runs";
import ProgressBackup from "./components/ProgressBackup";
import ServerSettings from "./components/ServerSettings";
import { serverHost, serverMode } from "./core/server";
import { useEffect, useState } from "react";
import { Settings2, Trash2, X } from "lucide-react";
import { defaults, Session, Settings } from "./core/types";
import { summarize } from "./core/analytics";
import {
  deleteSession,
  resetSessions,
  initialize,
  loadSessions,
  loadSettings,
  saveSession,
  saveSettings,
} from "./core/storage";
import { confirmAction } from "./core/platform";
import SessionView from "./components/SessionView";
import Configuration from "./components/Configuration";

export default function App() {
  const [settings, setSettings] = useState<Settings>(structuredClone(defaults));
  const [tab, setTab] = useState<RunScope>(
    serverMode() && !serverHost() ? "server" : "local",
  );
  const [name, setName] = useState(
    sessionStorage.getItem("summa.participant-name") ?? "",
  );
  const [joining, setJoining] = useState(
    serverMode() &&
      !serverHost() &&
      !sessionStorage.getItem("summa.participant-name"),
  );
  const [startAfterJoin, setStartAfterJoin] = useState(false);
  const [runType, setRunType] = useState<"game" | "practice">("game");
  const [sortBy, setSortBy] = useState("recent");
  const [sessions, setSessions] = useState<Session[]>([]);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [configuring, setConfiguring] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState("");
  const visibleSessions = sessions.filter(
    (session) => runScope(session) === tab,
  );
  useEffect(() => {
    document.documentElement.dataset.theme = "dark";
    (async () => {
      try {
        await initialize();
        setSettings(await loadSettings());
        const interrupted = localStorage.getItem("summa.active");
        if (interrupted) {
          const session = JSON.parse(interrupted) as Session;
          if (session.attempts.length)
            await saveSession({ ...session, interrupted: true });
          localStorage.removeItem("summa.active");
        }
        setSessions(await loadSessions());
      } catch (error) {
        setMessage("Could not load local data: " + String(error));
      } finally {
        setReady(true);
      }
    })();
  }, []);
  useEffect(() => {
    if (!serverMode() || !ready || playing) return;
    let disposed = false;
    let refreshing = false;
    const refresh = async () => {
      if (refreshing) return;
      refreshing = true;
      try {
        const interrupted = localStorage.getItem("summa.active");
        if (interrupted) {
          const session = JSON.parse(interrupted) as Session;
          await saveSession(session);
          localStorage.removeItem("summa.active");
        }
        const all = await loadSessions();
        if (!disposed) {
          setSessions(all);
          setMessage("");
        }
      } catch (error) {
        if (!disposed)
          setMessage(
            "Laptop server unavailable. Unsaved runs stay on this device and retry automatically. " +
              String(error),
          );
      } finally {
        refreshing = false;
      }
    };
    const timer = setInterval(() => void refresh(), 5000);
    window.addEventListener("focus", refresh);
    return () => {
      disposed = true;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [ready, playing]);
  function update(next: Settings) {
    setSettings(next);
    void saveSettings(next).catch((error) =>
      setMessage("Could not save settings: " + String(error)),
    );
  }
  async function complete(session: Session) {
    setPlaying(false);
    setSessions((previous) => [...previous, session]);
    try {
      await saveSession(session);
      setSessions(await loadSessions());
    } catch (error) {
      localStorage.setItem(
        "summa.active",
        JSON.stringify({ ...session, interrupted: true }),
      );
      setMessage("Could not save session: " + String(error));
    }
  }
  async function removeRuns(id?: string) {
    if (deleting) return;
    setDeleting(true);
    try {
      if (
        !(await confirmAction(
          id ? "Delete this run?" : `Delete all ${tab} runs?`,
        ))
      )
        return;
      if (id) await deleteSession(id, tab);
      else await resetSessions(tab);
      setSessions((previous) =>
        previous.filter((session) =>
          id ? session.id !== id : runScope(session) !== tab,
        ),
      );
      setMessage("");
    } catch (error) {
      setMessage("Could not delete runs: " + String(error));
    } finally {
      setDeleting(false);
    }
  }
  function start() {
    if (tab === "server" && !name) {
      setStartAfterJoin(true);
      setJoining(true);
    } else setPlaying(true);
  }
  if (joining)
    return (
      <JoinServer
        initialName={name}
        onCancel={
          serverHost()
            ? () => {
                setJoining(false);
                setStartAfterJoin(false);
              }
            : undefined
        }
        onJoin={(nextName) => {
          setName(nextName);
          sessionStorage.setItem("summa.participant-name", nextName);
          setJoining(false);
          if (startAfterJoin) {
            setStartAfterJoin(false);
            setPlaying(true);
          }
        }}
      />
    );
  if (playing)
    return (
      <SessionView
        settings={{
          ...settings,
          autoSubmit: true,
          countdown: false,
          sound: false,
        }}
        type={runType}
        scope={tab}
        participantName={tab === "server" ? name : undefined}
        onFinish={complete}
        onActive={() => {}}
        weaknesses={{}}
        autoStart
      />
    );
  return (
    <main className="home">
      <header className="home-header">
        <h1>{configuring ? "Settings" : "Attempts"}</h1>
        <button
          className="icon-button settings-button"
          aria-label={configuring ? "Close settings" : "Settings"}
          onClick={() => setConfiguring(!configuring)}
        >
          {configuring ? <X size={20} /> : <Settings2 size={20} />}
        </button>
      </header>
      {message && (
        <p role="alert" className="error">
          {message}
        </p>
      )}
      {!ready ? (
        <p className="muted">Loading…</p>
      ) : configuring ? (
        <>
          <Configuration settings={settings} onChange={update} />
          <ServerSettings />
          <ProgressBackup
            onImported={() => {
              void Promise.all([loadSettings(), loadSessions()])
                .then(([nextSettings, nextSessions]) => {
                  setSettings(nextSettings);
                  setSessions(nextSessions);
                })
                .catch((error) => setMessage(String(error)));
            }}
          />
        </>
      ) : (
        <>
          <div className="history-tabs" role="tablist" aria-label="Run history">
            {(["local", "server"] as const).map((scope) => (
              <button
                key={scope}
                role="tab"
                aria-selected={tab === scope}
                onClick={() => setTab(scope)}
              >
                {scope === "local" ? "Local" : "Server"}
              </button>
            ))}
          </div>
          {tab === "server" && name && (
            <div className="participant">
              <span>{name}</span>
              <button
                onClick={() => {
                  setStartAfterJoin(false);
                  setJoining(true);
                }}
              >
                Change name
              </button>
            </div>
          )}
          {tab === "server" && !serverMode() && (
            <p className="muted">
              Open the installed Summa app to use server runs.
            </p>
          )}
          <label className="mode-control">
            Mode
            <select
              aria-label="Mode"
              value={runType}
              onChange={(event) =>
                setRunType(event.target.value as "game" | "practice")
              }
            >
              <option value="game">Timed</option>
              <option value="practice">Practice · untimed</option>
            </select>
          </label>
          <div className="history-actions">
            <button
              className="start-button"
              disabled={deleting || (tab === "server" && !serverMode())}
              onClick={start}
            >
              Start
            </button>
            <button
              className="clear-runs"
              disabled={deleting || visibleSessions.length === 0}
              onClick={() => void removeRuns()}
            >
              Delete all runs
            </button>
          </div>
          <label className="sort-control">
            Sort by
            <select
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
            >
              <option value="recent">Most recent</option>
              <option value="solved">Number solved</option>
            </select>
          </label>
          <table className="history">
            <thead>
              <tr>
                <th>Date</th>
                <th>Time</th>
                <th>Score</th>
                <th>Rate / min</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {[...visibleSessions]
                .sort(
                  (a, b) =>
                    (sortBy === "solved"
                      ? summarize(b).correct - summarize(a).correct
                      : 0) || b.startedAt.localeCompare(a.startedAt),
                )
                .map((session) => {
                  const stats = summarize(session);
                  return (
                    <tr key={session.id}>
                      <td>
                        {new Date(session.startedAt).toLocaleString(undefined, {
                          month: "short",
                          day: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                        {tab === "server" && (
                          <span className="run-name">
                            {session.participantName}
                          </span>
                        )}
                        <span className="run-difficulty">
                          {session.settings.difficulty === "Custom"
                            ? "Hard"
                            : session.settings.difficulty}
                        </span>
                      </td>
                      <td>
                        {(session.elapsed / 1000).toFixed(1)}s
                        {session.type === "practice" && (
                          <span className="run-mode">Practice</span>
                        )}
                      </td>
                      <td>
                        <strong>{stats.correct}</strong>
                      </td>
                      <td>
                        <strong>{stats.cpm.toFixed(1)}</strong>
                      </td>
                      <td>
                        <button
                          className="icon-button delete-run"
                          aria-label="Delete run"
                          disabled={deleting}
                          onClick={() => void removeRuns(session.id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              {!visibleSessions.length && (
                <tr>
                  <td colSpan={5} className="empty">
                    No attempts yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </>
      )}
    </main>
  );
}

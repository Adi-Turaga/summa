import { useState } from "react";
import {
  download,
  loadSessions,
  loadSettings,
  saveSession,
  saveSettings,
  validateImport,
} from "../core/storage";
import { pickProgress } from "../core/platform";
export default function ProgressBackup({
  onImported,
}: {
  onImported: () => void;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function backup(importing: boolean) {
    setBusy(true);
    setMessage("");
    try {
      if (importing) {
        const raw = await pickProgress();
        if (!raw) return;
        const data = validateImport(JSON.parse(raw));
        for (const session of data.sessions) await saveSession(session);
        await saveSettings(data.settings);
        onImported();
        setMessage("Progress imported.");
      } else {
        await download(
          "summa-progress.json",
          JSON.stringify({
            settings: await loadSettings(),
            sessions: await loadSessions(),
          }),
        );
      }
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="server-settings">
      <h2>Progress</h2>
      <div className="backup-actions">
        <button disabled={busy} onClick={() => void backup(false)}>
          Export progress
        </button>
        <button disabled={busy} onClick={() => void backup(true)}>
          Import progress
        </button>
      </div>
      {message && (
        <p role="status" className="muted">
          {message}
        </p>
      )}
    </section>
  );
}

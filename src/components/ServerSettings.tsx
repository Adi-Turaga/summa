import { useEffect, useState } from "react";
import {
  serverHost,
  serverMode,
  serverRequest,
  ServerState,
} from "../core/server";

export default function ServerSettings() {
  const [state, setState] = useState<ServerState>({ enabled: false, urls: [] });
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!serverHost()) return;
    let disposed = false;
    serverRequest<ServerState>("server")
      .then((value) => {
        if (!disposed) setState(value);
      })
      .catch((error) => {
        if (!disposed) setError(String(error.message));
      })
      .finally(() => {
        if (!disposed) setBusy(false);
      });
    return () => {
      disposed = true;
    };
  }, []);
  if (!serverMode())
    return (
      <section className="server-settings">
        <h2>Server</h2>
        <p className="muted">Open the installed Summa app to host a server.</p>
      </section>
    );
  if (!serverHost())
    return (
      <section className="server-settings">
        <h2>Server</h2>
        <p className="muted">
          Runs save to the laptop. Server controls are available on the laptop.
        </p>
      </section>
    );
  async function toggle() {
    setBusy(true);
    setError("");
    try {
      setState(
        await serverRequest<ServerState>("server", "PUT", {
          enabled: !state.enabled,
        }),
      );
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="server-settings">
      <div className="server-heading">
        <h2>Server</h2>
        <button
          role="switch"
          aria-label="Server"
          aria-checked={state.enabled}
          disabled={busy}
          className="server-switch"
          onClick={() => void toggle()}
        >
          <span />
        </button>
      </div>
      <p className="muted">
        {state.enabled
          ? "On · Open a link below on your phone using the same Wi-Fi."
          : "Off · Runs stay on this laptop. Turn on to connect your phone."}
      </p>
      {state.urls.map((url) => (
        <a
          className="connection-link"
          key={url}
          href={url}
          target="_blank"
          rel="noreferrer"
        >
          {url}
        </a>
      ))}
      {state.enabled && !state.urls.length && (
        <p className="muted">
          Connect the laptop to Wi-Fi to get a connection link.
        </p>
      )}
      {state.enabled && (
        <p className="muted">
          Keep the laptop awake. Anyone with this link can view and delete runs.
          Local-network HTTP is intended for trusted Wi-Fi.
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  );
}

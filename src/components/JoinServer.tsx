import { useState } from "react";
import { participantName } from "../core/runs";
export default function JoinServer({
  onJoin,
  initialName = "",
  onCancel,
}: {
  onJoin: (name: string) => void;
  initialName?: string;
  onCancel?: () => void;
}) {
  const [value, setValue] = useState(initialName);
  const [error, setError] = useState("");
  return (
    <main className="home join-server">
      <h1>Join server</h1>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          try {
            onJoin(participantName(value));
          } catch (error) {
            setError((error as Error).message);
          }
        }}
      >
        <label htmlFor="participant-name">Name</label>
        <input
          id="participant-name"
          autoFocus
          autoComplete="nickname"
          maxLength={40}
          required
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <div className="backup-actions">
          <button className="start-button" type="submit">
            Join
          </button>
          {onCancel && (
            <button type="button" onClick={onCancel}>
              Cancel
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </form>
    </main>
  );
}

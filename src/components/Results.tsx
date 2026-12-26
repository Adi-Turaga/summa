import { ArrowRight, Trophy, X } from "lucide-react";
import { Session, names, symbols } from "../core/types";
import {
  difficultyStats,
  equivalent,
  operationStats,
  summarize,
} from "../core/analytics";
export default function Results({
  session,
  history,
  onClose,
}: {
  session: Session;
  history: Session[];
  onClose: () => void;
}) {
  const m = summarize(session),
    previous = history
      .filter((s) => s.id !== session.id && equivalent(s, session))
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    best = Math.max(0, ...previous.map((s) => summarize(s).correct));
  return (
    <section className="results">
      <div className="section-heading">
        <span className="eyebrow">
          {session.type === "game" ? "SESSION COMPLETE" : "PRACTICE COMPLETE"}
        </span>
        <button
          className="icon-button"
          aria-label="Close results"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      <div className="results-hero">
        <Trophy size={28} />
        <h2>A little progress. A sharper you.</h2>
        <div className="result-score">
          {m.correct}
          <span>correct answers</span>
        </div>
        {previous.length > 0 && (
          <p>
            {m.correct > best
              ? "A new personal best!"
              : `Personal best for these settings: ${best}`}{" "}
            · {m.correct - summarize(previous[0]).correct >= 0 ? "+" : ""}
            {m.correct - summarize(previous[0]).correct} vs. previous equivalent
            session
          </p>
        )}
        {!previous.length && (
          <p>Your first benchmark for these settings. Build from here.</p>
        )}
      </div>
      <div className="result-grid">
        {[
          ["Accuracy", `${m.accuracy.toFixed(1)}%`],
          ["Correct / minute", m.cpm.toFixed(1)],
          ["Average response", `${(m.average / 1000).toFixed(2)}s`],
          ["Median response", `${(m.median / 1000).toFixed(2)}s`],
          ["Best streak", m.longest],
          ["Incorrect submissions", m.incorrect],
          ["Skipped", m.skipped],
          ["Active time", `${(session.elapsed / 1000).toFixed(1)}s`],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <h3>By operation</h3>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Operation</th>
              <th>Correct</th>
              <th>Accuracy</th>
              <th>Avg. response</th>
            </tr>
          </thead>
          <tbody>
            {operationStats([session])
              .filter((s) => s.total)
              .map((s) => (
                <tr key={s.op}>
                  <td>{names[s.op]}</td>
                  <td>{s.correct}</td>
                  <td>{s.accuracy.toFixed(1)}%</td>
                  <td>{(s.average / 1000).toFixed(2)}s</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <h3 style={{ marginTop: 28 }}>By operand difficulty</h3>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Operation & digits</th>
              <th>Correct</th>
              <th>Accuracy</th>
              <th>Avg. response</th>
            </tr>
          </thead>
          <tbody>
            {difficultyStats([session]).map((g) => (
              <tr key={g.name}>
                <td>
                  {g.name.replace(
                    /^(add|subtract|multiply|divide)/,
                    (op) => names[op as keyof typeof names],
                  )}
                </td>
                <td>{g.correct}</td>
                <td>{g.accuracy.toFixed(1)}%</td>
                <td>{(g.average / 1000).toFixed(2)}s</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details className="review">
        <summary>
          Review problems & operand difficulty ({session.attempts.length})
        </summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Problem</th>
                <th>Digits</th>
                <th>Result</th>
                <th>Errors</th>
                <th>Response</th>
              </tr>
            </thead>
            <tbody>
              {session.attempts.map((a) => (
                <tr key={a.id}>
                  <td>
                    {a.a} {symbols[a.op]} {a.b} = {a.answer}
                  </td>
                  <td>{a.difficulty}</td>
                  <td>
                    {a.skipped
                      ? "Skipped"
                      : a.correct
                        ? "Correct"
                        : "Unfinished"}
                  </td>
                  <td>{a.incorrectAttempts}</td>
                  <td>{(a.responseMs / 1000).toFixed(2)}s</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <button className="primary" onClick={onClose}>
        Back to training <ArrowRight size={16} />
      </button>
    </section>
  );
}

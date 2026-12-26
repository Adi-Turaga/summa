import { useMemo, useState } from "react";
import {
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
} from "recharts";
import { ArrowUpRight, BarChart3, Download } from "lucide-react";
import { Session, names, Operation } from "../core/types";
import {
  aggregate,
  csv,
  equivalent,
  operationStats,
  streaks,
  summarize,
} from "../core/analytics";
import { download } from "../core/storage";
export default function Statistics({
  sessions,
  onInspect,
}: {
  sessions: Session[];
  onInspect: (s: Session) => void;
}) {
  const [range, setRange] = useState("30"),
    [type, setType] = useState("all"),
    [duration, setDuration] = useState("all"),
    [difficulty, setDifficulty] = useState("all"),
    [operation, setOperation] = useState("all"),
    [metric, setMetric] = useState("cpm"),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const filtered = useMemo(
    () =>
      sessions
        .filter((s) => {
          const t = new Date(s.startedAt).getTime();
          return (
            (range === "all" || range === "custom"
              ? range !== "custom" ||
                ((!from || t >= new Date(from).getTime()) &&
                  (!to || t < new Date(to).getTime() + 86400000))
              : t >= Date.now() - Number(range) * 86400000) &&
            (type === "all" || s.type === type) &&
            (duration === "all" || s.duration === Number(duration)) &&
            (difficulty === "all" || s.settings.difficulty === difficulty) &&
            (operation === "all" ||
              s.settings.operations.includes(operation as Operation))
          );
        })
        .sort((a, b) => a.startedAt.localeCompare(b.startedAt)),
    [sessions, range, type, duration, difficulty, operation, from, to],
  );
  const a = aggregate(filtered),
    streak = streaks(sessions);
  const chartSessions =
    metric === "score" && filtered.length
      ? filtered.filter((s) => equivalent(s, filtered[filtered.length - 1]))
      : filtered;
  const chart = chartSessions.map((s, i) => {
    const m = summarize(s);
    const rolling = (days: number) => {
      const group = chartSessions
        .slice(0, i + 1)
        .filter(
          (p) =>
            new Date(s.startedAt).getTime() - new Date(p.startedAt).getTime() <
            days * 86400000,
        );
      return aggregate(group).cpm;
    };
    return {
      date: new Date(s.startedAt).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      }),
      cpm: +m.cpm.toFixed(1),
      score: m.correct,
      accuracy: +m.accuracy.toFixed(1),
      response: +(m.average / 1000).toFixed(2),
      rolling7: +rolling(7).toFixed(1),
      rolling30: +rolling(30).toFixed(1),
    };
  });
  const operations = operationStats(filtered).map((o) => ({
    ...o,
    name: names[o.op],
    seconds: +(o.average / 1000).toFixed(2),
  }));
  const daily = Object.entries(
    filtered.reduce<Record<string, number>>((out, s) => {
      const date = new Date(s.startedAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
      out[date] = (out[date] || 0) + summarize(s).correct;
      return out;
    }, {}),
  ).map(([date, correct]) => ({ date, correct }));
  const combos = Object.entries(
    filtered
      .flatMap((s) => s.attempts)
      .reduce<Record<string, { correct: number; ms: number; errors: number }>>(
        (out, p) => {
          const key = `${names[p.op]} · ${p.difficulty}`;
          const v = out[key] || { correct: 0, ms: 0, errors: 0 };
          v.correct += +p.correct;
          v.ms += p.correct ? p.responseMs : 0;
          v.errors += p.incorrectAttempts;
          out[key] = v;
          return out;
        },
        {},
      ),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">SEE THE BIGGER PICTURE</span>
          <h1>Your progress, in perspective.</h1>
          <p>Small sessions add up. Here’s how far you’ve come.</p>
        </div>
        <button
          className="secondary"
          onClick={() =>
            download("summa-sessions.csv", csv(filtered), "text/csv")
          }
        >
          <Download size={15} />
          Export CSV
        </button>
      </div>
      <div className="filter-bar">
        <select
          aria-label="Date range"
          value={range}
          onChange={(e) => setRange(e.target.value)}
        >
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
          <option value="90">Last 90 days</option>
          <option value="all">All time</option>
          <option value="custom">Custom range</option>
        </select>
        <select
          aria-label="Session type"
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          <option value="all">All session types</option>
          <option value="game">Timed game</option>
          <option value="practice">Practice</option>
        </select>
        <select
          aria-label="Duration filter"
          value={duration}
          onChange={(e) => setDuration(e.target.value)}
        >
          <option value="all">All durations</option>
          {[...new Set(sessions.map((s) => s.duration))]
            .sort((a, b) => a - b)
            .map((n) => (
              <option key={n} value={n}>
                {n ? `${n} seconds` : "Untimed"}
              </option>
            ))}
        </select>
        <select
          aria-label="Difficulty filter"
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value)}
        >
          <option value="all">All difficulties</option>
          {["Easy", "Medium", "Hard", "Custom"].map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <select
          aria-label="Operation filter"
          value={operation}
          onChange={(e) => setOperation(e.target.value)}
        >
          <option value="all">All operations</option>
          {Object.entries(names).map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
        {range === "custom" && (
          <>
            <input
              aria-label="Start date"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
            <input
              aria-label="End date"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </>
        )}
      </div>
      <div className="stat-strip analytics-stats">
        {[
          ["Problems solved", a.correct],
          ["Active time", `${Math.round(a.elapsed / 60000)} min`],
          ["Sessions", a.sessions],
          ["Accuracy", `${a.accuracy.toFixed(1)}%`],
          ["Avg. response", `${(a.average / 1000).toFixed(2)}s`],
          ["Daily streak", `${streak.current} days`],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <p className="analytics-note">
        Longest daily streak: {streak.longest} days · Average pace:{" "}
        {a.cpm.toFixed(1)} correct/min. Raw scores are comparable only with
        equivalent duration and operand settings; pace still depends on
        difficulty.
      </p>
      <section className="chart-panel">
        <div className="section-heading">
          <h3>Building momentum</h3>
          <select
            aria-label="Chart metric"
            value={metric}
            onChange={(e) => setMetric(e.target.value)}
          >
            <option value="cpm">Correct per minute</option>
            <option value="score">Score</option>
            <option value="accuracy">Accuracy (%)</option>
            <option value="response">Response time (s)</option>
          </select>
        </div>
        {metric === "score" && filtered.length > 0 && (
          <p className="analytics-note">
            Showing only sessions equivalent to the latest session:{" "}
            {filtered[filtered.length - 1].settings.difficulty},{" "}
            {filtered[filtered.length - 1].duration || "untimed"}
            {filtered[filtered.length - 1].duration ? "s" : ""}, matching
            operand ranges and operations.
          </p>
        )}
        {chart.length ? (
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={chart}>
              <CartesianGrid
                strokeDasharray="3 5"
                vertical={false}
                stroke="var(--border)"
              />
              <XAxis
                dataKey="date"
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--muted)", fontSize: 11 }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--muted)", fontSize: 11 }}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--panel)",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                }}
              />
              <Area
                type="monotone"
                dataKey={metric}
                stroke="var(--accent)"
                fill="var(--accent-soft)"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="empty-chart">
            <BarChart3 size={28} />
            <h3>Your progress starts with one session.</h3>
            <p>Complete a game or practice session to see your trends here.</p>
          </div>
        )}
      </section>
      <div className="chart-grid">
        <section className="chart-panel">
          <h3>Performance by operation</h3>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={operations}>
              <XAxis
                dataKey="name"
                tick={{ fill: "var(--muted)", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: "var(--muted)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--panel)",
                  borderColor: "var(--border)",
                }}
              />
              <Bar
                dataKey="correct"
                name="Correct answers"
                fill="var(--accent)"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </section>
        <section className="chart-panel">
          <h3>Daily practice volume</h3>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={daily}>
              <XAxis
                dataKey="date"
                tick={{ fill: "var(--muted)", fontSize: 10 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: "var(--muted)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--panel)",
                  borderColor: "var(--border)",
                }}
              />
              <Bar
                dataKey="correct"
                fill="var(--accent)"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </section>
      </div>
      <section className="chart-panel">
        <h3>
          Rolling pace averages <span className="muted">7 days / 30 days</span>
        </h3>
        <ResponsiveContainer width="100%" height={180}>
          <LineChart data={chart}>
            <XAxis
              dataKey="date"
              tick={{ fill: "var(--muted)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: "var(--muted)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                background: "var(--panel)",
                borderColor: "var(--border)",
              }}
            />
            <Line
              dataKey="rolling7"
              name="7-day CPM"
              stroke="var(--accent)"
              dot={false}
            />
            <Line
              dataKey="rolling30"
              name="30-day CPM"
              stroke="#aaa"
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </section>
      {combos.length > 0 && (
        <section className="chart-panel">
          <h3>Operand difficulty breakdown</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart
              data={combos.map(([name, c]) => ({
                name,
                seconds: +(c.ms / (c.correct || 1) / 1000).toFixed(2),
              }))}
              layout="vertical"
              margin={{ left: 20 }}
            >
              <XAxis
                type="number"
                tick={{ fill: "var(--muted)", fontSize: 10 }}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={160}
                tick={{ fill: "var(--muted)", fontSize: 9 }}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--panel)",
                  borderColor: "var(--border)",
                }}
              />
              <Bar
                dataKey="seconds"
                name="Average response (s)"
                fill="var(--accent)"
                radius={[0, 4, 4, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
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
                {combos.map(([key, c]) => (
                  <tr key={key}>
                    <td>{key}</td>
                    <td>{c.correct}</td>
                    <td>
                      {(
                        (100 * c.correct) /
                        (c.correct + c.errors || 1)
                      ).toFixed(1)}
                      %
                    </td>
                    <td>{(c.ms / (c.correct || 1) / 1000).toFixed(2)}s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <section className="history">
        <div className="section-heading">
          <h3>Session history</h3>
          <span>{filtered.length} sessions</span>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Mode</th>
                <th>Difficulty</th>
                <th>Duration</th>
                <th>Correct</th>
                <th>CPM</th>
                <th>Accuracy</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {[...filtered].reverse().map((s) => {
                const m = summarize(s);
                return (
                  <tr key={s.id}>
                    <td>
                      {new Date(s.startedAt).toLocaleString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td>
                      {s.type === "game" ? "Timed" : "Practice"}
                      {s.interrupted ? " · interrupted" : ""}
                    </td>
                    <td>{s.settings.difficulty}</td>
                    <td>{Math.round(s.elapsed / 1000)}s</td>
                    <td>{m.correct}</td>
                    <td>{m.cpm.toFixed(1)}</td>
                    <td>{m.accuracy.toFixed(1)}%</td>
                    <td>
                      <button
                        aria-label="Inspect session"
                        className="icon-button"
                        onClick={() => onInspect(s)}
                      >
                        <ArrowUpRight size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!filtered.length && (
            <p className="empty-table">
              No sessions in this range. A fresh start looks good on you.
            </p>
          )}
        </div>
      </section>
    </>
  );
}

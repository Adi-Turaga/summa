import { Session, Operation } from "./types";
export function summarize(s: Session) {
  const correct = s.attempts.filter((a) => a.correct),
    incorrect = s.attempts.reduce((n, a) => n + a.incorrectAttempts, 0);
  const times = correct.map((a) => a.responseMs).sort((a, b) => a - b);
  let streak = 0,
    longest = 0;
  for (const a of s.attempts) {
    streak = a.correct && !a.incorrectAttempts ? streak + 1 : 0;
    longest = Math.max(streak, longest);
  }
  return {
    correct: correct.length,
    incorrect,
    skipped: s.attempts.filter((a) => a.skipped).length,
    accuracy:
      correct.length + incorrect
        ? (correct.length / (correct.length + incorrect)) * 100
        : 0,
    cpm: s.elapsed ? correct.length / (s.elapsed / 60000) : 0,
    average: times.length ? times.reduce((a, b) => a + b, 0) / times.length : 0,
    median: times.length
      ? (times[Math.floor((times.length - 1) / 2)] +
          times[Math.floor(times.length / 2)]) /
        2
      : 0,
    longest,
  };
}
export const equivalent = (a: Session, b: Session) =>
  a.type === b.type &&
  a.duration === b.duration &&
  JSON.stringify([
    a.settings.operations.slice().sort(),
    a.settings.ranges,
    a.settings.negative,
    a.settings.autoSubmit,
    a.settings.adaptive,
  ]) ===
    JSON.stringify([
      b.settings.operations.slice().sort(),
      b.settings.ranges,
      b.settings.negative,
      b.settings.autoSubmit,
      b.settings.adaptive,
    ]);
export function aggregate(sessions: Session[]) {
  const stats = sessions.map(summarize);
  const correct = stats.reduce((n, s) => n + s.correct, 0),
    incorrect = stats.reduce((n, s) => n + s.incorrect, 0),
    elapsed = sessions.reduce((n, s) => n + s.elapsed, 0);
  const times = sessions.flatMap((s) =>
    s.attempts.filter((a) => a.correct).map((a) => a.responseMs),
  );
  return {
    correct,
    elapsed,
    sessions: sessions.length,
    accuracy: correct + incorrect ? (100 * correct) / (correct + incorrect) : 0,
    average: times.length ? times.reduce((a, b) => a + b, 0) / times.length : 0,
    cpm: elapsed ? correct / (elapsed / 60000) : 0,
    best: Math.max(0, ...stats.map((s) => s.correct)),
  };
}
export function streaks(sessions: Session[]) {
  const day = (value: string | Date) => {
    const d = new Date(value);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
  };
  const days = new Set(
    sessions.filter((s) => s.attempts.length > 0).map((s) => day(s.startedAt)),
  );
  let longest = 0,
    current = 0,
    run = 0,
    prev = -Infinity;
  for (const d of [...days].sort((a, b) => a - b)) {
    run = d - prev === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  let today = day(new Date());
  if (!days.has(today)) today--;
  while (days.has(today)) {
    current++;
    today--;
  }
  return { current, longest };
}
export function operationStats(sessions: Session[]) {
  return (["add", "subtract", "multiply", "divide"] as Operation[]).map(
    (op) => {
      const attempts = sessions
          .flatMap((s) => s.attempts)
          .filter((a) => a.op === op),
        correct = attempts.filter((a) => a.correct);
      return {
        op,
        total: attempts.length,
        correct: correct.length,
        average: correct.length
          ? correct.reduce((n, a) => n + a.responseMs, 0) / correct.length
          : 0,
        accuracy: correct.length
          ? (correct.length /
              (correct.length +
                attempts.reduce((n, a) => n + a.incorrectAttempts, 0))) *
            100
          : 0,
      };
    },
  );
}
export function csv(sessions: Session[]) {
  return (
    "session,type,date,seconds,correct,incorrect,skipped,accuracy,cpm,average_ms\n" +
    sessions
      .map((s) => {
        const m = summarize(s);
        return [
          s.id,
          s.type,
          s.startedAt,
          s.elapsed / 1000,
          m.correct,
          m.incorrect,
          m.skipped,
          m.accuracy,
          m.cpm,
          m.average,
        ].join(",");
      })
      .join("\n")
  );
}

export function weakAreas(sessions: Session[]): Record<string, number> {
  const groups: Record<
    string,
    { ms: number; correct: number; errors: number }
  > = {};
  for (const a of sessions.flatMap((s) => s.attempts))
    for (const key of [a.op, `${a.op}:${a.difficulty}`]) {
      const g = groups[key] || { ms: 0, correct: 0, errors: 0 };
      g.correct += +a.correct;
      g.ms += a.correct ? a.responseMs : 0;
      g.errors += a.incorrectAttempts + +a.skipped;
      groups[key] = g;
    }
  return Object.fromEntries(
    Object.entries(groups).map(([key, g]) => [
      key,
      (g.correct ? g.ms / g.correct : 5000) +
        (5000 * g.errors) / (g.correct + g.errors || 1),
    ]),
  );
}

export function difficultyStats(sessions: Session[]) {
  const groups: Record<
    string,
    { correct: number; incorrect: number; skipped: number; ms: number }
  > = {};
  for (const p of sessions.flatMap((s) => s.attempts)) {
    const name = `${p.op} · ${p.difficulty}`;
    const g = groups[name] || { correct: 0, incorrect: 0, skipped: 0, ms: 0 };
    g.correct += +p.correct;
    g.incorrect += p.incorrectAttempts;
    g.skipped += +p.skipped;
    g.ms += p.correct ? p.responseMs : 0;
    groups[name] = g;
  }
  return Object.entries(groups).map(([name, g]) => ({
    name,
    ...g,
    accuracy:
      g.correct + g.incorrect
        ? (100 * g.correct) / (g.correct + g.incorrect)
        : 0,
    average: g.correct ? g.ms / g.correct : 0,
  }));
}

import { newId } from "../core/id";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { Attempt, Problem, Session, Settings, symbols } from "../core/types";
import { ProblemQueue, validateAnswer } from "../core/arithmetic";
import { SessionClock } from "../core/timer";
import { summarize } from "../core/analytics";
import { confirmAction, native } from "../core/platform";
export default function SessionView({
  settings,
  type,
  onFinish,
  onActive,
  weaknesses,
  autoStart = false,
  scope = "local",
  participantName,
}: {
  autoStart?: boolean;
  scope?: "local" | "server";
  participantName?: string;
  settings: Settings;
  type: "game" | "practice";
  onFinish: (s: Session) => void;
  onActive: (v: boolean) => void;
  weaknesses: Record<string, number>;
}) {
  const [status, setStatus] = useState<
      "ready" | "countdown" | "running" | "paused"
    >("ready"),
    [count, setCount] = useState(3),
    [problem, setProblem] = useState<Problem | null>(null),
    [value, setValue] = useState(""),
    [feedback, setFeedback] = useState(""),
    [elapsed, setElapsed] = useState(0),
    [attempts, setAttempts] = useState<Attempt[]>([]),
    [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null),
    clock = useRef(new SessionClock()),
    queue = useRef<ProblemQueue | null>(null),
    session = useRef<Session | null>(null),
    problemStart = useRef(0),
    wrong = useRef(0),
    lastWrong = useRef<number | null>(null),
    attemptRef = useRef<Attempt[]>([]),
    finishing = useRef(false);
  const metrics = session.current
    ? summarize({ ...session.current, attempts, elapsed })
    : null;
  const active =
    status === "running" || status === "paused" || status === "countdown";
  useEffect(() => {
    onActive(active);
    return () => onActive(false);
  }, [active]);
  function begin() {
    try {
      queue.current = new ProblemQueue(
        { ...settings, adaptive: false },
        weaknesses,
      );
      clock.current = new SessionClock();
      attemptRef.current = [];
      setAttempts([]);
      setElapsed(0);
      wrong.current = 0;
      lastWrong.current = null;
      finishing.current = false;
      session.current = {
        id: newId(),
        scope,
        ...(scope === "server" ? { participantName } : {}),
        type,
        startedAt: new Date().toISOString(),
        duration: type === "game" ? settings.duration : 0,
        elapsed: 0,
        settings: structuredClone(settings),
        attempts: [],
      };
      setProblem(queue.current.next());
      setValue("");
      setFeedback("");
      setError("");
      if (type === "game" && settings.countdown) {
        setCount(3);
        setStatus("countdown");
      } else {
        clock.current.resume();
        problemStart.current = 0;
        setStatus("running");
      }
    } catch (e) {
      setError(String((e as Error).message));
    }
  }
  const started = useRef(false);
  useEffect(() => {
    if (autoStart && !started.current) {
      started.current = true;
      begin();
    }
  }, [autoStart]);
  function finish() {
    if (!session.current || finishing.current) return;
    finishing.current = true;
    clock.current.pause();
    let finalAttempts = attemptRef.current;
    if (wrong.current && problem) {
      finalAttempts = [
        ...finalAttempts,
        {
          ...problem,
          sessionId: session.current.id,
          submitted: lastWrong.current,
          correct: false,
          responseMs: clock.current.elapsed() - problemStart.current,
          incorrectAttempts: wrong.current,
          skipped: false,
          timestamp: new Date().toISOString(),
        },
      ];
    }
    const result = {
      ...session.current,
      elapsed: Math.min(
        clock.current.elapsed(),
        type === "game" ? settings.duration * 1000 : Infinity,
      ),
      attempts: finalAttempts,
    };
    try {
      localStorage.removeItem("summa.active");
    } catch {
      /* The repository reports any final save failure. */
    }
    setStatus("ready");
    onFinish(result);
  }
  useEffect(() => {
    if (status !== "countdown") return;
    const t = setTimeout(() => {
      if (count > 1) setCount(count - 1);
      else {
        clock.current.resume();
        problemStart.current = 0;
        setStatus("running");
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [status, count]);
  const finishRef = useRef(finish);
  finishRef.current = finish;
  useEffect(() => {
    if (status !== "running") return;
    input.current?.focus();
    const t = setInterval(() => {
      const e = clock.current.elapsed();
      setElapsed(e);
      if (type === "game" && e >= settings.duration * 1000) finishRef.current();
    }, 40);
    return () => clearInterval(t);
  }, [status]);
  useEffect(() => {
    if (!active || !session.current) return;
    const data = {
      ...session.current,
      attempts,
      elapsed: clock.current.elapsed(),
      interrupted: true,
    };
    try {
      localStorage.setItem("summa.active", JSON.stringify(data));
    } catch {
      setError(
        "Recovery storage is unavailable. Finish this session to save it.",
      );
    }
  }, [attempts, status]);
  useEffect(() => {
    if (!active) return;
    const prevent = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    const hide = () => {
      if (document.hidden && status === "running") {
        clock.current.pause();
        setStatus("paused");
      }
    };
    window.addEventListener("beforeunload", prevent);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("beforeunload", prevent);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [active, status]);
  useEffect(() => {
    if (!active) return;
    const checkpoint = () => {
      if (session.current && !finishing.current) {
        try {
          localStorage.setItem(
            "summa.active",
            JSON.stringify({
              ...session.current,
              attempts: attemptRef.current,
              elapsed: clock.current.elapsed(),
              interrupted: true,
            }),
          );
        } catch {
          setError(
            "Recovery storage is unavailable. Finish this session to save it.",
          );
        }
      }
    };
    const interval = setInterval(checkpoint, 1000);
    window.addEventListener("pagehide", checkpoint);
    let unlisten: (() => void) | undefined;
    let disposed = false;
    if (native())
      void import("@tauri-apps/api/window")
        .then(async ({ getCurrentWindow }) => {
          const off = await getCurrentWindow().onCloseRequested((e) => {
            e.preventDefault();
            setFeedback("Finish this session before closing the application.");
          });
          if (disposed) off();
          else unlisten = off;
        })
        .catch(() => {});
    return () => {
      clearInterval(interval);
      window.removeEventListener("pagehide", checkpoint);
      disposed = true;
      unlisten?.();
    };
  }, [active]);
  function pause() {
    if (status === "running") {
      clock.current.pause();
      setStatus("paused");
    } else if (status === "paused") {
      clock.current.resume();
      setStatus("running");
    }
  }
  function next(skipped = false) {
    if (
      !problem ||
      !session.current ||
      status !== "running" ||
      finishing.current
    )
      return;
    if (type === "game" && clock.current.remaining(settings.duration) <= 0) {
      finish();
      return;
    }
    const a: Attempt = {
      ...problem,
      sessionId: session.current.id,
      submitted: skipped ? lastWrong.current : problem.answer,
      correct: !skipped,
      responseMs: clock.current.elapsed() - problemStart.current,
      incorrectAttempts: wrong.current,
      skipped,
      timestamp: new Date().toISOString(),
    };
    attemptRef.current = [...attemptRef.current, a];
    setAttempts(attemptRef.current);
    if (settings.sound && !skipped) {
      try {
        const audio = new AudioContext();
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        gain.gain.value = 0.035;
        oscillator.frequency.value = 660;
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.start();
        oscillator.stop(audio.currentTime + 0.05);
        oscillator.onended = () => void audio.close();
      } catch {
        /* audio unsupported */
      }
    }
    setProblem(queue.current!.next());
    problemStart.current = clock.current.elapsed();
    wrong.current = 0;
    lastWrong.current = null;
    setValue("");
    setFeedback("");
    input.current?.focus();
  }
  function submit(v = value) {
    if (!problem || status !== "running") return;
    if (validateAnswer(v, problem.answer)) next();
    else if (/^-?\d+$/.test(v)) {
      wrong.current++;
      lastWrong.current = Number(v);
      setFeedback("");
    }
  }
  useEffect(() => {
    const key = async (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "r" && active) {
        e.preventDefault();
        if (
          await confirmAction(
            "Restart this session? Current progress will be discarded.",
          )
        )
          begin();
      } else if (e.key === "Escape" && active) {
        e.preventDefault();
        pause();
      } else if (
        e.code === "Space" &&
        status === "ready" &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLButtonElement) &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        e.preventDefault();
        begin();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [status, problem, settings]);
  return (
    <section className="training-stage" aria-label="Arithmetic training">
      {active && (
        <button
          className="session-close icon-button"
          aria-label="Finish session"
          title="Finish and save session"
          onClick={finish}
        >
          {type === "practice" && <span>Finish</span>}
          <X size={22} />
        </button>
      )}
      {status === "ready" ? (
        <button className="start-button" onClick={begin}>
          {type === "game" ? "Start session" : "Start practicing"}
        </button>
      ) : status === "countdown" ? (
        <div className="countdown" aria-live="polite">
          {count}
        </div>
      ) : (
        <div className="question">
          <div className="live-metrics">
            <p>
              {type === "game" ? "Time" : "Elapsed"}:{" "}
              {type === "game"
                ? Math.ceil(Math.max(0, settings.duration - elapsed / 1000))
                : Math.floor(elapsed / 1000)}
            </p>
            <p>Score: {metrics?.correct || 0}</p>
          </div>
          {status === "paused" ? (
            <button onClick={pause}>Resume</button>
          ) : (
            <>
              <div className="live-expression">
                {problem?.a} <span>{problem && symbols[problem.op]}</span>{" "}
                {problem?.b}
              </div>
              <input
                ref={input}
                aria-label="Your answer"
                className="answer-input"
                inputMode="numeric"
                autoComplete="off"
                maxLength={8}
                value={value}
                placeholder="Answer"
                onChange={(e) => {
                  const v = e.target.value;
                  if (!/^-?\d*$/.test(v)) return;
                  setValue(v);
                  setFeedback("");
                  if (problem && validateAnswer(v, problem.answer)) next();
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    submit();
                  }
                }}
              />
              {settings.negative && (
                <button
                  className="sign-toggle"
                  aria-label="Toggle answer sign"
                  onClick={() => {
                    const v = value.startsWith("-")
                      ? value.slice(1)
                      : "-" + value;
                    setValue(v);
                    if (problem && validateAnswer(v, problem.answer)) next();
                    input.current?.focus();
                  }}
                >
                  ±
                </button>
              )}
            </>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {feedback && <p role="status">{feedback}</p>}
    </section>
  );
}

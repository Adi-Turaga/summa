import { useEffect, useState } from "react";
import { Check, ChevronDown, Timer, SlidersHorizontal } from "lucide-react";
import { Settings, Operation, names, symbols, presets } from "../core/types";
export default function Configuration({
  settings,
  onChange,
  practice = false,
}: {
  settings: Settings;
  onChange: (s: Settings) => void;
  practice?: boolean;
}) {
  const [customDuration, setCustomDuration] = useState(
    [30, 60, 90, 120, 300].includes(settings.duration)
      ? ""
      : String(settings.duration),
  );
  useEffect(() => {
    setCustomDuration(
      [30, 60, 90, 120, 300].includes(settings.duration)
        ? ""
        : String(settings.duration),
    );
  }, [settings.duration]);
  function update(p: Partial<Settings>) {
    onChange({ ...settings, ...p });
  }
  return (
    <section className="configuration">
      <div className="config-grid">
        {!practice && (
          <div className="config-block">
            <label>
              <Timer size={16} />
              Timed session duration
            </label>
            <div className="segmented">
              {[30, 60, 90, 120, 300].map((n) => (
                <button
                  key={n}
                  className={settings.duration === n ? "selected" : ""}
                  onClick={() => update({ duration: n })}
                >
                  {n < 60 ? `${n}s` : `${n / 60}m`}
                </button>
              ))}
              <label className="custom-duration">
                <input
                  aria-label="Custom duration in seconds"
                  type="number"
                  min="5"
                  max="3600"
                  placeholder="Custom"
                  value={customDuration}
                  step="1"
                  onChange={(e) => {
                    setCustomDuration(e.target.value);
                    const n = Number(e.target.value);
                    if (Number.isInteger(n) && n >= 5 && n <= 3600)
                      update({ duration: n });
                  }}
                  onBlur={() => {
                    const n = Number(customDuration);
                    if (!Number.isInteger(n) || n < 5 || n > 3600)
                      setCustomDuration(
                        [30, 60, 90, 120, 300].includes(settings.duration)
                          ? ""
                          : String(settings.duration),
                      );
                  }}
                />
              </label>
            </div>
          </div>
        )}
        <div className="config-block">
          <label>
            <SlidersHorizontal size={16} />
            Difficulty
          </label>
          <div className="segmented">
            {(["Easy", "Medium", "Hard", "Custom"] as const).map((d) => (
              <button
                key={d}
                className={settings.difficulty === d ? "selected" : ""}
                onClick={() =>
                  update({
                    difficulty: d,
                    ...(d !== "Custom"
                      ? { ranges: structuredClone(presets[d]) }
                      : {}),
                  })
                }
              >
                {d}
              </button>
            ))}
          </div>
        </div>
        <div className="config-block operations-block">
          <label>
            Operations <span>Select at least one</span>
          </label>
          <div className="operations">
            {(Object.keys(names) as Operation[]).map((op) => (
              <button
                aria-pressed={settings.operations.includes(op)}
                key={op}
                className={settings.operations.includes(op) ? "enabled" : ""}
                onClick={() => {
                  const ops = settings.operations.includes(op)
                    ? settings.operations.filter((o) => o !== op)
                    : [...settings.operations, op];
                  if (ops.length) update({ operations: ops });
                }}
              >
                <span className="op-symbol">{symbols[op]}</span>
                <span>{names[op]}</span>
                <span className="checkbox">
                  {settings.operations.includes(op) && <Check size={12} />}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <details
        className="advanced"
        open={settings.difficulty === "Custom" ? true : undefined}
      >
        <summary>
          Advanced options <ChevronDown size={14} />
        </summary>
        <div className="advanced-content">
          {settings.operations.map((op) => (
            <div className="range-row" key={op}>
              <span>{names[op]}</span>
              {(["a", "b"] as const).map((operand) => (
                <label key={operand}>
                  {operand === "a" ? "First" : "Second"} operand{" "}
                  <select
                    aria-label={`${names[op]} ${operand} minimum digits`}
                    value={settings.ranges[op][operand][0]}
                    onChange={(e) => {
                      const range = [
                        Number(e.target.value),
                        Math.max(
                          Number(e.target.value),
                          settings.ranges[op][operand][1],
                        ),
                      ] as [number, number];
                      update({
                        difficulty: "Custom",
                        ranges: {
                          ...settings.ranges,
                          [op]: { ...settings.ranges[op], [operand]: range },
                        },
                      });
                    }}
                  >
                    {[
                      1,
                      2,
                      ...(op === "multiply" ||
                      (op === "divide" && operand === "b")
                        ? []
                        : [3]),
                    ].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>{" "}
                  to{" "}
                  <select
                    aria-label={`${names[op]} ${operand} maximum digits`}
                    value={settings.ranges[op][operand][1]}
                    onChange={(e) => {
                      const range = [
                        Math.min(
                          settings.ranges[op][operand][0],
                          Number(e.target.value),
                        ),
                        Number(e.target.value),
                      ] as [number, number];
                      update({
                        difficulty: "Custom",
                        ranges: {
                          ...settings.ranges,
                          [op]: { ...settings.ranges[op], [operand]: range },
                        },
                      });
                    }}
                  >
                    {[
                      1,
                      2,
                      ...(op === "multiply" ||
                      (op === "divide" && operand === "b")
                        ? []
                        : [3]),
                    ].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>{" "}
                  digits
                </label>
              ))}
            </div>
          ))}
          <label className="check-setting">
            <input
              type="checkbox"
              checked={settings.negative}
              onChange={(e) => update({ negative: e.target.checked })}
            />
            Allow negative subtraction answers
          </label>
          {practice && (
            <>
              <label className="check-setting">
                <input
                  type="checkbox"
                  checked={settings.adaptive}
                  onChange={(e) => update({ adaptive: e.target.checked })}
                />
                Adaptive practice — emphasize your weaker operations
              </label>
              <label className="check-setting">
                <input
                  type="checkbox"
                  checked={settings.hideMetrics}
                  onChange={(e) => update({ hideMetrics: e.target.checked })}
                />
                Hide performance metrics
              </label>
            </>
          )}
        </div>
      </details>
    </section>
  );
}

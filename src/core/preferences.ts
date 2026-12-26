import { defaults, names, Operation, Settings } from "./types";
export function validateSettings(value: unknown): Settings {
  if (!value || typeof value !== "object") throw Error("Missing settings.");
  const s = { ...defaults, ...value } as Settings;
  if (
    !["light", "dark", "system"].includes(s.theme) ||
    !["Easy", "Medium", "Hard", "Custom"].includes(s.difficulty)
  )
    throw Error("Invalid theme or difficulty.");
  if (!Number.isInteger(s.duration) || s.duration < 5 || s.duration > 3600)
    throw Error("Duration must be 5–3600 seconds.");
  if (
    !Array.isArray(s.operations) ||
    !s.operations.length ||
    s.operations.some((op) => !(op in names)) ||
    new Set(s.operations).size !== s.operations.length
  )
    throw Error("Invalid enabled operations.");
  for (const op of Object.keys(names) as Operation[])
    for (const operand of ["a", "b"] as const) {
      const r = s.ranges?.[op]?.[operand];
      const max =
        op === "multiply" || (op === "divide" && operand === "b") ? 2 : 3;
      if (
        !Array.isArray(r) ||
        r.length !== 2 ||
        !r.every(Number.isInteger) ||
        r[0] < 1 ||
        r[1] > max ||
        r[0] > r[1]
      )
        throw Error("Invalid operand digit range.");
    }
  for (const key of [
    "autoSubmit",
    "negative",
    "sound",
    "countdown",
    "adaptive",
    "hideMetrics",
    "showTiming",
  ] as const)
    if (typeof s[key] !== "boolean") throw Error("Invalid preference.");
  if (!["ArrowRight", "F2", "/"].includes(s.skipKey))
    throw Error("Invalid skip shortcut.");
  return s;
}

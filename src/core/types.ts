export type Operation = "add" | "subtract" | "multiply" | "divide";
export type Range = [number, number];
export type Ranges = Record<Operation, { a: Range; b: Range }>;
export interface Settings {
  theme: "light" | "dark" | "system";
  duration: number;
  difficulty: "Easy" | "Medium" | "Hard" | "Custom";
  operations: Operation[];
  ranges: Ranges;
  autoSubmit: boolean;
  negative: boolean;
  sound: boolean;
  countdown: boolean;
  skipKey: string;
  adaptive: boolean;
  hideMetrics: boolean;
  showTiming: boolean;
}
export interface Problem {
  id: string;
  op: Operation;
  a: number;
  b: number;
  answer: number;
  difficulty: string;
}
export interface Attempt extends Problem {
  sessionId: string;
  submitted: number | null;
  correct: boolean;
  responseMs: number;
  incorrectAttempts: number;
  skipped: boolean;
  timestamp: string;
}
export interface Session {
  scope?: "local" | "server";
  participantName?: string;
  id: string;
  type: "game" | "practice";
  startedAt: string;
  duration: number;
  elapsed: number;
  settings: Settings;
  attempts: Attempt[];
  interrupted?: boolean;
}
export const symbols: Record<Operation, string> = {
  add: "+",
  subtract: "−",
  multiply: "×",
  divide: "÷",
};
export const names: Record<Operation, string> = {
  add: "Addition",
  subtract: "Subtraction",
  multiply: "Multiplication",
  divide: "Division",
};
export const presets: Record<"Easy" | "Medium" | "Hard", Ranges> = {
  Easy: {
    add: { a: [1, 1], b: [1, 1] },
    subtract: { a: [1, 1], b: [1, 1] },
    multiply: { a: [1, 1], b: [1, 1] },
    divide: { a: [1, 2], b: [1, 1] },
  },
  Medium: {
    add: { a: [2, 2], b: [1, 2] },
    subtract: { a: [2, 2], b: [1, 2] },
    multiply: { a: [1, 2], b: [1, 1] },
    divide: { a: [2, 2], b: [1, 1] },
  },
  Hard: {
    add: { a: [2, 3], b: [2, 3] },
    subtract: { a: [2, 3], b: [2, 3] },
    multiply: { a: [2, 2], b: [1, 2] },
    divide: { a: [2, 3], b: [2, 2] },
  },
};
export const defaults: Settings = {
  theme: "system",
  duration: 60,
  difficulty: "Medium",
  operations: ["add", "subtract", "multiply", "divide"],
  ranges: presets.Medium,
  autoSubmit: true,
  negative: false,
  sound: false,
  countdown: false,
  skipKey: "ArrowRight",
  adaptive: false,
  hideMetrics: false,
  showTiming: true,
};

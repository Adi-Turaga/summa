import { newId } from "./id";
import { Operation, Problem, Range, Settings } from "./types";
export const digits = (n: number) => String(Math.abs(n)).length;
const bounds = ([lo, hi]: Range): [number, number] => [
  10 ** (lo - 1),
  10 ** hi - 1,
];
const random = (lo: number, hi: number) =>
  lo + Math.floor(Math.random() * (hi - lo + 1));
export function validateAnswer(value: string, answer: number) {
  return /^-?\d+$/.test(value.trim()) && Number(value) === answer;
}
export function generate(settings: Settings, op: Operation): Problem {
  const range = settings.ranges[op];
  const [al, ah] = bounds(range.a),
    [bl, bh] = bounds(range.b);
  let a: number, b: number;
  if (op === "divide") {
    const candidates: { b: number; lo: number; hi: number }[] = [];
    for (let divisor = bl; divisor <= bh; divisor++) {
      const lo = Math.max(1, Math.ceil(al / divisor)),
        hi = Math.min(
          settings.difficulty === "Easy" ? 9 : Infinity,
          Math.floor(ah / divisor),
        );
      if (lo <= hi) candidates.push({ b: divisor, lo, hi });
    }
    if (!candidates.length)
      throw Error("These division ranges cannot produce an integer answer.");
    const c = candidates[random(0, candidates.length - 1)];
    b = c.b;
    a = b * random(c.lo, c.hi);
  } else if (op === "subtract" && !settings.negative) {
    if (ah < bl)
      throw Error(
        "The first subtraction range must allow a nonnegative answer.",
      );
    a = random(Math.max(al, bl), ah);
    b = random(bl, Math.min(bh, a));
  } else {
    a = random(al, ah);
    b = random(bl, bh);
  }
  const answer =
    op === "add"
      ? a + b
      : op === "subtract"
        ? a - b
        : op === "multiply"
          ? a * b
          : a / b;
  return {
    id: newId(),
    op,
    a,
    b,
    answer,
    difficulty: `${digits(a)} × ${digits(b)} digits`,
  };
}
export class ProblemQueue {
  private queue: Problem[] = [];
  private bag: Operation[] = [];
  private recent: string[] = [];
  constructor(
    private settings: Settings,
    private weaknesses: Partial<Record<string, number>> = {},
  ) {
    if (!settings.operations.length)
      throw Error("Enable at least one operation.");
    this.fill();
  }
  private fill() {
    while (this.queue.length < 12) {
      if (!this.bag.length) {
        this.bag = [...this.settings.operations];
        if (this.settings.adaptive) {
          const weakest = [...this.bag].sort(
            (a, b) => (this.weaknesses[b] || 0) - (this.weaknesses[a] || 0),
          )[0];
          if ((this.weaknesses[weakest] || 0) > 0) this.bag.push(weakest);
        }
        for (let i = this.bag.length - 1; i > 0; i--) {
          const j = random(0, i);
          [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
        }
      }
      const op = this.bag.pop()!;
      let selected = this.settings;
      if (this.settings.adaptive) {
        const r = this.settings.ranges[op];
        const choices: { a: number; b: number; weight: number }[] = [];
        for (let a = r.a[0]; a <= r.a[1]; a++)
          for (let b = r.b[0]; b <= r.b[1]; b++) {
            if (
              (op === "divide" ||
                (op === "subtract" && !this.settings.negative)) &&
              a < b
            )
              continue;
            choices.push({
              a,
              b,
              weight: Math.max(
                1,
                (this.weaknesses[`${op}:${a} × ${b} digits`] || 1000) / 1000,
              ),
            });
          }
        const total = choices.reduce((n, c) => n + c.weight, 0);
        let pick = Math.random() * total;
        const choice =
          choices.find((c) => (pick -= c.weight) <= 0) || choices[0];
        if (choice)
          selected = {
            ...this.settings,
            ranges: {
              ...this.settings.ranges,
              [op]: { a: [choice.a, choice.a], b: [choice.b, choice.b] },
            },
          };
      }
      let p = generate(selected, op);
      let key = "";
      for (let i = 0; i < 15; i++) {
        key = `${p.op}:${p.a}:${p.b}`;
        if (!this.recent.includes(key)) break;
        p = generate(selected, op);
      }
      this.queue.push(p);
      this.recent.push(`${p.op}:${p.a}:${p.b}`);
      this.recent = this.recent.slice(-16);
    }
  }
  next() {
    const p = this.queue.shift()!;
    this.fill();
    return p;
  }
}

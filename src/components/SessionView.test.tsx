import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SessionView from "./SessionView";
import { defaults, Session } from "../core/types";
import { summarize } from "../core/analytics";
function answer() {
  const text = document.querySelector(".live-expression")!.textContent!.trim();
  const [a, op, b] = text.split(/\s+/);
  return String(
    op === "+"
      ? +a + +b
      : op === "−"
        ? +a - +b
        : op === "×"
          ? +a * +b
          : +a / +b,
  );
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => {
  vi.useRealTimers();
});
describe("complete training workflows", () => {
  it("starts, rejects invalid input, auto advances correct answers and expires", () => {
    const done = vi.fn();
    render(
      <SessionView
        settings={{ ...defaults, duration: 5 }}
        type="game"
        onFinish={done}
        onActive={() => {}}
        weaknesses={{}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Start session/ }));
    const input = screen.getByRole("textbox", { name: "Your answer" });
    fireEvent.change(input, { target: { value: "abc" } });
    expect(input).toHaveValue("");
    fireEvent.change(input, { target: { value: answer() } });
    expect(input).toHaveValue("");
    expect(document.querySelector(".live-metrics")).toHaveTextContent(
      "Score: 1",
    );
    act(() => vi.advanceTimersByTime(5100));
    expect(done).toHaveBeenCalledTimes(1);
    const s = done.mock.calls[0][0] as Session;
    expect(summarize(s).correct).toBe(1);
    expect(s.elapsed).toBe(5000);
  });
  it("keeps incorrect answers on the question and advances only when correct", async () => {
    const done = vi.fn();
    render(
      <SessionView
        settings={defaults}
        type="practice"
        onFinish={done}
        onActive={() => {}}
        weaknesses={{}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Start practicing" }));
    const input = screen.getByRole("textbox", { name: "Your answer" });
    const correct = answer();
    const expression = document.querySelector(".live-expression")!.textContent;
    const wrong = String(+correct + 1);
    fireEvent.change(input, { target: { value: wrong } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(document.querySelector(".live-expression")!.textContent).toBe(
      expression,
    );
    expect(input).toHaveValue(wrong);
    fireEvent.change(input, { target: { value: correct } });
    expect(input).toHaveValue("");
    expect(document.querySelector(".live-metrics")).toHaveTextContent(
      "Score: 1",
    );
    fireEvent.keyDown(window, { key: "Escape" });
    act(() => vi.advanceTimersByTime(400000));
    expect(done).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Finish session" }));
    });
    expect(done).toHaveBeenCalledOnce();
    expect(summarize(done.mock.calls[0][0] as Session)).toMatchObject({
      correct: 1,
      incorrect: 1,
      skipped: 0,
    });
  });
  it("practice stays running beyond the timed duration and saves the same difficulty", async () => {
    const done = vi.fn();
    const settings = { ...defaults, duration: 5 };
    render(
      <SessionView
        settings={settings}
        type="practice"
        onFinish={done}
        onActive={() => {}}
        weaknesses={{}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Start practicing" }));
    act(() => vi.advanceTimersByTime(65000));
    expect(done).not.toHaveBeenCalled();
    expect(document.querySelector(".live-metrics")).toHaveTextContent(
      "Elapsed: 65",
    );
    const input = screen.getByRole("textbox", { name: "Your answer" });
    fireEvent.change(input, { target: { value: answer() } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Finish session" }));
    });
    const session = done.mock.calls[0][0] as Session;
    expect(session.type).toBe("practice");
    expect(session.duration).toBe(0);
    expect(session.elapsed).toBe(65000);
    expect(session.settings).toEqual(settings);
    expect(summarize(session).correct).toBe(1);
  });
  it("countdown does not consume session time", () => {
    const done = vi.fn();
    render(
      <SessionView
        settings={{ ...defaults, duration: 5, countdown: true }}
        type="game"
        onFinish={done}
        onActive={() => {}}
        weaknesses={{}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Start session/ }));
    for (let i = 0; i < 3; i++) act(() => vi.advanceTimersByTime(1000));
    expect(
      screen.getByRole("textbox", { name: "Your answer" }),
    ).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(4900));
    expect(done).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(200));
    expect(done).toHaveBeenCalledOnce();
  });
});

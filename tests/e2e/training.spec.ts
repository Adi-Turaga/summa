import { test, expect } from "@playwright/test";

test("minimal training, retries, history and persisted difficulty", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Attempts" })).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Hard", exact: true }).click();
  await page.getByRole("button", { name: "Close settings" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Hard", exact: true }),
  ).toHaveClass("selected");
  await page.getByRole("button", { name: "Close settings" }).click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  const expression = page.locator(".live-expression");
  const text = (await expression.innerText()).trim();
  const [a, op, b] = text.split(/\s+/);
  const answer =
    op === "+"
      ? +a + +b
      : op === "−"
        ? +a - +b
        : op === "×"
          ? +a * +b
          : +a / +b;
  const input = page.getByRole("textbox", { name: "Your answer" });
  await input.fill(String(answer + 1));
  await input.press("Enter");
  await expect(expression).toHaveText(text);
  await expect(input).toHaveValue(String(answer + 1));
  await input.fill(String(answer));
  await expect(input).toHaveValue("");
  await expect(page.locator(".live-metrics")).toContainText("Score: 1");
  await page.screenshot({
    path: `test-results/${testInfo.project.name}-game.png`,
    fullPage: true,
  });
  await page.getByRole("button", { name: "Finish session" }).click();
  await expect(page.locator(".history tbody tr")).toHaveCount(1);
  await expect(page.locator(".history tbody tr td").nth(2)).toHaveText("1");
  await page.reload();
  await expect(page.locator(".history tbody tr td").nth(2)).toHaveText("1");
  await page.screenshot({
    path: `test-results/${testInfo.project.name}-history.png`,
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  expect(
    await page
      .locator("body")
      .evaluate(
        (el) =>
          getComputedStyle(el).backgroundColor === "rgb(0, 0, 0)" ||
          getComputedStyle(document.documentElement).backgroundColor ===
            "rgb(0, 0, 0)",
      ),
  ).toBeTruthy();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByRole("button", { name: "Finish session" }).click();
  await expect(
    page.getByRole("button", { name: "Delete run", exact: true }),
  ).toHaveCount(2);
  await expect(page.locator(".run-difficulty")).toHaveText(["Hard", "Hard"]);
  await expect(
    page.locator(".history tbody tr").first().locator("td").nth(2),
  ).toHaveText("0");
  await page.getByLabel("Sort by").selectOption("solved");
  await expect(
    page.locator(".history tbody tr").first().locator("td").nth(2),
  ).toHaveText("1");
  await page.getByLabel("Sort by").selectOption("recent");
  await expect(
    page.locator(".history tbody tr").first().locator("td").nth(2),
  ).toHaveText("0");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page
    .getByRole("button", { name: "Delete run", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Delete run", exact: true }),
  ).toHaveCount(2);
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Delete run", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Delete run", exact: true }),
  ).toHaveCount(1);
  await page.reload();
  await expect(page.locator(".history tbody tr td").nth(2)).toHaveText("1");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page
    .getByRole("button", { name: "Delete all runs", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Delete run", exact: true }),
  ).toHaveCount(1);
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Delete all runs", exact: true })
    .click();
  await expect(page.getByText("No attempts yet.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("No attempts yet.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Delete all runs", exact: true }),
  ).toBeDisabled();
  expect(errors).toEqual([]);
});

test("run difficulty labels include Custom as Hard", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Attempts" })).toBeVisible();
  for (const difficulty of ["Easy", "Medium", "Custom"]) {
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: difficulty, exact: true }).click();
    await page.getByRole("button", { name: "Close settings" }).click();
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await page.getByRole("button", { name: "Finish session" }).click();
    await expect(page.locator(".run-difficulty").first()).toHaveText(
      difficulty === "Custom" ? "Hard" : difficulty,
    );
  }
  await page.reload();
  await expect(page.locator(".run-difficulty")).toHaveText([
    "Hard",
    "Medium",
    "Easy",
  ]);
});

test("practice shares difficulty with timed runs and persists without a deadline", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Hard", exact: true }).click();
  await page.getByRole("button", { name: "Close settings" }).click();
  await page.getByLabel("Mode", { exact: true }).selectOption("practice");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.locator(".live-metrics")).toContainText("Elapsed:");
  await expect(page.getByRole("button", { name: "Finish session" })).toHaveText(
    "Finish",
  );
  await page.getByRole("button", { name: "Finish session" }).click();
  await expect(page.locator(".run-mode")).toHaveText("Practice");
  await expect(page.locator(".run-difficulty")).toHaveText("Hard");
  await page.getByLabel("Mode", { exact: true }).selectOption("game");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.locator(".live-metrics")).toContainText("Time:");
  await page.getByRole("button", { name: "Finish session" }).click();
  await page.reload();
  await expect(page.locator(".history tbody tr")).toHaveCount(2);
  await expect(page.locator(".run-difficulty")).toHaveText(["Hard", "Hard"]);
  await expect(page.locator(".run-mode")).toHaveCount(1);
  const sessions = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("summa.sessions")!),
  );
  expect(sessions.map((session: { type: string }) => session.type)).toEqual([
    "practice",
    "game",
  ]);
  expect(sessions[0].duration).toBe(0);
  expect(sessions[0].settings).toEqual(sessions[1].settings);
});

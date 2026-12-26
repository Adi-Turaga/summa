import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir, networkInterfaces } from "node:os";
import { join } from "node:path";
import { chromium, devices, expect } from "@playwright/test";
import { createSumma } from "../dist-server/index.js";

test(
  "desktop switch, phone saves, offline retry and shared history",
  { timeout: 60000 },
  async (t) => {
    const dataDir = await mkdtemp(join(tmpdir(), "summa-browser-"));
    const html = await readFile(
      `release/summa-${process.platform}-${process.arch}/index.html`,
      "utf8",
    );
    const app = await createSumma({ html, dataDir, port: 0, lanPort: 0 });
    const browser = await chromium.launch({ headless: true });
    t.after(async () => {
      await browser.close();
      await app.close();
      await rm(dataDir, { recursive: true, force: true });
    });
    const errors = [];
    const hostContext = await browser.newContext();
    const phoneContext = await browser.newContext({ ...devices["iPhone 13"] });
    const host = await hostContext.newPage();
    host.on("pageerror", (e) => errors.push(e.message));
    await host.goto(`http://127.0.0.1:${app.port}`);
    await host.getByRole("button", { name: "Settings", exact: true }).click();
    const toggle = host.getByRole("switch", { name: "Server", exact: true });
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    const link = await host
      .locator(".connection-link")
      .first()
      .getAttribute("href");
    const phone = await phoneContext.newPage();
    phone.on("pageerror", (e) => errors.push(e.message));
    await phone.goto(link);
    await expect(
      phone.getByRole("button", { name: "Start", exact: true }),
    ).toBeVisible();
    assert.equal(
      await phone.evaluate(() => window.isSecureContext),
      false,
      "exercise HTTP over LAN",
    );
    await phone.getByRole("button", { name: "Settings", exact: true }).click();
    await expect(phone.getByRole("switch")).toHaveCount(0);
    await phone.getByRole("button", { name: "Close settings" }).click();
    async function run() {
      await phone.getByRole("button", { name: "Start", exact: true }).click();
      const [a, op, b] = (await phone.locator(".live-expression").innerText())
        .trim()
        .split(/\s+/);
      const answer =
        op === "+"
          ? +a + +b
          : op === "−"
            ? +a - +b
            : op === "×"
              ? +a * +b
              : +a / +b;
      await phone
        .getByRole("textbox", { name: "Your answer" })
        .fill(String(answer));
      await expect(phone.locator(".live-metrics")).toContainText("Score: 1");
      await phone.getByRole("button", { name: "Finish session" }).click();
    }
    await run();
    await expect(phone.locator(".history tbody tr")).toHaveCount(1);
    await expect
      .poll(
        async () =>
          JSON.parse(await readFile(join(dataDir, "progress.json"), "utf8"))
            .sessions.length,
      )
      .toBe(1);
    await host.getByRole("button", { name: "Close settings" }).click();
    await host.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(host.locator(".history tbody tr td").nth(2)).toHaveText("1");
    await phoneContext.setOffline(true);
    await run();
    await expect(phone.locator('[role="alert"]')).toBeVisible();
    await run();
    await expect
      .poll(() =>
        phone.evaluate(
          () =>
            JSON.parse(localStorage.getItem("summa.pending-sessions") ?? "[]")
              .length,
        ),
      )
      .toBe(2);
    await phoneContext.setOffline(false);
    await phone.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect
      .poll(
        async () =>
          JSON.parse(await readFile(join(dataDir, "progress.json"), "utf8"))
            .sessions.length,
      )
      .toBe(3);
    await phone.reload();
    await expect(phone.locator(".history tbody tr")).toHaveCount(3);
    await host.getByRole("button", { name: "Settings", exact: true }).click();
    await host.getByRole("switch", { name: "Server", exact: true }).click();
    await expect(host.getByRole("switch")).toHaveAttribute(
      "aria-checked",
      "false",
    );
    await assert.rejects(fetch(new URL("/", link)));
    assert.deepEqual(errors, []);
    console.log(
      "PASS: real LAN HTTP, shared disk storage, two offline runs retried, host-only controls, server-off disconnects.",
    );
  },
);

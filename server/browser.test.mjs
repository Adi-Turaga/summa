import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, devices, expect } from "@playwright/test";
import jsQR from "jsqr";
import { createSumma } from "../dist-server/index.js";

test(
  "QR joining, names, private local history, scoped deletion and offline retry",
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
    const host = await browser.newPage();
    host.on("pageerror", (error) => errors.push(error.message));
    await host.goto(`http://127.0.0.1:${app.port}`);
    const disk = async () =>
      JSON.parse(await readFile(join(dataDir, "progress.json"), "utf8"))
        .sessions;
    async function run(page) {
      await page.getByRole("button", { name: "Start", exact: true }).click();
      const [a, op, b] = (await page.locator(".live-expression").innerText())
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
      await page
        .getByRole("textbox", { name: "Your answer" })
        .fill(String(answer));
      await expect(page.locator(".live-metrics")).toContainText("Score: 1");
      await page.getByRole("button", { name: "Finish session" }).click();
    }
    await run(host);
    await expect.poll(async () => (await disk()).length).toBe(1);
    await expect(host.locator(".run-name")).toHaveCount(0);
    await expect(
      host.locator(".history tbody tr td").nth(3).locator("strong"),
    ).toHaveCount(1);
    await host.getByRole("button", { name: "Settings", exact: true }).click();
    const toggle = host.getByRole("switch", { name: "Server", exact: true });
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    const image = host.getByAltText("Scan to join Summa").first();

    await expect(image).toBeVisible();
    await host.screenshot({
      path: "test-results/server-qr.png",
      fullPage: true,
    });
    // Decode the actual rendered QR pixels, rather than reading a hidden URL.
    const pixels = await image.evaluate(async (image) => {
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      return {
        width: canvas.width,
        height: canvas.height,
        data: Array.from(
          context.getImageData(0, 0, canvas.width, canvas.height).data,
        ),
      };
    });
    const decoded = jsQR(
      new Uint8ClampedArray(pixels.data),
      pixels.width,
      pixels.height,
    );
    assert.ok(decoded, "displayed QR must scan");
    const link = decoded.data;
    assert.ok(new URL(link).hash.startsWith("#key="));
    const phoneContext = await browser.newContext({ ...devices["iPhone 13"] });
    const phone = await phoneContext.newPage();
    phone.on("pageerror", (error) => errors.push(error.message));
    await phone.goto(link);
    await expect(
      phone.getByRole("heading", { name: "Join server" }),
    ).toBeVisible();
    await phone.getByLabel("Name", { exact: true }).fill("   ");
    await phone.getByRole("button", { name: "Join", exact: true }).click();
    await expect(phone.getByRole("alert")).toContainText("Enter a name");
    await phone.getByLabel("Name", { exact: true }).fill("  Alice  ");
    await phone.getByRole("button", { name: "Join", exact: true }).click();
    await expect(
      phone.getByRole("tab", { name: "Server", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    assert.equal(await phone.evaluate(() => window.isSecureContext), false);
    await run(phone);
    await expect(phone.locator(".run-name")).toHaveText(["Alice"]);
    await expect.poll(async () => (await disk()).length).toBe(2);
    assert.equal(
      (await disk()).find((run) => run.scope === "server").participantName,
      "Alice",
    );
    await host.getByRole("button", { name: "Close settings" }).click();
    await host.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(host.locator(".history tbody tr")).toHaveCount(1);
    await host.getByRole("tab", { name: "Server", exact: true }).click();
    await expect(host.locator(".run-name")).toHaveText(["Alice"]);
    // A second person can use the same device without renaming existing runs.
    await phone.getByRole("button", { name: "Change name" }).click();
    await phone.getByLabel("Name", { exact: true }).fill("Bob");
    await phone.getByRole("button", { name: "Join", exact: true }).click();
    await phone.getByLabel("Mode", { exact: true }).selectOption("practice");
    await run(phone);
    await expect(phone.locator(".run-mode")).toHaveText("Practice");
    await expect
      .poll(
        async () =>
          (await disk()).find((session) => session.participantName === "Bob")
            ?.type,
      )
      .toBe("practice");
    const savedRuns = await disk();
    const bob = savedRuns.find((session) => session.participantName === "Bob");
    const alice = savedRuns.find(
      (session) => session.participantName === "Alice",
    );
    assert.equal(bob.duration, 0);
    assert.deepEqual(bob.settings, alice.settings);
    await expect(phone.locator(".run-name")).toHaveText(["Bob", "Alice"]);
    await phone.screenshot({
      path: "test-results/phone-server-runs.png",
      fullPage: true,
    });
    await phone.reload();
    await expect(phone.locator(".run-name")).toHaveText(["Bob", "Alice"]);
    // Local phone practice is kept in the phone browser, not uploaded.
    await phone.getByRole("tab", { name: "Local", exact: true }).click();
    await expect(phone.getByText("No attempts yet.")).toBeVisible();
    await run(phone);
    await expect(phone.locator(".run-name")).toHaveCount(0);
    assert.equal((await disk()).length, 3);
    await phone.getByRole("tab", { name: "Server", exact: true }).click();
    await phoneContext.setOffline(true);
    await run(phone);
    await expect(phone.locator('[role="alert"]')).toBeVisible();
    await run(phone);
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
    await expect.poll(async () => (await disk()).length).toBe(5);
    await expect(phone.locator(".run-name")).toHaveText([
      "Bob",
      "Bob",
      "Bob",
      "Alice",
    ]);
    phone.once("dialog", (dialog) => dialog.accept());
    await phone
      .getByRole("button", { name: "Delete run", exact: true })
      .first()
      .click();
    await expect(phone.locator(".run-name")).toHaveCount(3);
    phone.once("dialog", (dialog) => dialog.accept());
    await phone
      .getByRole("button", { name: "Delete all runs", exact: true })
      .click();
    await expect(phone.getByText("No attempts yet.")).toBeVisible();
    assert.equal(
      (await disk()).length,
      1,
      "server clear must preserve laptop local history",
    );
    await phone.getByRole("tab", { name: "Local", exact: true }).click();
    await expect(phone.locator(".history tbody tr td").nth(2)).toHaveText("1");
    await host.getByRole("tab", { name: "Local", exact: true }).click();
    await expect(host.locator(".history tbody tr td").nth(2)).toHaveText("1");
    // Host can also participate with a name, and the named run goes to Server.
    await host.getByRole("tab", { name: "Server", exact: true }).click();
    await host.getByRole("button", { name: "Start", exact: true }).click();
    await host.getByLabel("Name", { exact: true }).fill("Laptop player");
    await host.getByRole("button", { name: "Join", exact: true }).click();
    await host.getByRole("textbox", { name: "Your answer" }).waitFor();
    await host.getByRole("button", { name: "Finish session" }).click();
    await expect(host.locator(".run-name")).toHaveText(["Laptop player"]);
    await host.getByRole("button", { name: "Settings", exact: true }).click();
    await host.getByRole("switch", { name: "Server", exact: true }).click();
    await expect(host.getByRole("switch")).toHaveAttribute(
      "aria-checked",
      "false",
    );
    await expect(host.getByAltText("Scan to join Summa")).toHaveCount(0);
    await assert.rejects(fetch(new URL("/", link)));
    assert.deepEqual(errors, []);
    console.log(
      "PASS: rendered QR decoded, names persisted, local/server histories isolated, rates bold, scoped deletion and offline retry verified.",
    );
  },
);

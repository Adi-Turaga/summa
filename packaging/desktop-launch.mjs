import { spawn } from "node:child_process";
import { open, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const root =
  process.platform === "win32"
    ? (process.env.LOCALAPPDATA ?? homedir())
    : (process.env.XDG_DATA_HOME ?? join(homedir(), ".local", "share"));
const data = join(root, "summa");
await mkdir(data, { recursive: true });
const url = `http://127.0.0.1:${process.env.SUMMA_PORT ?? 1421}`;
async function running() {
  try {
    const response = await fetch(url + "/runtime.js", {
      signal: AbortSignal.timeout(500),
    });
    return (
      response.ok &&
      (await response.text()).startsWith("window.__SUMMA_SERVER__=")
    );
  } catch {
    return false;
  }
}
if (!(await running())) {
  const log = await open(join(data, "server.log"), "a");
  const child = spawn(process.execPath, [join(here, "server.mjs")], {
    detached: true,
    stdio: ["ignore", log.fd, log.fd],
    windowsHide: true,
  });
  child.unref();
  await log.close();
  for (let n = 0; n < 50 && !(await running()); n++)
    await new Promise((resolve) => setTimeout(resolve, 100));
  if (!(await running()))
    throw Error(`Summa could not start. See ${join(data, "server.log")}`);
}
let choices;
if (process.platform === "darwin")
  choices = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ];
else if (process.platform === "win32")
  choices = [
    process.env.PROGRAMFILES,
    process.env["PROGRAMFILES(X86)"],
    process.env.LOCALAPPDATA,
  ]
    .filter(Boolean)
    .map((base) => join(base, "Google", "Chrome", "Application", "chrome.exe"));
else
  choices = [
    "google-chrome",
    "google-chrome-stable",
    "chromium",
    "chromium-browser",
  ];
const args = [
  `--user-data-dir=${join(data, "browser")}`,
  "--no-first-run",
  "--no-default-browser-check",
  `--app=${url}`,
];
let launched = false;
for (const executable of choices) {
  if (process.platform !== "linux" && !existsSync(executable)) continue;
  const child = spawn(executable, args, { detached: true, stdio: "ignore" });
  launched = await new Promise((resolve) => {
    child.once("error", () => resolve(false));
    child.once("spawn", () => resolve(true));
  });
  if (launched) {
    child.unref();
    break;
  }
}
if (!launched)
  throw Error(
    "Install Google Chrome or Chromium to open the Summa desktop window.",
  );

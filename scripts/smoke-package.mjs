import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";

const folder = resolve(`release/summa-${process.platform}-${process.arch}`);
const dataDir = await mkdtemp(join(tmpdir(), "summa-package-"));
let child;
async function stop() {
  if (!child || child.exitCode !== null) return;
  const ended = new Promise((resolve) => child.once("exit", resolve));
  child.kill("SIGTERM");
  await ended;
}
async function start() {
  let stderr = "";
  child = spawn(
    join(folder, process.platform === "win32" ? "node.exe" : "node"),
    [join(folder, "server.mjs")],
    {
      env: {
        ...process.env,
        SUMMA_PORT: "0",
        SUMMA_LAN_PORT: "0",
        SUMMA_DATA_DIR: dataDir,
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Error("Packaged service did not start: " + stderr)),
      10000,
    );
    let stdout = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      const match = stdout.match(/Summa: (http:\/\/127\.0\.0\.1:\d+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    child.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(Error(`Packaged service exited (${code}): ${stderr}`));
    });
  });
  const runtime = await (await fetch(url + "/runtime.js")).text();
  const { token } = JSON.parse(runtime.slice(runtime.indexOf("=") + 1, -1));
  return async (path, method = "GET", value) => {
    const response = await fetch(`${url}/api/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(value === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: value === undefined ? undefined : JSON.stringify(value),
    });
    assert.equal(response.status, 200);
    return response.json();
  };
}
try {
  let request = await start();
  assert.equal((await request("server")).enabled, false);
  const settings = await request("settings");
  await request("sessions", "POST", {
    id: "package-smoke",
    type: "game",
    duration: 60,
    elapsed: 1000,
    startedAt: new Date().toISOString(),
    settings,
    attempts: [],
  });
  await stop();
  request = await start();
  assert.equal((await request("sessions"))[0].id, "package-smoke");
  assert.equal((await request("server")).enabled, false);
  console.log(
    "Packaged Node runtime and service start successfully; disk history survives restart.",
  );
} finally {
  await stop();
  await rm(dataDir, { recursive: true, force: true });
}

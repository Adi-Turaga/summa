import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSumma } from "../dist-server/index.js";

test("toggle controls LAN listener; authenticated phone runs persist across restart", async (t) => {
  const dataDir = await mkdtemp(join(tmpdir(), "summa-test-"));
  let app = await createSumma({
    html: "<html><head></head><body>Summa</body></html>",
    dataDir,
    port: 0,
    lanPort: 0,
    lanHost: "127.0.0.1",
  });
  t.after(async () => {
    await app.close();
    await rm(dataDir, { recursive: true, force: true });
  });
  let base = `http://127.0.0.1:${app.port}`;
  const runtime = async () =>
    JSON.parse(
      (await (await fetch(base + "/runtime.js")).text())
        .split("=")[1]
        .slice(0, -1),
    );
  let token = (await runtime()).token;
  const request = (path, method = "GET", value, auth = token, url = base) =>
    fetch(url + "/api/" + path, {
      method,
      headers: {
        Authorization: `Bearer ${auth}`,
        ...(value === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: value === undefined ? undefined : JSON.stringify(value),
    });
  assert.equal(
    (await request("sessions", "GET", undefined, "bad")).status,
    401,
  );
  assert.deepEqual(await (await request("server")).json(), {
    enabled: false,
    urls: [],
  });
  assert.equal(
    (
      await fetch(base + "/api/server", {
        method: "PUT",
        headers: {
          authorization: `Bearer ${token}`,
          origin: "http://evil.invalid",
          "content-type": "application/json",
        },
        body: '{"enabled":true}',
      })
    ).status,
    403,
  );
  assert.equal((await request("server", "PUT", { enabled: true })).status, 200);
  assert.equal(app.state().enabled, true);
  // Tests use loopback for LAN; retrieve its assigned port from the advertised URLs.
  const state = app.state();
  const url = state.urls[0];
  assert.ok(url, "test runner needs a network interface");
  const parsed = new URL(url);
  const phone = `http://127.0.0.1:${parsed.port}`;
  const key = new URLSearchParams(parsed.hash.slice(1)).get("key");
  const phoneRuntime = await (await fetch(phone + "/runtime.js")).text();
  assert.ok(!phoneRuntime.includes(token));
  assert.ok(!phoneRuntime.includes(key));
  assert.equal(
    (await request("server", "PUT", { enabled: false }, key, phone)).status,
    403,
  );
  const settings = await (await request("settings")).json();
  const run = {
    id: "phone-one",
    scope: "server",
    participantName: "Alice",
    type: "game",
    startedAt: new Date().toISOString(),
    duration: 60,
    elapsed: 60000,
    settings,
    attempts: [],
  };
  assert.equal(
    (await request("sessions", "POST", { ...run, elapsed: -1 }, key, phone))
      .status,
    400,
  );
  assert.equal(
    (
      await request(
        "sessions",
        "POST",
        { ...run, participantName: "   " },
        key,
        phone,
      )
    ).status,
    400,
  );
  assert.equal(
    (await request("sessions", "POST", { ...run, scope: "local" }, key, phone))
      .status,
    403,
  );
  const responses = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      request("sessions", "POST", { ...run, id: "run-" + i }, key, phone),
    ),
  );
  assert.ok(responses.every((r) => r.status === 200));
  await request("sessions", "POST", run, key, phone);
  await request("sessions", "POST", run, key, phone);
  assert.equal((await (await request("sessions")).json()).length, 9);
  assert.equal(
    JSON.parse(await readFile(join(dataDir, "progress.json"), "utf8")).sessions
      .length,
    9,
  );
  await request("sessions/phone-one", "DELETE", undefined, key, phone);
  assert.equal((await (await request("sessions")).json()).length, 8);
  const local = {
    ...run,
    id: "private-local",
    scope: "local",
    participantName: undefined,
  };
  assert.equal((await request("sessions", "POST", local)).status, 200);
  assert.equal(
    (await (await request("sessions", "GET", undefined, key, phone)).json())
      .length,
    8,
  );
  assert.equal(
    (await request("sessions/private-local", "DELETE", undefined, key, phone))
      .status,
    403,
  );
  assert.equal(
    (await request("sessions", "POST", { ...run, id: local.id }, key, phone))
      .status,
    403,
  );
  assert.equal(
    (await request("sessions?scope=local", "DELETE", undefined, key, phone))
      .status,
    403,
  );
  await request("sessions?scope=local", "DELETE");
  assert.equal((await (await request("sessions")).json()).length, 8);
  await request("sessions", "POST", local);
  await request("sessions?scope=server", "DELETE", undefined, key, phone);
  assert.deepEqual(
    (await (await request("sessions")).json()).map((s) => s.id),
    [local.id],
  );
  await request("server", "PUT", { enabled: false });
  assert.equal(app.state().enabled, false);
  await assert.rejects(fetch(phone + "/"));
  await app.close();
  app = await createSumma({
    html: "<head></head>",
    dataDir,
    port: 0,
    lanPort: 0,
    lanHost: "127.0.0.1",
  });
  base = `http://127.0.0.1:${app.port}`;
  token = (await runtime()).token;
  assert.equal(app.state().enabled, false);
  assert.equal((await (await request("sessions")).json()).length, 1);
  await request("sessions", "DELETE");
  assert.deepEqual(await (await request("sessions")).json(), []);
});

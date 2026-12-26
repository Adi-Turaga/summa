import { runScope, participantName } from "../src/core/runs";
import {
  createServer,
  IncomingMessage,
  ServerResponse,
  Server,
} from "node:http";
import { readFile, mkdir, writeFile, rename } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { networkInterfaces, homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defaults, Session, Settings } from "../src/core/types";
import { validateImport } from "../src/core/storage";
import { validateSettings } from "../src/core/preferences";

export async function createSumma(options: {
  html: string;
  dataDir: string;
  port?: number;
  lanPort?: number;
  lanHost?: string;
}) {
  await mkdir(options.dataDir, { recursive: true });
  const file = join(options.dataDir, "progress.json");
  let data: { settings: Settings; sessions: Session[] };
  try {
    data = validateImport(JSON.parse(await readFile(file, "utf8")));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    data = { settings: structuredClone(defaults), sessions: [] };
  }
  const adminToken = randomBytes(32).toString("hex");
  const clientToken = randomBytes(32).toString("hex");
  let lan: Server | null = null;
  let lanPort = options.lanPort ?? 1422;
  let queue = Promise.resolve();
  let switching = Promise.resolve();
  const addresses = () =>
    Object.values(networkInterfaces())
      .flat()
      .filter((a) => a?.family === "IPv4" && !a.internal)
      .map((a) => a!.address);
  const state = () => ({
    enabled: !!lan,
    urls: lan
      ? addresses().map((ip) => `http://${ip}:${lanPort}/#key=${clientToken}`)
      : [],
  });
  const json = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(body));
  };
  const body = async (req: IncomingMessage) => {
    if (!req.headers["content-type"]?.startsWith("application/json"))
      throw Object.assign(Error("Expected JSON"), { status: 415 });
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 8 * 1024 * 1024)
        throw Object.assign(Error("Request too large"), { status: 413 });
      chunks.push(chunk);
    }
    try {
      return JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      throw Object.assign(Error("Invalid JSON"), { status: 400 });
    }
  };
  const persist = (change: (current: typeof data) => typeof data) => {
    const operation = queue.then(async () => {
      const next = change(data);
      await writeFile(file + ".tmp", JSON.stringify(next), { mode: 0o600 });
      await rename(file + ".tmp", file);
      data = next;
    });
    queue = operation.catch(() => {});
    return operation;
  };
  const listen = (server: Server, port: number, host: string) =>
    new Promise<number>((accept, reject) => {
      server.once("error", reject);
      server.listen(port, host, () => {
        server.removeListener("error", reject);
        accept((server.address() as { port: number }).port);
      });
    });
  const close = (server: Server) =>
    new Promise<void>((accept, reject) => {
      server.close((error) => (error ? reject(error) : accept()));
      server.closeAllConnections();
    });
  const toggle = (enabled: boolean) => {
    const operation = switching.then(async () => {
      if (enabled && !lan) {
        const candidate = createServer(handler(false));
        try {
          lanPort = await listen(
            candidate,
            lanPort,
            options.lanHost ?? "0.0.0.0",
          );
          lan = candidate;
        } catch (error) {
          candidate.close();
          throw error;
        }
      } else if (!enabled && lan) {
        const previous = lan;
        lan = null;
        await close(previous);
      }
    });
    switching = operation.catch(() => {});
    return operation;
  };
  function handler(host: boolean) {
    return async (req: IncomingMessage, res: ServerResponse) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
      );
      try {
        const hostname = req.headers.host?.split(":")[0];
        if (host && !["127.0.0.1", "localhost"].includes(hostname ?? ""))
          return json(res, 403, { error: "Invalid host" });
        if (
          !host &&
          !["127.0.0.1", "localhost", ...addresses()].includes(hostname ?? "")
        )
          return json(res, 403, { error: "Invalid host" });
        if (
          req.headers.origin &&
          req.headers.origin !== `http://${req.headers.host}`
        )
          return json(res, 403, { error: "Invalid origin" });
        const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
        if (req.method === "GET" && url.pathname === "/") {
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          return res.end(
            options.html.replace(
              "<head>",
              '<head><script src="/runtime.js"></script>',
            ),
          );
        }
        if (req.method === "GET" && url.pathname === "/runtime.js") {
          res.writeHead(200, { "Content-Type": "application/javascript" });
          return res.end(
            `window.__SUMMA_SERVER__=${JSON.stringify({ host, ...(host ? { token: adminToken } : {}) })};`,
          );
        }
        if (!url.pathname.startsWith("/api/"))
          return json(res, 404, { error: "Not found" });
        if (
          req.headers.authorization !==
          `Bearer ${host ? adminToken : clientToken}`
        )
          return json(res, 401, {
            error: "Scan the QR code from your laptop’s Server settings.",
          });
        if (url.pathname === "/api/server") {
          if (!host)
            return json(res, 403, {
              error: "Only the laptop can control its server",
            });
          if (req.method === "PUT") {
            const value = await body(req);
            if (typeof value.enabled !== "boolean")
              return json(res, 400, { error: "Invalid server state" });
            await toggle(value.enabled);
          } else if (req.method !== "GET")
            return json(res, 405, { error: "Method not allowed" });
          return json(res, 200, state());
        }
        if (url.pathname === "/api/settings") {
          if (req.method === "GET") return json(res, 200, data.settings);
          if (req.method === "PUT") {
            const settings = validateSettings(await body(req));
            await persist((current) => ({ ...current, settings }));
            return json(res, 200, settings);
          }
        }
        if (url.pathname === "/api/sessions") {
          if (req.method === "GET")
            return json(
              res,
              200,
              host
                ? data.sessions
                : data.sessions.filter((s) => runScope(s) === "server"),
            );
          if (req.method === "POST") {
            const session = await body(req);
            if (!host && runScope(session) !== "server")
              return json(res, 403, {
                error: "Only server runs can be uploaded from a guest.",
              });
            if (runScope(session) === "server")
              session.participantName = participantName(
                session.participantName,
              );
            validateImport({ settings: defaults, sessions: [session] });
            await persist((current) => {
              const existing = current.sessions.find(
                (s) => s.id === session.id,
              );
              if (!host && existing && runScope(existing) !== "server")
                throw Object.assign(Error("Cannot overwrite a local run."), {
                  status: 403,
                });
              return {
                ...current,
                sessions: [
                  ...current.sessions.filter((s) => s.id !== session.id),
                  session,
                ],
              };
            });
            return json(res, 200, { saved: true });
          }
          if (req.method === "DELETE") {
            const scope = url.searchParams.get("scope");
            if (scope !== null && scope !== "local" && scope !== "server")
              return json(res, 400, { error: "Invalid run scope." });
            if (!host && scope === "local")
              return json(res, 403, { error: "Local runs are private." });
            await persist((current) => ({
              ...current,
              sessions: current.sessions.filter((s) =>
                host
                  ? !!scope && runScope(s) !== scope
                  : runScope(s) !== "server",
              ),
            }));
            return json(res, 200, { deleted: true });
          }
        }
        if (
          url.pathname.startsWith("/api/sessions/") &&
          req.method === "DELETE"
        ) {
          const id = decodeURIComponent(
            url.pathname.slice("/api/sessions/".length),
          );
          await persist((current) => {
            if (
              !host &&
              current.sessions.some(
                (s) => s.id === id && runScope(s) !== "server",
              )
            )
              throw Object.assign(Error("Local runs are private."), {
                status: 403,
              });
            return {
              ...current,
              sessions: current.sessions.filter((s) => s.id !== id),
            };
          });
          return json(res, 200, { deleted: true });
        }
        return json(res, 404, { error: "Not found" });
      } catch (error) {
        const e = error as Error & { status?: number; code?: string };
        const status = e.status ?? (e.code ? 500 : 400);
        json(res, status, {
          error:
            e.code === "EADDRINUSE"
              ? "Server port is already in use."
              : status === 500
                ? "Could not save data on the laptop."
                : e.message,
        });
      }
    };
  }
  const local = createServer(handler(true));
  const port = await listen(local, options.port ?? 1421, "127.0.0.1");
  return {
    port,
    state,
    close: async () => {
      await toggle(false);
      await close(local);
      await queue;
    },
  };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const here = dirname(fileURLToPath(import.meta.url));
  const dataDir =
    process.env.SUMMA_DATA_DIR ??
    join(
      process.platform === "win32"
        ? (process.env.LOCALAPPDATA ?? homedir())
        : (process.env.XDG_DATA_HOME ?? join(homedir(), ".local", "share")),
      "summa",
      "server",
    );
  const app = await createSumma({
    html: await readFile(join(here, "index.html"), "utf8"),
    dataDir,
    port: Number(process.env.SUMMA_PORT ?? 1421),
    lanPort: Number(process.env.SUMMA_LAN_PORT ?? 1422),
  });
  console.log(`Summa: http://127.0.0.1:${app.port}`);
  for (const signal of ["SIGINT", "SIGTERM"] as const)
    process.on(signal, () => {
      void app.close().then(() => process.exit(0));
    });
}

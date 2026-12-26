import {
  readFile,
  writeFile,
  mkdir,
  copyFile,
  chmod,
  access,
} from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";

function npmRun(script) {
  if (process.env.npm_execpath)
    execFileSync(process.execPath, [process.env.npm_execpath, "run", script], {
      stdio: "inherit",
    });
  else execFileSync("npm", ["run", script], { stdio: "inherit" });
}
npmRun("build");
npmRun("build:server");
const name = `summa-${process.platform}-${process.arch}`;
const output = path.resolve("release", name);
await mkdir(output, { recursive: true });
let html = await readFile("dist/index.html", "utf8");
const script = html.match(/<script\b[^>]*src="([^"]+)"[^>]*><\/script>/);
const stylesheet = html.match(/<link\b[^>]*href="([^"]+\.css)"[^>]*>/);
if (!script || !stylesheet) throw new Error("Missing production entry assets");
const assetPath = (url) => path.join("dist", url.replace(/^\//, ""));
const js = await readFile(assetPath(script[1]), "utf8");
let css = await readFile(assetPath(stylesheet[1]), "utf8");
const font = await readFile("public/fonts/Manrope.ttf");
css = css.replace(
  /url\([^)]*Manrope\.ttf[^)]*\)/g,
  `url("data:font/ttf;base64,${font.toString("base64")}")`,
);
html = html.replace(
  script[0],
  () =>
    `<script type="module">${js.replace(/<\/script/gi, "<\\/script")}</script>`,
);
html = html.replace(stylesheet[0], () => `<style>${css}</style>`);
html = html.replace(/<link\b[^>]*rel="icon"[^>]*>/, "");
await writeFile(path.join(output, "index.html"), html);
await copyFile("src-tauri/icons/128x128.png", path.join(output, "summa.png"));
await copyFile(
  "public/fonts/Manrope-LICENSE.txt",
  path.join(output, "Manrope-LICENSE.txt"),
);
await copyFile("dist-server/index.js", path.join(output, "server.mjs"));
// Use the official self-contained Node distribution; Fedora's /usr/bin/node
// can be a small executable linked to a system libnode that other PCs lack.
const runtimePlatform = process.platform === "win32" ? "win" : process.platform;
const runtimeName = `node-${process.version}-${runtimePlatform}-${process.arch}`;
const cache = path.resolve(".package-cache");
const runtimeDir = path.join(cache, runtimeName);
await mkdir(cache, { recursive: true });
const runtimeFile = path.join(
  runtimeDir,
  process.platform === "win32" ? "node.exe" : "bin/node",
);
try {
  await access(runtimeFile);
} catch {
  const extension = process.platform === "win32" ? "zip" : "tar.gz";
  const response = await fetch(
    `https://nodejs.org/dist/${process.version}/${runtimeName}.${extension}`,
  );
  if (!response.ok)
    throw Error(`Could not download Node runtime: ${response.status}`);
  const archive = path.join(cache, `${runtimeName}.${extension}`);
  await writeFile(archive, Buffer.from(await response.arrayBuffer()));
  execFileSync("tar", ["-xf", archive, "-C", cache]);
}
await copyFile(
  runtimeFile,
  path.join(output, process.platform === "win32" ? "node.exe" : "node"),
);
await copyFile(
  path.join(runtimeDir, "LICENSE"),
  path.join(output, "Node-LICENSE.txt"),
);
if (process.platform !== "win32") await chmod(path.join(output, "node"), 0o755);
for (const name of [
  "desktop-launch.mjs",
  ...(process.platform === "linux"
    ? ["summa", "install.sh"]
    : process.platform === "win32"
      ? ["install.ps1", "Summa.cmd"]
      : ["install-macos.sh"]),
]) {
  await copyFile(`packaging/${name}`, path.join(output, name));
  await chmod(path.join(output, name), 0o755);
}
execFileSync("tar", ["-czf", `release/${name}.tar.gz`, "-C", "release", name]);
console.log(`Packaged release/${name}.tar.gz`);

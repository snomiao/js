import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("../", import.meta.url));
const cli = path.join(root, "dist", "cli.mjs");
const binary = process.env.RUSTIFY_BIN_DIR && path.join(process.env.RUSTIFY_BIN_DIR, process.platform === "win32" ? "my-version.exe" : "my-version");

const toolVersion = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version;
const cases = [
  { title: "installed CLI version is explicit", data: { version: "2.3.4" }, args: ["--cli-version"], want: toolVersion },
  { title: "version in working directory", data: { name: "app", version: "3.14.15" }, want: "3.14.15" },
  { title: "nearest ancestor wins", data: { version: "1.0.0" }, cwd: "a/b", inner: { name: "lib", version: "1.8.0-rc.2" }, want: "1.8.0-rc.2" },
  { title: "arguments are ignored", data: { version: "2.3.4" }, args: ["--version", "something"], want: "2.3.4" },
  { title: "missing version follows read-pkg normalization", data: { name: "app" }, fallback: true, want: "" },
  { title: "loose version", data: { name: "lib", version: "v2.3.4" }, fallback: true, want: "2.3.4" },
  { title: "build metadata uses npm normalization", data: { name: "lib", version: "3.14.15+build.22" }, fallback: true, want: "3.14.15" },
  { title: "scoped package and ordinary script fields", data: { name: "@scope/my-app", version: "1.2.3", scripts: { test: "node x" }, dependencies: { dep: "^2" } }, want: "1.2.3" },
  { title: "valid homepage and bugs URLs", data: { name: "app", version: "2.0.1", homepage: "https://example.org/app#readme", bugs: { url: "https://example.org/issues" } }, want: "2.0.1" },
  { title: "malformed homepage follows Node's URL validation", data: { name: "app", version: "1.0.0", homepage: "http://[::1/" }, fallback: true, error: true },
  { title: "malformed bugs URL string", data: { name: "app", version: "1.0.0", bugs: "http://[::1/" }, fallback: true, error: true },
  { title: "malformed bugs URL object", data: { name: "app", version: "1.0.0", bugs: { url: "http://[::1/" } }, fallback: true, error: true },
  { title: "invalid package name", data: { name: "bad name", version: "1.2.3" }, fallback: true, error: true },
  { title: "malformed nearest manifest", data: { version: "2.0.0" }, cwd: "a/b", rawInner: "{broken", fallback: true, error: true },
];

for (const fixture of cases) test(fixture.title, () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "my-version-"));
  try {
    const cwd = path.join(dir, fixture.cwd ?? "");
    mkdirSync(cwd, { recursive: true });
    writeFileSync(path.join(dir, "package.json"), JSON.stringify(fixture.data));
    if (fixture.inner || fixture.rawInner) {
      writeFileSync(path.join(dir, "a", "package.json"), fixture.rawInner ?? JSON.stringify(fixture.inner));
    }
    const args = fixture.args ?? [];
    const options = { cwd, encoding: "utf8", env: { ...process.env, MY_VERSION_PACKAGE_ROOT: root } };
    const js = spawnSync(process.execPath, [cli, ...args], options);
    assert.ifError(js.error);
    if (fixture.error) assert.notEqual(js.status, 0);
    else { assert.equal(js.status, 0, js.stderr); assert.equal(js.stdout, fixture.want + "\n"); }
    if (!binary) return;
    const result = spawnSync(binary, args, { ...options, env: { ...options.env, RUSTIFY_HANDBACK_TRACE: "1" } });
    assert.ifError(result.error);
    assert.equal(result.status, js.status);
    assert.equal(result.stdout, js.stdout);
    const normalizePid = text => text.replace(/\(node:\d+\) (?=\[DEP\d+\])/, "(node:<pid>) ");
    assert.equal(normalizePid(result.stderr), (fixture.fallback ? "rustify: handed back to the JavaScript\n" : "") + normalizePid(js.stderr));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

import assert from "node:assert/strict";
import { statSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const require = createRequire(join(root, "package.json"));
const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

// The public CommonJS API exports an async default function. Load its ESM
// implementation lazily, including on Node versions that cannot require ESM.
for (const suffix of ["", ".min"]) {
  const dist = join(root, "dist");
  writeFileSync(
    join(dist, `index${suffix}.cjs`),
    `"use strict";\nObject.defineProperty(exports, "__esModule", { value: true });\nexports.default = async (...args) => (await import("./index${suffix}.mjs")).default(...args);\n`,
  );
  writeFileSync(join(dist, `cli${suffix}.cjs`), `#!/usr/bin/env node\nvoid import("./cli${suffix}.mjs");\n`);
}

function checkTarget(target) {
  if (typeof target === "string") {
    assert.ok(statSync(resolve(root, target)).isFile(), `Missing package entry: ${target}`);
  } else if (target && typeof target === "object") {
    Object.values(target).forEach(checkTarget);
  }
}
for (const target of [manifest.exports, manifest.main, manifest.module, manifest.types, manifest.bin]) checkTarget(target);
assert.equal(await require(manifest.name).default(), manifest.version);
assert.equal(await require(join(root, manifest.main)).default(), manifest.version);

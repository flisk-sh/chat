import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const HOOK = fileURLToPath(new URL("../.githooks/pre-push", import.meta.url));

// The hook with a stand-in bun that fails on one command.
function push(t, failing) {
  const bin = mkdtempSync(join(tmpdir(), "pre-push-"));
  t.after(() => rmSync(bin, { recursive: true, force: true }));
  writeFileSync(join(bin, "bun"), `#!/bin/sh\n[ "$*" = "${failing}" ] && { echo "expected 1 got 2"; exit 1; }\nexit 0\n`);
  chmodSync(join(bin, "bun"), 0o755);
  return spawnSync("sh", [HOOK], { cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
}

test("a failed check stops the push, shows its output and names the command", { skip: process.platform === "win32" }, (t) => {
  const r = push(t, "test test");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /expected 1 got 2[\s\S]*Run again: bun test test/);
});

test("passing checks let the push through", { skip: process.platform === "win32" }, (t) => {
  assert.equal(push(t, "nothing").status, 0);
});

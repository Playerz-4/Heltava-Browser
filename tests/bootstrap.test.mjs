import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const evalEnv = env => JSON.parse(execFileSync("python3", ["-c", `
import json, sys
sys.path.insert(0, "engine/bootstrap")
from check_env import evaluate
print(json.dumps(evaluate(json.loads(sys.argv[1]))))`, JSON.stringify(env)], { encoding: "utf8" }));
const GOOD = { platform: "linux", diskFreeGB: 120, ramGB: 32, cores: 8, tools: { git: true, python: true, rustc: true, clang: true }, vsInstalled: null };
test("environment evaluator: capable machine passes, sandbox-class machine fails with reasons", () => {
  assert.equal(evalEnv(GOOD).ready, true);
  const weak = evalEnv({ ...GOOD, diskFreeGB: 20, ramGB: 4 });
  assert.equal(weak.ready, false);
  assert.ok(weak.checks.find(c => c.name === "disk-free" && !c.ok && c.level === "required"));
  assert.ok(weak.checks.find(c => c.name === "ram" && !c.ok));
});
test("missing Rust/Clang is a warning, not fatal (mach bootstrap installs them)", () => {
  const r = evalEnv({ ...GOOD, tools: { git: true, python: true, rustc: false, clang: false } });
  assert.equal(r.ready, true);
  assert.ok(r.checks.filter(c => !c.ok).every(c => c.level === "recommended"));
});
test("check-only bootstrap runs and honestly reports this environment", () => {
  let out = "", code = 0;
  try { out = execFileSync("./engine/bootstrap/bootstrap.sh", ["--check-only"], { encoding: "utf8" }); }
  catch (e) { code = e.status; out = (e.stdout || "") + (e.stderr || ""); }
  assert.match(out, /Heltava build environment check/);
  assert.ok(code === 0 || code === 1, "exit code reflects readiness, output always explains");
});

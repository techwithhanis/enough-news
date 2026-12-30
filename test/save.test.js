import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const SAVE = resolve(new URL(".", import.meta.url).pathname, "../bin/save.sh");

test("saves the day even when somebody pushes at the same moment, and to the same file", { skip: process.platform === "win32" }, () => {
  const root = mkdtempSync(join(tmpdir(), "save-"));
  const env = { PATH: process.env.PATH, HOME: root, GIT_CONFIG_NOSYSTEM: "1" };
  const run = (cwd, file, ...args) => execFileSync(file, args, { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const me = ["-c", "user.name=Me", "-c", "user.email=me@me.example"];
  const put = (where, name, text) => (mkdirSync(join(where, "days"), { recursive: true }), writeFileSync(join(where, name), text));
  run(root, "git", "init", "-q", "--bare", "-b", "main", "home.git");
  run(root, "git", "clone", "-q", join(root, "home.git"), "person");
  const person = join(root, "person");
  put(person, "days/world.json", "[1]\n");
  run(person, "git", "add", ".");
  run(person, "git", ...me, "commit", "-qm", "first");
  run(person, "git", "push", "-q", "origin", "HEAD:main");
  // The robot has a shallow copy and no name of its own, as on GitHub.
  run(root, "git", "clone", "-q", "--depth", "1", `file://${join(root, "home.git")}`, "robot");
  put(person, "days/world.json", "[2]\n");
  run(person, "git", ...me, "commit", "-qam", "second");
  run(person, "git", "push", "-q", "origin", "HEAD:main");
  put(join(root, "robot"), "days/world.json", "[3]\n");
  put(join(root, "robot"), "days/2026-12-30.json", "{}\n");
  assert.equal(run(join(root, "robot"), "bash", SAVE), "");
  assert.equal(run(root, "git", "--git-dir=home.git", "log", "--format=%s"), "News for 2026-12-30 [skip ci]\nsecond\nfirst\n");
  assert.equal(run(root, "git", "--git-dir=home.git", "show", "main:days/world.json"), "[3]\n");
});

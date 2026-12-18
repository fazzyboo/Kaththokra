#!/usr/bin/env node
/**
 * Launcher for the Applink skill's reference mock (scripts/mock-applink.mjs in the
 * hSenidMobileCPaaS/Applink-as-a-Skill repo), used by scripts/contract-test.ts.
 *
 * The skill is proprietary (its LICENSE allows installing and running it unmodified, not
 * copying it into this repo), so this file does not contain the mock. It runs the
 * installed copy, unmodified, from APPLINK_SKILL_DIR:
 *
 *   git clone https://github.com/hSenidMobileCPaaS/Applink-as-a-Skill.git <dir>
 *   APPLINK_SKILL_DIR=<dir> npm run contract-test
 *
 * Usage: node tools/mock-applink.mjs [port]   (or PORT=…; default 8089)
 * Exits 2 when the skill can't be found, so the caller can report a clear SKIP.
 */

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

const dir = process.env.APPLINK_SKILL_DIR ? resolve(process.env.APPLINK_SKILL_DIR) : "";
const mock = dir ? join(dir, "scripts", "mock-applink.mjs") : "";
if (!mock || !existsSync(mock)) {
  console.error(
    "mock-applink: set APPLINK_SKILL_DIR to a clone of https://github.com/hSenidMobileCPaaS/Applink-as-a-Skill" +
      (dir ? ` (no scripts/mock-applink.mjs under ${dir})` : ""),
  );
  process.exit(2);
}

const port = String(process.argv[2] ?? process.env.PORT ?? 8089);
const child = spawn(process.execPath, [mock, "--port", port], { cwd: dir, stdio: "inherit" });

const stop = (sig) => () => child.kill(sig);
process.on("SIGINT", stop("SIGINT"));
process.on("SIGTERM", stop("SIGTERM"));
child.on("exit", (code) => process.exit(code ?? 0));

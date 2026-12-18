#!/usr/bin/env node
/**
 * Runs the Applink skill's callback test script (scripts/test-callbacks.sh in
 * hSenidMobileCPaaS/Applink-as-a-Skill), unmodified, against our callback routes.
 *
 * The skill posts to its own suggested paths (/api/applink/sms/receive, …). Ours are
 * /api/callbacks/<type>/<CALLBACK_TOKEN>, so this starts a small local proxy that maps
 * each skill path to ours, adds the token, and forwards the request untouched.
 * The skill itself is not copied into this repo (its LICENSE forbids it).
 *
 *   APPLINK_SKILL_DIR=<clone> node tools/test-callbacks.mjs [base-url]
 *
 * base-url defaults to http://localhost:3000. CALLBACK_TOKEN and APPLINK_APP_ID come from
 * the environment, else from .env.local (the token is never printed). Needs bash.
 */

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import http from "node:http";
import { join, resolve } from "node:path";

const ROUTES = {
  "/api/applink/sms/receive": "sms-mo",
  "/api/applink/sms/report": "sms-dlr",
  "/api/applink/ussd/receive": "ussd",
  "/api/applink/subscription/notify": "subscription",
  "/api/applink/caas/charging-notification": "caas",
};

const target = (process.argv[2] ?? "http://localhost:3000").replace(/\/+$/, "");
if (!process.env.CALLBACK_TOKEN && existsSync(".env.local")) {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    /* fall through to the checks below */
  }
}
const token = process.env.CALLBACK_TOKEN || "dev";

const dir = process.env.APPLINK_SKILL_DIR ? resolve(process.env.APPLINK_SKILL_DIR) : "";
const script = dir ? join(dir, "scripts", "test-callbacks.sh") : "";
if (!script || !existsSync(script)) {
  console.error("test-callbacks: set APPLINK_SKILL_DIR to a clone of https://github.com/hSenidMobileCPaaS/Applink-as-a-Skill");
  process.exit(2);
}

const proxy = http.createServer((req, res) => {
  const type = ROUTES[(req.url ?? "").split("?")[0]];
  if (!type) {
    res.writeHead(404).end();
    return;
  }
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", async () => {
    try {
      const r = await fetch(`${target}/api/callbacks/${type}/${encodeURIComponent(token)}`, {
        method: req.method,
        headers: { "content-type": req.headers["content-type"] ?? "application/json" },
        body: Buffer.concat(chunks),
        signal: AbortSignal.timeout(15_000),
      });
      const body = Buffer.from(await r.arrayBuffer());
      res.writeHead(r.status, { "content-type": r.headers.get("content-type") ?? "application/json" }).end(body);
    } catch (err) {
      res.writeHead(502, { "content-type": "text/plain" }).end(`proxy: ${err.name}`);
    }
  });
});

proxy.listen(0, "127.0.0.1", () => {
  const { port } = proxy.address();
  console.log(`Proxy 127.0.0.1:${port} → ${target}/api/callbacks/<type>/<CALLBACK_TOKEN>`);
  const child = spawn("bash", [script, `http://127.0.0.1:${port}`], {
    stdio: "inherit",
    env: { ...process.env, APPLINK_APP_ID: process.env.APPLINK_APP_ID ?? "" },
  });
  child.on("exit", (code) => {
    proxy.close();
    process.exit(code ?? 1);
  });
});

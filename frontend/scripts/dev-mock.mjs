#!/usr/bin/env node
// Local-only UI preview: starts the mock API on loopback and runs `next dev` pointed at it.
// Production commands (`npm run build`, `npm start`, `npm run dev`) never load this file.

import net from "node:net";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { startMockServer } from "./mock-api-server.mjs";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(MODULE_DIR, "..");
const HOST = "127.0.0.1";

function parseWebPort(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    if ((argv[i] === "--port" || argv[i] === "-p") && argv[i + 1]) {
      return Number.parseInt(argv[i + 1], 10);
    }
  }
  const fromEnv = Number.parseInt(process.env.MOCK_WEB_PORT || "", 10);
  return Number.isFinite(fromEnv) && fromEnv > 0 ? fromEnv : 3000;
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once("error", () => resolve(false));
    tester.once("listening", () => tester.close(() => resolve(true)));
    tester.listen(port, HOST);
  });
}

async function findFreePort(preferred, attempts = 20) {
  for (let offset = 0; offset < attempts; offset += 1) {
    const candidate = preferred + offset;
    if (candidate > 65535) break;
    if (await isPortFree(candidate)) return candidate;
  }
  throw new Error(`No free port found near ${preferred}.`);
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    console.error("dev:mock is a local-only preview and refuses to run with NODE_ENV=production.");
    process.exit(1);
  }

  const requestedWebPort = parseWebPort(process.argv.slice(2));
  const requestedMockPort = Number.parseInt(process.env.MOCK_API_PORT || "4010", 10) || 4010;
  const mockPort = await findFreePort(requestedMockPort);
  const webPort = await findFreePort(requestedWebPort);

  const mock = await startMockServer({ port: mockPort, host: HOST });
  const mockUrl = `http://${HOST}:${mock.port}`;
  const nextBin = path.join(FRONTEND_DIR, "node_modules", "next", "dist", "bin", "next");

  const child = spawn(process.execPath, [nextBin, "dev", "--webpack", "-p", String(webPort)], {
    cwd: FRONTEND_DIR,
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_PUBLIC_API_URL: mockUrl,
      INTERNAL_API_URL: mockUrl,
      NEXT_PUBLIC_ENABLE_MOCKS: "true",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  });

  console.log("");
  console.log(`  Mock API:    ${mockUrl}  (loopback only, in-memory)`);
  console.log(`  Storefront:  http://localhost:${webPort}`);
  console.log("  Login (any password):");
  console.log("    Admin:     09120000000");
  console.log("    Customer:  any other 09xxxxxxxxx  (e.g. 09121111111)");
  console.log("");

  let shuttingDown = false;
  const shutdown = async (code) => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (!child.killed) child.kill();
    await mock.close().catch(() => {});
    process.exit(code);
  };

  child.on("exit", (code, signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    mock.close().finally(() => process.exit(code ?? (signal ? 0 : 1)));
  });
  process.on("SIGINT", () => {
    void shutdown(0);
  });
  process.on("SIGTERM", () => {
    void shutdown(0);
  });
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

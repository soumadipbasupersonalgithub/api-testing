/**
 * scripts/run-stage-ci-tests.mjs
 *
 * CI-compatible version of run-stage-mcp-tests.mjs.
 * Runs the SAME tests against the Stage API using plain HTTP
 * instead of the dkmaker-mcp-rest-api MCP server.
 *
 * Usage:  node scripts/run-stage-ci-tests.mjs
 * Output: Calls generate-excel-report-ci.mjs to produce the Excel report
 * Exit:   0 = all passed | 1 = one or more failed
 */

import http from "node:http";
import { generateExcelReport } from "./generate-excel-report-ci.mjs";

const BASE_URL = process.env.REST_BASE_URL || "http://localhost:4000";
const AUTH_TOKEN = "stage-bearer-token-abc123";
const AUTH_USER = "admin";
const AUTH_PASS = "stage-admin-pass";

let openBookId = "3";
let memberId = "1";
let jwt = "";

const results = [];
const skipped = [];
const runAt = new Date();

// ─── HTTP helper (replaces MCP test_request tool) ────────────────────────────
function request(method, endpoint, { headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(endpoint, BASE_URL);
    const payload = body ? JSON.stringify(body) : null;

    const options = {
      hostname: url.hostname,
      port: url.port || 80,
      path: url.pathname,
      method,
      headers: {
        Accept: "application/json",
        ...headers,
        ...(payload && {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
        }),
      },
    };

    const start = Date.now();

    const req = http.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        const duration = Date.now() - start;
        let parsed;
        try {
          parsed = JSON.parse(data);
        } catch {
          parsed = data;
        }
        resolve({ statusCode: res.statusCode, body: parsed, duration });
      });
    });

    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

// ─── Test runner (mirrors callTestRequest from MCP version) ──────────────────
function logSkip(category, name, reason, extra = {}) {
  skipped.push({ category, name, reason, ...extra });
  console.log(`[SKIP] ${name} — ${reason}`);
}

async function callTestRequest(category, name, args, expectedStatus) {
  try {
    const res = await request(args.method, args.endpoint, {
      headers: args.headers || {},
      body: args.body || null,
    });

    const status = res.statusCode;
    const ok = status === expectedStatus;

    results.push({
      category,
      name,
      method: args.method,
      endpoint: args.endpoint,
      expected: expectedStatus,
      actual: status,
      status: ok ? "PASS" : "FAIL",
      ok,
    });

    const mark = ok ? "PASS" : "FAIL";
    console.log(`[${mark}] ${name} -> ${status} (expected ${expectedStatus})`);

    if (!ok) {
      console.log(`       body: ${JSON.stringify(res.body)}`);
    }

    return { response: { statusCode: status, body: res.body } };
  } catch (err) {
    results.push({
      category,
      name,
      method: args.method,
      endpoint: args.endpoint,
      expected: expectedStatus,
      actual: "ERR",
      status: "FAIL",
      ok: false,
    });
    console.log(`[FAIL] ${name} -> ERROR: ${err.message}`);
    return { response: { statusCode: null, body: null } };
  }
}

function authHeaders(token) {
  return { Authorization: `Bearer ${token}` };
}

function jsonHeaders(token) {
  return {
    "Content-Type": "application/json",
    ...(token ? authHeaders(token) : {}),
  };
}

// ─── Test suite (IDENTICAL to run-stage-mcp-tests.mjs) ───────────────────────
async function main() {
  console.log("\n=== Stage API tests (CI mode — plain HTTP) ===\n");

  // ── No Auth ──────────────────────────────────────────────────────
  await callTestRequest("No Auth", "Root - App info", { method: "GET", endpoint: "/" }, 200);
  await callTestRequest("No Auth", "Health check", { method: "GET", endpoint: "/health" }, 200);
  await callTestRequest("No Auth", "List all books", { method: "GET", endpoint: "/api/books" }, 200);

  const createBook = await callTestRequest(
    "No Auth",
    "Create a book",
    {
      method: "POST",
      endpoint: "/api/books",
      headers: { "Content-Type": "application/json" },
      body: { title: "Node.js in Action", author: "Mike Cantelon", year: 2017 },
    },
    201
  );
  if (createBook.response?.body?.data?.id) {
    openBookId = String(createBook.response.body.data.id);
  }

  await callTestRequest(
    "No Auth",
    "Get one book (open id)",
    { method: "GET", endpoint: `/api/books/${openBookId}` },
    200
  );

  await callTestRequest(
    "No Auth",
    "Update a book (open id, PUT)",
    {
      method: "PUT",
      endpoint: `/api/books/${openBookId}`,
      headers: { "Content-Type": "application/json" },
      body: { title: "Node.js in Action (2e)", author: "Mike Cantelon", year: 2024 },
    },
    200
  );

  // CI version CAN do PATCH (unlike the MCP tool), but we keep it as SKIP
  // to match the MCP version's behavior and report format.
  logSkip("No Auth", "Patch a book (open id)", "Skipped to match MCP test parity", {
    method: "PATCH",
    endpoint: `/api/books/${openBookId}`,
  });

  await callTestRequest(
    "No Auth",
    "Delete a book (open id)",
    { method: "DELETE", endpoint: `/api/books/${openBookId}` },
    200
  );

  // ── Auth (static Bearer) ─────────────────────────────────────────
  await callTestRequest(
    "Auth",
    "List all members",
    { method: "GET", endpoint: "/api/members", headers: authHeaders(AUTH_TOKEN) },
    200
  );
  await callTestRequest(
    "Auth",
    "Get one member",
    { method: "GET", endpoint: `/api/members/${memberId}`, headers: authHeaders(AUTH_TOKEN) },
    200
  );

  const createMember = await callTestRequest(
    "Auth",
    "Create a member",
    {
      method: "POST",
      endpoint: "/api/members",
      headers: jsonHeaders(AUTH_TOKEN),
      body: { name: "Grace Hopper", email: "grace@example.com" },
    },
    201
  );
  if (createMember.response?.body?.data?.id) {
    memberId = String(createMember.response.body.data.id);
  }

  await callTestRequest(
    "Auth",
    "Update a member (PUT)",
    {
      method: "PUT",
      endpoint: `/api/members/${memberId}`,
      headers: jsonHeaders(AUTH_TOKEN),
      body: { name: "Ada Lovelace", email: "ada@new.com", active: false },
    },
    200
  );

  logSkip("Auth", "Patch a member", "Skipped to match MCP test parity", {
    method: "PATCH",
    endpoint: `/api/members/${memberId}`,
  });

  await callTestRequest(
    "Auth",
    "Delete a member",
    { method: "DELETE", endpoint: `/api/members/${memberId}`, headers: authHeaders(AUTH_TOKEN) },
    200
  );

  await callTestRequest(
    "Auth",
    "(Negative) List members - no token",
    { method: "GET", endpoint: "/api/members" },
    401
  );

  // ── JWT-auth ─────────────────────────────────────────────────────
  const login = await callTestRequest(
    "JWT-auth",
    "Login (get JWT)",
    {
      method: "POST",
      endpoint: "/api/auth/login",
      headers: { "Content-Type": "application/json" },
      body: { username: AUTH_USER, password: AUTH_PASS },
    },
    200
  );
  jwt = login.response?.body?.token || "";
  if (!jwt) {
    console.error("Login did not return a JWT token — JWT tests will fail");
  }

  await callTestRequest(
    "JWT-auth",
    "List books (authenticated - shows protected)",
    { method: "GET", endpoint: "/api/books", headers: authHeaders(jwt) },
    200
  );
  await callTestRequest(
    "JWT-auth",
    "Get protected book by id",
    { method: "GET", endpoint: "/api/books/1", headers: authHeaders(jwt) },
    200
  );
  await callTestRequest(
    "JWT-auth",
    "Replace protected book (PUT)",
    {
      method: "PUT",
      endpoint: "/api/books/1",
      headers: jsonHeaders(jwt),
      body: { title: "Clean Code 2e", author: "Robert C. Martin", year: 2024 },
    },
    200
  );

  logSkip("JWT-auth", "Patch protected book", "Skipped to match MCP test parity", {
    method: "PATCH",
    endpoint: "/api/books/1",
  });

  await callTestRequest(
    "JWT-auth",
    "Delete protected book",
    { method: "DELETE", endpoint: "/api/books/1", headers: authHeaders(jwt) },
    200
  );
  await callTestRequest(
    "JWT-auth",
    "(Negative) Protected book - no JWT",
    { method: "GET", endpoint: "/api/books/1" },
    401
  );
  await callTestRequest(
    "JWT-auth",
    "(Negative) Protected book - bad JWT",
    { method: "GET", endpoint: "/api/books/1", headers: authHeaders("not.a.real.jwt") },
    403
  );

  // ── Summary ──────────────────────────────────────────────────────
  const passed = results.filter((r) => r.status === "PASS").length;
  const failed = results.filter((r) => r.status === "FAIL").length;

  console.log(
    `\n=== Summary: ${passed} passed, ${failed} failed, ${skipped.length} skipped (${passed + failed + skipped.length} total) ===\n`
  );

  // ── Generate Excel report ────────────────────────────────────────
  console.log("Generating Excel report...\n");
  const report = await generateExcelReport({
    results,
    skipped,
    meta: {
      runAt,
      environment: "Stage",
      baseUrl: BASE_URL,
      runner: "CI (plain HTTP)",
      collection: "scripts/run-stage-ci-tests.mjs",
    },
  });

  console.log(`Report saved: ${report.filepath}`);
  console.log(`Pass rate: ${report.passRate} (${report.passed}/${report.total})\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Stage CI test run failed:", err.message);
  process.exit(1);
});

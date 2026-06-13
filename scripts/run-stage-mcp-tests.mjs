/**
 * Runs the Stage Postman collection against the local API using the
 * dkmaker-mcp-rest-api MCP server's test_request tool.
 *
 * Prerequisites:
 *   npm run start:stage   (http://localhost:4000)
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { generateExcelReport } from "./generate-excel-report.mjs";

const MCP_ENV = {
  ...process.env,
  REST_BASE_URL: "http://localhost:4000",
  REST_ENABLE_SSL_VERIFY: "false",
  HEADER_Accept: "application/json",
};

const AUTH_TOKEN = "stage-bearer-token-abc123";
const AUTH_USER = "admin";
const AUTH_PASS = "stage-admin-pass";

let openBookId = "3";
let memberId = "1";
let jwt = "";

const results = [];
const skipped = [];
const runAt = new Date();

function logSkip(category, name, reason, extra = {}) {
  skipped.push({ category, name, reason, ...extra });
  console.log(`[SKIP] ${name} — ${reason}`);
}

async function callTestRequest(client, category, name, args, expectedStatus) {
  const toolResult = await client.callTool({
    name: "test_request",
    arguments: args,
  });

  const text = toolResult.content?.find((c) => c.type === "text")?.text;
  if (!text) {
    throw new Error(`${name}: MCP tool returned no text content`);
  }

  const parsed = JSON.parse(text);
  const status = parsed.response?.statusCode;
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
    console.log(`       body: ${JSON.stringify(parsed.response?.body)}`);
  }

  return parsed;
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

async function main() {
  const transport = new StdioClientTransport({
    command: "npx",
    args: ["-y", "dkmaker-mcp-rest-api"],
    env: MCP_ENV,
  });

  const client = new Client({ name: "library-api-stage-tester", version: "1.0.0" });
  await client.connect(transport);

  console.log("\n=== Stage API tests via mcp-rest-api ===\n");

  // ── No Auth ──────────────────────────────────────────────────────
  await callTestRequest(client, "No Auth", "Root - App info", { method: "GET", endpoint: "/" }, 200);
  await callTestRequest(client, "No Auth", "Health check", { method: "GET", endpoint: "/health" }, 200);
  await callTestRequest(client, "No Auth", "List all books", { method: "GET", endpoint: "/api/books" }, 200);

  const createBook = await callTestRequest(
    client,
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
    client,
    "No Auth",
    "Get one book (open id)",
    { method: "GET", endpoint: `/api/books/${openBookId}` },
    200
  );

  await callTestRequest(
    client,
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

  logSkip("No Auth", "Patch a book (open id)", "PATCH not supported by dkmaker-mcp-rest-api", {
    method: "PATCH",
    endpoint: `/api/books/${openBookId}`,
  });

  await callTestRequest(
    client,
    "No Auth",
    "Delete a book (open id)",
    { method: "DELETE", endpoint: `/api/books/${openBookId}` },
    200
  );

  // ── Auth (static Bearer) ─────────────────────────────────────────
  await callTestRequest(
    client,
    "Auth",
    "List all members",
    { method: "GET", endpoint: "/api/members", headers: authHeaders(AUTH_TOKEN) },
    200
  );
  await callTestRequest(
    client,
    "Auth",
    "Get one member",
    { method: "GET", endpoint: `/api/members/${memberId}`, headers: authHeaders(AUTH_TOKEN) },
    200
  );

  const createMember = await callTestRequest(
    client,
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
    client,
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

  logSkip("Auth", "Patch a member", "PATCH not supported by dkmaker-mcp-rest-api", {
    method: "PATCH",
    endpoint: `/api/members/${memberId}`,
  });

  await callTestRequest(
    client,
    "Auth",
    "Delete a member",
    { method: "DELETE", endpoint: `/api/members/${memberId}`, headers: authHeaders(AUTH_TOKEN) },
    200
  );

  await callTestRequest(
    client,
    "Auth",
    "(Negative) List members - no token",
    { method: "GET", endpoint: "/api/members" },
    401
  );

  // ── JWT-auth ─────────────────────────────────────────────────────
  const login = await callTestRequest(
    client,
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
    throw new Error("Login did not return a JWT token");
  }

  await callTestRequest(
    client,
    "JWT-auth",
    "List books (authenticated - shows protected)",
    { method: "GET", endpoint: "/api/books", headers: authHeaders(jwt) },
    200
  );
  await callTestRequest(
    client,
    "JWT-auth",
    "Get protected book by id",
    { method: "GET", endpoint: "/api/books/1", headers: authHeaders(jwt) },
    200
  );
  await callTestRequest(
    client,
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

  logSkip("JWT-auth", "Patch protected book", "PATCH not supported by dkmaker-mcp-rest-api", {
    method: "PATCH",
    endpoint: "/api/books/1",
  });

  await callTestRequest(
    client,
    "JWT-auth",
    "Delete protected book",
    { method: "DELETE", endpoint: "/api/books/1", headers: authHeaders(jwt) },
    200
  );
  await callTestRequest(
    client,
    "JWT-auth",
    "(Negative) Protected book - no JWT",
    { method: "GET", endpoint: "/api/books/1" },
    401
  );
  await callTestRequest(
    client,
    "JWT-auth",
    "(Negative) Protected book - bad JWT",
    { method: "GET", endpoint: "/api/books/1", headers: authHeaders("not.a.real.jwt") },
    403
  );

  await client.close();

  const passed = results.filter((r) => r.status === "PASS").length;
  const failed = results.filter((r) => r.status === "FAIL").length;

  console.log(`\n=== Summary: ${passed} passed, ${failed} failed, ${skipped.length} skipped (${passed + failed + skipped.length} total) ===\n`);

  console.log("Generating Excel report via excel MCP server...\n");
  const report = await generateExcelReport({
    results,
    skipped,
    meta: {
      runAt,
      environment: "Stage",
      baseUrl: MCP_ENV.REST_BASE_URL,
      runner: "mcp-rest-api (dkmaker-mcp-rest-api)",
      collection: "postman/Library-API.postman_collection.json",
    },
  });

  console.log(`Report saved: ${report.filepath}`);
  console.log(`Pass rate: ${report.passRate} (${report.passed}/${report.total})\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Stage MCP test run failed:", err.message);
  process.exit(1);
});

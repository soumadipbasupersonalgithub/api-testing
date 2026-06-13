// ── 1. Load the right .env file FIRST ──────────────────────────────
const loadEnv = require("./config");
loadEnv();

// ── 2. Imports ─────────────────────────────────────────────────────
const express = require("express");
const cors = require("cors");
const bookRoutes = require("./routes/books");
const memberRoutes = require("./routes/members");
const authRoutes = require("./routes/auth");

// ── 3. Create app ──────────────────────────────────────────────────
const app = express();

// ── 4. Middleware ──────────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// Simple request logger (more verbose in QA thanks to LOG_LEVEL)
app.use((req, res, next) => {
  if (process.env.LOG_LEVEL === "debug") {
    console.log(`[${process.env.NODE_ENV}] ${req.method} ${req.url}`);
  }
  next();
});

// ── 5. Routes ─────────────────────────────────────────────────────
app.get("/", (req, res) => {
  res.json({
    name: process.env.APP_NAME,
    env: process.env.NODE_ENV,
    status: "running",
  });
});

app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    env: process.env.NODE_ENV,
    uptime: process.uptime(),
  });
});

app.use("/api/auth", authRoutes); // POST /api/auth/login -> JWT (see JWT_README.md)
app.use("/api/books", bookRoutes); // books in PROTECTED_BOOK_IDS require JWT in Stage
app.use("/api/members", memberRoutes); // token-protected in Stage (see middleware/auth.js)

// ── 6. Start server ───────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
const server = app.listen(PORT, () => {
  console.log(`\n  ${process.env.APP_NAME}`);
  console.log(`  Running on http://localhost:${PORT}`);
  console.log(`  Health check: http://localhost:${PORT}/health\n`);
});

// Surface bind errors (e.g. EADDRINUSE) instead of silently exiting.
server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    const env = process.env.NODE_ENV || "unknown";
    console.error(
      `\n  ✖ Port ${PORT} is already in use. Another ${env} server is likely already running.`
    );
    console.error(`    Run \`npm run stop:${env}\` (or \`npm run stop:all\`) and try again.\n`);
  } else {
    console.error("\n  ✖ Failed to start server:", err);
  }
  process.exit(1);
});

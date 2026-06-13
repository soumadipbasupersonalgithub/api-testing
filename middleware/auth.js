// ── Token-based authorization middleware ───────────────────────────
// IMPORTANT: Auth is ONLY enforced when NODE_ENV=stage.
// In QA (and any other env) requests pass straight through so local
// development stays friction-free. This mirrors a common setup where a
// staging environment is locked down but the local/QA box is open.
//
// Expected request header:   Authorization: Bearer <token>
// The expected token comes from the AUTH_TOKEN env var (.env.stage).

function auth(req, res, next) {
  const env = process.env.NODE_ENV;

  // 1. Auth is only enforced in Stage — skip everywhere else.
  if (env !== "stage") {
    return next();
  }

  // 2. Misconfiguration guard: Stage MUST have a token configured.
  const expectedToken = process.env.AUTH_TOKEN;
  if (!expectedToken) {
    return res.status(500).json({
      env,
      error: "Server auth misconfigured: AUTH_TOKEN is not set in .env.stage",
    });
  }

  // 3. Parse the Authorization header — expect "Bearer <token>".
  const header = req.headers["authorization"] || "";
  const [scheme, token] = header.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({
      env,
      error: "Missing or malformed Authorization header. Use: Bearer <token>",
    });
  }

  // 4. Validate the token.
  if (token !== expectedToken) {
    return res.status(403).json({
      env,
      error: "Invalid token",
    });
  }

  // 5. Authenticated — carry on.
  next();
}

module.exports = auth;

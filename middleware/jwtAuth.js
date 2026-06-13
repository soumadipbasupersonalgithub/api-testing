// ── JWT bearer-token middleware for protected books ────────────────
// Enforcement rules:
//   - Only active when NODE_ENV === "stage". QA stays open.
//   - Applies only to books whose id is in PROTECTED_BOOK_IDS.
//   - Verifies the "Authorization: Bearer <jwt>" header against
//     JWT_SECRET. On success, attaches the decoded payload to req.user.

const jwt = require("jsonwebtoken");

function getProtectedIds() {
  return (process.env.PROTECTED_BOOK_IDS || "")
    .split(",")
    .map((s) => parseInt(s.trim(), 10))
    .filter((n) => !Number.isNaN(n));
}

function isProtectedId(id) {
  return getProtectedIds().includes(parseInt(id, 10));
}

// Pure helper — checks the Authorization header against JWT_SECRET.
// Returns { ok, payload } on success or { ok:false, status, error }.
function verifyBearerJwt(req) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return {
      ok: false,
      status: 500,
      error: "Server misconfigured: JWT_SECRET not set in .env.stage",
    };
  }

  const header = req.headers["authorization"] || "";
  const [scheme, token] = header.split(" ");

  if (scheme !== "Bearer" || !token) {
    return {
      ok: false,
      status: 401,
      error: "Missing or malformed Authorization header. Use: Bearer <jwt>",
    };
  }

  try {
    const payload = jwt.verify(token, secret);
    return { ok: true, payload };
  } catch (err) {
    return {
      ok: false,
      status: 403,
      error: `Invalid or expired token: ${err.message}`,
    };
  }
}

// Express middleware — call on routes that act on a single book by :id.
// Lets the request through if (a) env is not Stage, or (b) the targeted
// book id is not in the protected list. Otherwise requires a valid JWT.
function requireJwtForProtectedBook(req, res, next) {
  const env = process.env.NODE_ENV;
  if (env !== "stage") return next();

  if (!isProtectedId(req.params.id)) return next();

  const result = verifyBearerJwt(req);
  if (!result.ok) {
    return res.status(result.status).json({ env, error: result.error });
  }

  req.user = result.payload;
  next();
}

module.exports = {
  requireJwtForProtectedBook,
  verifyBearerJwt,
  getProtectedIds,
  isProtectedId,
};

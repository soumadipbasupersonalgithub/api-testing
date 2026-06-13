// ── Auth routes: issues JWTs for accessing protected books ─────────
// POST /api/auth/login  { username, password }  ->  { token, ... }
//
// Credentials are read from AUTH_USER / AUTH_PASS in .env.stage.
// Login works in any environment (so QA can also test issuance), but the
// issued JWT is only actually required by protected book routes in Stage.

const express = require("express");
const jwt = require("jsonwebtoken");
const router = express.Router();

router.post("/login", (req, res) => {
  const env = process.env.NODE_ENV;
  const { username, password } = req.body || {};

  if (!username || !password) {
    return res
      .status(400)
      .json({ env, error: "username and password are required" });
  }

  const expectedUser = process.env.AUTH_USER;
  const expectedPass = process.env.AUTH_PASS;
  if (!expectedUser || !expectedPass) {
    return res.status(500).json({
      env,
      error:
        "Server misconfigured: AUTH_USER / AUTH_PASS not set for this environment",
    });
  }

  if (username !== expectedUser || password !== expectedPass) {
    return res.status(401).json({ env, error: "Invalid credentials" });
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return res.status(500).json({
      env,
      error: "Server misconfigured: JWT_SECRET not set",
    });
  }

  const expiresIn = process.env.JWT_EXPIRES_IN || "1h";
  const token = jwt.sign(
    { sub: username, role: "admin" },
    secret,
    { expiresIn }
  );

  res.json({
    env,
    token_type: "Bearer",
    expires_in: expiresIn,
    token,
  });
});

module.exports = router;

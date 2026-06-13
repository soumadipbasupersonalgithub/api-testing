const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");

// ── Protect EVERY /api/members route with token auth ───────────────
// auth() only actually enforces the token when NODE_ENV=stage; in QA it
// is a no-op (see middleware/auth.js). This is what makes /api/members a
// "token-protected in Stage" resource, in contrast to the open /api/books.
router.use(auth);

// ── In-memory "database" (replace with real DB later) ──────────────
let members = [
  { id: 1, name: "Ada Lovelace", email: "ada@example.com", active: true },
  { id: 2, name: "Alan Turing", email: "alan@example.com", active: true },
];
let nextId = 3;

// ── GET /api/members — Get all members ─────────────────────────────
router.get("/", (req, res) => {
  res.json({
    env: process.env.NODE_ENV,
    count: members.length,
    data: members,
  });
});

// ── GET /api/members/:id — Get a single member ─────────────────────
router.get("/:id", (req, res) => {
  const member = members.find((m) => m.id === parseInt(req.params.id));
  if (!member) return res.status(404).json({ error: "Member not found" });
  res.json({ env: process.env.NODE_ENV, data: member });
});

// ── POST /api/members — Add a new member ───────────────────────────
router.post("/", (req, res) => {
  const { name, email, active } = req.body;

  if (!name || !email) {
    return res.status(400).json({ error: "name and email are required" });
  }

  const newMember = {
    id: nextId++,
    name,
    email,
    active: active !== undefined ? active : true,
  };
  members.push(newMember);

  res.status(201).json({
    env: process.env.NODE_ENV,
    message: "Member added successfully",
    data: newMember,
  });
});

// ── PUT /api/members/:id — Update a member (full replace) ───────────
router.put("/:id", (req, res) => {
  const index = members.findIndex((m) => m.id === parseInt(req.params.id));
  if (index === -1) return res.status(404).json({ error: "Member not found" });

  const { name, email, active } = req.body;
  if (!name || !email) {
    return res.status(400).json({ error: "name and email are required" });
  }

  members[index] = {
    id: members[index].id,
    name,
    email,
    active: active !== undefined ? active : true,
  };

  res.json({
    env: process.env.NODE_ENV,
    message: "Member updated successfully",
    data: members[index],
  });
});

// ── PATCH /api/members/:id — Partially update a member ──────────────
router.patch("/:id", (req, res) => {
  const member = members.find((m) => m.id === parseInt(req.params.id));
  if (!member) return res.status(404).json({ error: "Member not found" });

  const { name, email, active } = req.body;
  if (name) member.name = name;
  if (email) member.email = email;
  if (active !== undefined) member.active = active;

  res.json({
    env: process.env.NODE_ENV,
    message: "Member patched successfully",
    data: member,
  });
});

// ── DELETE /api/members/:id — Delete a member ──────────────────────
router.delete("/:id", (req, res) => {
  const index = members.findIndex((m) => m.id === parseInt(req.params.id));
  if (index === -1) return res.status(404).json({ error: "Member not found" });

  const deleted = members.splice(index, 1)[0];

  res.json({
    env: process.env.NODE_ENV,
    message: "Member deleted successfully",
    data: deleted,
  });
});

module.exports = router;

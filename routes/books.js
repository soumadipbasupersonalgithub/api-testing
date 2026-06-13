const express = require("express");
const router = express.Router();
const {
  requireJwtForProtectedBook,
  verifyBearerJwt,
  getProtectedIds,
  isProtectedId,
} = require("../middleware/jwtAuth");

// ── In-memory "database" (replace with real DB later) ──────────────
// Books with id 1 and 2 are marked as "protected" via the
// PROTECTED_BOOK_IDS env var in .env.stage. In the Stage environment a
// valid JWT (Bearer) is required to read or modify them; QA stays open.
let books = [
  { id: 1, title: "Clean Code", author: "Robert C. Martin", year: 2008 },
  { id: 2, title: "The Pragmatic Programmer", author: "Andy Hunt", year: 1999 },
];
let nextId = 3;

// ── GET /api/books — Get all books ─────────────────────────────────
// In Stage, protected books are hidden unless the caller presents a
// valid JWT. In QA, all books are returned.
router.get("/", (req, res) => {
  const env = process.env.NODE_ENV;
  let visible = books;
  let authenticated = false;

  if (env === "stage") {
    const result = verifyBearerJwt(req);
    authenticated = result.ok;
    if (!authenticated) {
      const protectedIds = getProtectedIds();
      visible = books.filter((b) => !protectedIds.includes(b.id));
    }
  }

  res.json({
    env,
    authenticated,
    count: visible.length,
    hidden_protected_count:
      env === "stage" && !authenticated
        ? books.length - visible.length
        : 0,
    data: visible,
  });
});

// ── GET /api/books/:id — Get a single book ─────────────────────────
router.get("/:id", requireJwtForProtectedBook, (req, res) => {
  const book = books.find((b) => b.id === parseInt(req.params.id));
  if (!book) return res.status(404).json({ error: "Book not found" });
  res.json({
    env: process.env.NODE_ENV,
    protected: isProtectedId(book.id),
    data: book,
  });
});

// ── POST /api/books — Add a new book ───────────────────────────────
router.post("/", (req, res) => {
  const { title, author, year } = req.body;

  if (!title || !author) {
    return res.status(400).json({ error: "title and author are required" });
  }

  const newBook = { id: nextId++, title, author, year: year || null };
  books.push(newBook);

  res.status(201).json({
    env: process.env.NODE_ENV,
    message: "Book added successfully",
    data: newBook,
  });
});

// ── PUT /api/books/:id — Update a book (full replace) ──────────────
router.put("/:id", requireJwtForProtectedBook, (req, res) => {
  const index = books.findIndex((b) => b.id === parseInt(req.params.id));
  if (index === -1) return res.status(404).json({ error: "Book not found" });

  const { title, author, year } = req.body;
  if (!title || !author) {
    return res.status(400).json({ error: "title and author are required" });
  }

  books[index] = { id: books[index].id, title, author, year: year || null };

  res.json({
    env: process.env.NODE_ENV,
    message: "Book updated successfully",
    data: books[index],
  });
});

// ── PATCH /api/books/:id — Partially update a book ─────────────────
router.patch("/:id", requireJwtForProtectedBook, (req, res) => {
  const book = books.find((b) => b.id === parseInt(req.params.id));
  if (!book) return res.status(404).json({ error: "Book not found" });

  const { title, author, year } = req.body;
  if (title) book.title = title;
  if (author) book.author = author;
  if (year) book.year = year;

  res.json({
    env: process.env.NODE_ENV,
    message: "Book patched successfully",
    data: book,
  });
});

// ── DELETE /api/books/:id — Delete a book ──────────────────────────
router.delete("/:id", requireJwtForProtectedBook, (req, res) => {
  const index = books.findIndex((b) => b.id === parseInt(req.params.id));
  if (index === -1) return res.status(404).json({ error: "Book not found" });

  const deleted = books.splice(index, 1)[0];

  res.json({
    env: process.env.NODE_ENV,
    message: "Book deleted successfully",
    data: deleted,
  });
});

module.exports = router;

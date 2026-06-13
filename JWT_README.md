# Books API — JWT Bearer Auth for Protected Books (Stage only)

This document covers the **JWT-protected books** feature on `/api/books`. A
configurable subset of books (by default **ids `1` and `2`**) can only be
read or modified in the **Stage** environment when the caller presents a
valid JWT Bearer token. QA stays completely open.

It complements the simpler static-token auth used by `/api/members`
(see [AUTH_README.md](AUTH_README.md)) by adding a real, signed,
expiring token flow with a `/login` endpoint.

---

## How it works

| Environment | `NODE_ENV` | Protected books require JWT? | Login endpoint |
| ----------- | ---------- | ---------------------------- | -------------- |
| QA          | `qa`       | **No** — all books are open  | Works, issues a token (useful for testing) |
| Stage       | `stage`    | **Yes**                      | Required to access protected books |

In Stage:

- A book whose `id` appears in `PROTECTED_BOOK_IDS` requires
  `Authorization: Bearer <jwt>` for `GET /api/books/:id`, `PUT`, `PATCH`,
  and `DELETE`.
- `GET /api/books` **hides** protected books from the list unless a valid
  JWT is presented. The response includes `authenticated` and
  `hidden_protected_count` so the caller knows what was filtered out.
- Non-protected books (e.g. anything you `POST`ed after start-up) remain
  open in Stage — same behavior as before.

In QA, none of this is enforced — the middleware short-circuits as soon
as it sees `NODE_ENV !== "stage"`.

### Status codes returned by the JWT layer (Stage, protected book only)

| Status | When |
| ------ | ---- |
| `401 Unauthorized` | Missing or malformed `Authorization` header |
| `403 Forbidden`    | JWT present but invalid, tampered with, or expired |
| `500`              | Server misconfigured — `JWT_SECRET` not set in `.env.stage` |

---

## Configuration (`.env.stage`)

```
JWT_SECRET=stage-jwt-super-secret-change-me
JWT_EXPIRES_IN=1h
PROTECTED_BOOK_IDS=1,2

# Demo credentials accepted by POST /api/auth/login
AUTH_USER=admin
AUTH_PASS=stage-admin-pass
```

| Variable             | Purpose |
| -------------------- | ------- |
| `JWT_SECRET`         | HMAC secret used to sign and verify tokens. **Change in real deployments.** |
| `JWT_EXPIRES_IN`     | Token lifetime, in `jsonwebtoken` format (e.g. `15m`, `1h`, `7d`). |
| `PROTECTED_BOOK_IDS` | Comma-separated list of book ids that require a JWT in Stage. |
| `AUTH_USER`          | Username accepted by `/api/auth/login`. |
| `AUTH_PASS`          | Password accepted by `/api/auth/login`. |

> Want to protect a different set of books? Edit `PROTECTED_BOOK_IDS` and
> restart Stage. Example: `PROTECTED_BOOK_IDS=1,2,5`.

---

## Endpoints

### Auth

| Method | Path              | Auth | Description                         |
| ------ | ----------------- | ---- | ----------------------------------- |
| `POST` | `/api/auth/login` | None | Exchange `{username, password}` for a JWT |

**Request body:**

```json
{ "username": "admin", "password": "stage-admin-pass" }
```

**Success response (200):**

```json
{
  "env": "stage",
  "token_type": "Bearer",
  "expires_in": "1h",
  "token": "<jwt>"
}
```

### Books (auth requirements)

| Method   | Path              | Stage auth                              |
| -------- | ----------------- | --------------------------------------- |
| `GET`    | `/api/books`      | None (protected books hidden if no JWT) |
| `GET`    | `/api/books/:id`  | JWT required **only if id is protected** |
| `POST`   | `/api/books`      | None                                    |
| `PUT`    | `/api/books/:id`  | JWT required **only if id is protected** |
| `PATCH`  | `/api/books/:id`  | JWT required **only if id is protected** |
| `DELETE` | `/api/books/:id`  | JWT required **only if id is protected** |

Default protected ids: **`1`** and **`2`** (the seeded books).

---

## Quick start — Stage

```powershell
# 1. Start Stage
npm run start:stage    # http://localhost:4000
```

### 2. Get a JWT

PowerShell:

```powershell
$login = Invoke-RestMethod http://localhost:4000/api/auth/login -Method Post `
  -ContentType "application/json" `
  -Body '{ "username": "admin", "password": "stage-admin-pass" }'
$jwt = $login.token
$headers = @{ Authorization = "Bearer $jwt" }
```

curl:

```bash
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{ "username": "admin", "password": "stage-admin-pass" }'
# copy the "token" value
```

### 3. Use the JWT

```powershell
# List all books (now includes the 2 protected ones)
Invoke-RestMethod http://localhost:4000/api/books -Headers $headers

# Fetch protected book 1
Invoke-RestMethod http://localhost:4000/api/books/1 -Headers $headers

# Patch protected book 2
Invoke-RestMethod http://localhost:4000/api/books/2 -Method Patch -Headers $headers `
  -ContentType "application/json" `
  -Body '{ "year": 2024 }'
```

### What happens without a JWT in Stage

```powershell
# List: protected books are silently hidden
Invoke-RestMethod http://localhost:4000/api/books
# -> { env: "stage", authenticated: false, hidden_protected_count: 2, data: [ ...non-protected only... ] }

# Single fetch of a protected book: 401
Invoke-RestMethod http://localhost:4000/api/books/1
# -> 401 { env: "stage", error: "Missing or malformed Authorization header. Use: Bearer <jwt>" }
```

With an invalid / expired JWT:

```powershell
$bad = @{ Authorization = "Bearer not.a.real.jwt" }
Invoke-RestMethod http://localhost:4000/api/books/1 -Headers $bad
# -> 403 { env: "stage", error: "Invalid or expired token: jwt malformed" }
```

> Note: `Invoke-RestMethod` throws on non-2xx responses. Wrap with
> `try { ... } catch { $_.ErrorDetails.Message }` to inspect the body.

---

## curl examples — Stage

```bash
# 1. Login → JWT
TOKEN=$(curl -s -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{ "username": "admin", "password": "stage-admin-pass" }' \
  | jq -r .token)

# 2. List all books (protected ones visible because of token)
curl http://localhost:4000/api/books \
  -H "Authorization: Bearer $TOKEN"

# 3. Read protected book 1
curl http://localhost:4000/api/books/1 \
  -H "Authorization: Bearer $TOKEN"

# 4. Update protected book 2 (PATCH)
curl -X PATCH http://localhost:4000/api/books/2 \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "year": 2024 }'

# 5. Delete protected book 1
curl -X DELETE http://localhost:4000/api/books/1 \
  -H "Authorization: Bearer $TOKEN"
```

Without the header on a protected id you will get `401`; with a bad
token, `403`.

---

## Postman walkthrough — Stage

### Step 1 — Get a token

1. **Method:** `POST`
2. **URL:** `http://localhost:4000/api/auth/login`
3. **Headers:** `Content-Type: application/json`
4. **Body** → **raw** → **JSON**:

   ```json
   { "username": "admin", "password": "stage-admin-pass" }
   ```

5. **Send** → copy the `token` value from the response.

### Step 2 — Save the token as a Postman variable (recommended)

In the **Tests** tab of the login request, paste:

```javascript
const data = pm.response.json();
pm.collectionVariables.set("jwt", data.token);
```

Then any request in the collection can refer to `{{jwt}}`.

### Step 3 — Set collection auth

On the collection → **Authorization** tab:

- **Type:** `Bearer Token`
- **Token:** `{{jwt}}`

Every request in the collection will now send
`Authorization: Bearer <jwt>` automatically.

### Step 4 — Call the protected book endpoints

| Method   | URL                                      | Body                                    |
| -------- | ---------------------------------------- | --------------------------------------- |
| `GET`    | `http://localhost:4000/api/books`        | —                                       |
| `GET`    | `http://localhost:4000/api/books/1`      | —                                       |
| `PUT`    | `http://localhost:4000/api/books/1`      | `{ "title": "Clean Code 2e", "author": "Robert C. Martin", "year": 2024 }` |
| `PATCH`  | `http://localhost:4000/api/books/2`      | `{ "year": 2024 }`                      |
| `DELETE` | `http://localhost:4000/api/books/1`      | —                                       |

Each request will succeed when the collection-level Bearer token is set,
and return `401` / `403` otherwise.

### Step 5 — Negative tests in Postman

- Set **Authorization** → `No Auth` and call `GET /api/books/1` → **401**.
- Set **Authorization** → `Bearer Token` with `not.a.real.jwt` → **403**.
- Call `GET /api/books` with no auth → 200, but protected books are
  missing and `hidden_protected_count` will be > 0.

---

## QA behaviour (sanity check)

Everything above also works against QA on port `3000`, **except** auth is
not enforced:

```powershell
# QA — no header needed, both protected and non-protected books visible
Invoke-RestMethod http://localhost:3000/api/books
Invoke-RestMethod http://localhost:3000/api/books/1
```

The login endpoint still works in QA (so you can experiment with token
issuance), but the JWT it returns is not required by anything in QA.

---

## Files in this feature

| File | Purpose |
| ---- | ------- |
| [middleware/jwtAuth.js](middleware/jwtAuth.js) | JWT verification, Stage-only enforcement, protected-id helpers |
| [routes/auth.js](routes/auth.js)               | `POST /api/auth/login` — issues signed JWTs |
| [routes/books.js](routes/books.js)             | Books CRUD; protected ids gated by `requireJwtForProtectedBook` |
| [.env.stage](.env.stage)                       | Defines `JWT_SECRET`, `JWT_EXPIRES_IN`, `PROTECTED_BOOK_IDS`, `AUTH_USER`, `AUTH_PASS` |
| [server.js](server.js)                         | Mounts `app.use("/api/auth", authRoutes)` |

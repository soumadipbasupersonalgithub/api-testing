# Members API — Token-Based Authorization (Stage only)

This document covers the **`/api/members`** resource and its token-based
authorization, which is **enforced only in the Stage environment**.

It complements the existing open `/api/books` resource — same CRUD shape, but
locked down in Stage. Use it to test how clients behave against a protected
staging environment while keeping local/QA development friction-free.

---

## How the auth works

Authorization lives in [middleware/auth.js](middleware/auth.js) and is wired
onto every `/api/members` route via `router.use(auth)` in
[routes/members.js](routes/members.js).

| Environment | `NODE_ENV` | Auth enforced? | Token needed? |
| ----------- | ---------- | -------------- | ------------- |
| QA          | `qa`       | **No**         | No            |
| Stage       | `stage`    | **Yes**        | Yes           |

- The middleware checks `process.env.NODE_ENV`. If it is **not** `stage`, the
  request passes straight through (no token required).
- In **Stage**, the client must send the header:

  ```
  Authorization: Bearer <token>
  ```

- The expected token comes from the `AUTH_TOKEN` env var, defined in
  [.env.stage](.env.stage):

  ```
  AUTH_TOKEN=stage-bearer-token-abc123
  ```

### Status codes returned by the auth layer (Stage only)

| Status | When |
| ------ | ---- |
| `401 Unauthorized` | Missing or malformed `Authorization` header |
| `403 Forbidden`    | Header present but token does not match `AUTH_TOKEN` |
| `500`              | Server misconfigured — `AUTH_TOKEN` not set in `.env.stage` |

---

## Running the server

```powershell
# QA  → http://localhost:3000  (members open, no token)
npm run start:qa

# Stage → http://localhost:4000  (members require a Bearer token)
npm run start:stage
```

---

## Endpoints

All endpoints are under `/api/members`. Response bodies always include the
current `env` so you can confirm which environment answered.

| Method   | Path               | Description                  |
| -------- | ------------------ | ---------------------------- |
| `GET`    | `/api/members`     | List all members             |
| `GET`    | `/api/members/:id` | Get a single member          |
| `POST`   | `/api/members`     | Create a member              |
| `PUT`    | `/api/members/:id` | Replace a member (full)      |
| `PATCH`  | `/api/members/:id` | Update a member (partial)    |
| `DELETE` | `/api/members/:id` | Delete a member              |

### Member shape

```json
{ "id": 1, "name": "Ada Lovelace", "email": "ada@example.com", "active": true }
```

`name` and `email` are required on `POST` and `PUT`. `active` defaults to `true`.

---

## Examples — QA (no token required, port 3000)

PowerShell:

```powershell
# List members
Invoke-RestMethod http://localhost:3000/api/members

# Create a member
Invoke-RestMethod http://localhost:3000/api/members -Method Post `
  -ContentType "application/json" `
  -Body '{ "name": "Grace Hopper", "email": "grace@example.com" }'
```

curl:

```bash
curl http://localhost:3000/api/members
```

---

## Examples — Stage (token required, port 4000)

Set the token once, then reuse it.

PowerShell:

```powershell
$headers = @{ Authorization = "Bearer stage-bearer-token-abc123" }

# GET all
Invoke-RestMethod http://localhost:4000/api/members -Headers $headers

# POST (create)
Invoke-RestMethod http://localhost:4000/api/members -Method Post -Headers $headers `
  -ContentType "application/json" `
  -Body '{ "name": "Grace Hopper", "email": "grace@example.com" }'

# PUT (full replace)
Invoke-RestMethod http://localhost:4000/api/members/1 -Method Put -Headers $headers `
  -ContentType "application/json" `
  -Body '{ "name": "Ada Lovelace", "email": "ada@new.com", "active": false }'

# PATCH (partial update)
Invoke-RestMethod http://localhost:4000/api/members/1 -Method Patch -Headers $headers `
  -ContentType "application/json" `
  -Body '{ "active": true }'

# DELETE
Invoke-RestMethod http://localhost:4000/api/members/2 -Method Delete -Headers $headers
```

curl:

```bash
# GET all
curl http://localhost:4000/api/members \
  -H "Authorization: Bearer stage-bearer-token-abc123"

# POST
curl -X POST http://localhost:4000/api/members \
  -H "Authorization: Bearer stage-bearer-token-abc123" \
  -H "Content-Type: application/json" \
  -d '{ "name": "Grace Hopper", "email": "grace@example.com" }'

# PUT
curl -X PUT http://localhost:4000/api/members/1 \
  -H "Authorization: Bearer stage-bearer-token-abc123" \
  -H "Content-Type: application/json" \
  -d '{ "name": "Ada Lovelace", "email": "ada@new.com", "active": false }'

# PATCH
curl -X PATCH http://localhost:4000/api/members/1 \
  -H "Authorization: Bearer stage-bearer-token-abc123" \
  -H "Content-Type: application/json" \
  -d '{ "active": true }'

# DELETE
curl -X DELETE http://localhost:4000/api/members/2 \
  -H "Authorization: Bearer stage-bearer-token-abc123"
```

### What happens without a valid token in Stage

```powershell
# No header → 401
Invoke-RestMethod http://localhost:4000/api/members
# → 401 { "env": "stage", "error": "Missing or malformed Authorization header. Use: Bearer <token>" }

# Wrong token → 403
Invoke-RestMethod http://localhost:4000/api/members -Headers @{ Authorization = "Bearer nope" }
# → 403 { "env": "stage", "error": "Invalid token" }
```

> Note: `Invoke-RestMethod` throws on non-2xx responses. To inspect the body of
> a 401/403, wrap the call in `try { ... } catch { $_.ErrorDetails.Message }`.

---

## Files in this feature

| File | Purpose |
| ---- | ------- |
| [middleware/auth.js](middleware/auth.js) | Bearer-token check, enforced only when `NODE_ENV=stage` |
| [routes/members.js](routes/members.js)   | `/api/members` CRUD router, protected by the auth middleware |
| [.env.stage](.env.stage)                 | Defines `AUTH_TOKEN` (the valid Stage token) |
| [server.js](server.js)                   | Mounts `app.use("/api/members", memberRoutes)` |

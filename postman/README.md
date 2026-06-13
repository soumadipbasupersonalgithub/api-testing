# Library API — Postman Collection

This folder contains a ready-to-import Postman setup for the Library API.

```
postman/
├── Library-API.postman_collection.json   ← The collection (3 folders)
├── QA.postman_environment.json           ← QA env (http://localhost:3000)
├── Stage.postman_environment.json        ← Stage env (http://localhost:4000)
└── README.md                             ← This file
```

---

## What's inside the collection

The collection is organized into **three folders**:

| Folder       | Auth type                | Endpoints |
| ------------ | ------------------------ | --------- |
| **No Auth**  | None                     | `/`, `/health`, public book CRUD |
| **Auth**     | Static **Bearer Token**  | `/api/members` CRUD (uses `{{authToken}}`) |
| **JWT-auth** | **JWT Bearer**           | `/api/auth/login` + protected book CRUD (uses `{{jwt}}`) |

Folder-level auth is configured so individual requests don't need to repeat it. Negative-test requests override auth to `No Auth` or a bad token where needed.

---

## Variables

These come from the environment files and are referenced as `{{var}}` inside requests:

| Variable          | QA value                      | Stage value                         | Notes |
| ----------------- | ----------------------------- | ----------------------------------- | ----- |
| `baseUrl`         | `http://localhost:3000`       | `http://localhost:4000`             | Root URL |
| `authUser`        | `admin`                       | `admin`                             | Login username |
| `authPass`        | `stage-admin-pass`            | `stage-admin-pass`                  | Login password |
| `authToken`       | *(empty)*                     | `stage-bearer-token-abc123`         | Static Bearer for `/api/members` |
| `jwt`             | *(empty — populated by login)* | *(empty — populated by login)*     | Captured automatically from Login |
| `protectedBookId` | `1`                           | `1`                                 | Book id requiring JWT in Stage |
| `openBookId`      | `3`                           | `3`                                 | Auto-updated by "Create a book" |
| `memberId`        | `1`                           | `1`                                 | Auto-updated by "Create a member" |

---

## One-time import (Postman desktop)

1. Open Postman → **File → Import** (or the **Import** button).
2. Drag in all three files from this folder:
   - `Library-API.postman_collection.json`
   - `QA.postman_environment.json`
   - `Stage.postman_environment.json`
3. In the **top-right environment selector**, pick **Library API - QA** or **Library API - Stage**.

That's it — every request inherits `{{baseUrl}}` and the right credentials from the selected environment.

---

## Recommended order for first run (Stage)

1. Start the Stage server in a terminal:
   ```powershell
   npm run start:stage
   ```
2. Select **Library API - Stage** in the env selector.
3. Open **JWT-auth → Login (get JWT)** → click **Send**.
   - The **Tests** tab automatically copies the returned `token` into `{{jwt}}`.
   - You'll see `Saved jwt = eyJhbGciOiJIUzI1...` in the Postman console.
4. Now open any request in the **JWT-auth** folder (e.g. **Get protected book by id**) and click **Send**.  
   The folder-level auth pulls `{{jwt}}` automatically.

You can verify by opening the **Headers (n)** tab on a sent request — Postman shows the `Authorization: Bearer <jwt>` header it actually sent.

---

## QA vs Stage — what changes

| Behavior                              | QA (port 3000) | Stage (port 4000) |
| ------------------------------------- | -------------- | ----------------- |
| `/api/books` public endpoints         | Open           | Open              |
| Books with id in `PROTECTED_BOOK_IDS` | Open           | Require JWT       |
| `/api/members` endpoints              | Open           | Require static Bearer |
| `/api/auth/login`                     | Issues a JWT (not enforced by any QA route) | Issues a JWT used to access protected books |

So the **same collection** can run against QA without any token at all, or against Stage with the configured tokens.

---

## Tips

- **Bearer Token vs JWT Bearer in Postman:** Use **Bearer Token** (not "JWT Bearer") for `{{jwt}}`. "JWT Bearer" actually **generates** a new JWT from a secret you provide — it does not transmit an existing one. The folder is preconfigured with **Bearer Token** for you.
- **Token expired?** The JWT lifetime is `JWT_EXPIRES_IN` (default `1h`). Re-run **Login** to refresh `{{jwt}}`.
- **Switching environments mid-session:** The captured `{{jwt}}` is per-environment, so a token captured in QA does not leak into Stage and vice versa.
- **Clearing state:** To start fresh, in Postman click the env name → trash the `jwt` value, or re-run **Login**.

---

## Companion docs

- [`../README.md`](../README.md) — project overview, start/stop scripts
- [`../AUTH_README.md`](../AUTH_README.md) — static Bearer token for `/api/members`
- [`../JWT_README.md`](../JWT_README.md) — JWT auth design, error codes, full reference

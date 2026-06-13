# Library API — Multi-Environment Setup

A simple CRUD API for managing books, built with **Node.js** and **Express**. It runs in **two environments** (QA and Stage) using separate config files — same codebase, different ports and settings.

## Quick Start

```bash
npm install
```

Then start the environment you need (see [Starting the Server](#starting-the-server) below).

---

## Architecture

This API follows a small, layered Express setup:

```
Client (browser, curl, Postman)
        │
        ▼
   server.js          ← Entry point: loads config, middleware, routes, starts HTTP server
        │
        ├── config.js        ← Reads ENV variable, loads matching .env.{env} file
        ├── middleware       ← CORS, JSON body parsing, optional debug request logging
        └── routes/books.js  ← Book CRUD handlers mounted at /api/books
                │
                ▼
         In-memory array     ← Sample data store (replace with a real DB later)
```

### How it works

1. **Environment loading (`config.js`)**  
   Before anything else runs, `config.js` reads the `ENV` variable (e.g. `qa` or `stage`) and loads the matching file (`.env.qa` or `.env.stage`) via `dotenv`. That file sets `PORT`, `NODE_ENV`, `APP_NAME`, `LOG_LEVEL`, and other settings. If `ENV` is not set, it defaults to **QA**.

2. **App bootstrap (`server.js`)**  
   Express is created and configured with:
   - **CORS** — allows cross-origin requests
   - **`express.json()`** — parses JSON request bodies
   - **Request logger** — logs each request when `LOG_LEVEL=debug` (QA only)

3. **Built-in routes (`server.js`)**  
   - `GET /` — returns app name, environment, and status  
   - `GET /health` — health check with uptime

4. **Book routes (`routes/books.js`)**  
   An Express `Router` handles all book CRUD operations. Data is stored in an **in-memory JavaScript array** (seeded with two sample books). Each response includes the current `env` so you can confirm which environment handled the request.

5. **Multi-environment model**  
   QA and Stage are the **same application** with different `.env` files. You choose the environment at startup — no code changes required.

| Setting    | QA (`.env.qa`)   | Stage (`.env.stage`) |
|------------|------------------|----------------------|
| Port       | 3000             | 4000                 |
| Log level  | debug            | info                 |
| App name   | Library API - QA | Library API - Stage  |

Both environments can run **at the same time** on different ports.

---

## Starting the Server

### All platforms (recommended)

Uses [`cross-env`](https://www.npmjs.com/package/cross-env) so the same npm scripts work on **Windows, macOS, and Linux**:

```bash
# QA  (port 3000, debug logging)
npm run start:qa

# Stage  (port 4000, info logging)
npm run start:stage
```

### Windows (PowerShell) — direct commands

Alternative if you prefer not to use npm scripts:

```powershell
# QA  (port 3000)
$env:ENV="qa"; node server.js

# Stage  (port 4000)
$env:ENV="stage"; node server.js
```

### Windows (Command Prompt)

```cmd
set ENV=qa && node server.js
set ENV=stage && node server.js
```

### macOS / Linux — direct commands

```bash
ENV=qa node server.js
ENV=stage node server.js
```

> **Note:** Running `node server.js` with no `ENV` set also starts **QA** (the default in `config.js`).

---

## Stopping the Server

### If running in a terminal (all platforms)

Press **`Ctrl + C`** in the terminal where the server is running.

### Windows (recommended)

Use the npm stop scripts (same PowerShell logic as below, wired in `package.json`):

```bash
npm run stop:qa      # stop QA  (port 3000)
npm run stop:stage   # stop Stage (port 4000)
npm run stop:all     # stop both
```

### Windows (PowerShell) — stop by port

If the server is running in the background or you closed the terminal, use `-State Listen` so only the active server process is targeted (avoids stale connections):

```powershell
# Stop QA server (port 3000)
Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue |
  Select-Object -ExpandProperty OwningProcess -Unique |
  ForEach-Object { Stop-Process -Id $_ -Force }

# Stop Stage server (port 4000)
Get-NetTCPConnection -LocalPort 4000 -State Listen -ErrorAction SilentlyContinue |
  Select-Object -ExpandProperty OwningProcess -Unique |
  ForEach-Object { Stop-Process -Id $_ -Force }

# Stop both QA and Stage in one go
3000, 4000 | ForEach-Object {
  Get-NetTCPConnection -LocalPort $_ -State Listen -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique |
    ForEach-Object { Stop-Process -Id $_ -Force }
}
```

### macOS / Linux — stop by port

```bash
# Stop QA server (port 3000)
lsof -ti :3000 | xargs kill

# Stop Stage server (port 4000)
lsof -ti :4000 | xargs kill
```

---

## Project Structure

```
library-api/
├── .env.qa          ← QA config (port 3000, debug logging)
├── .env.stage       ← Stage config (port 4000, info logging)
├── config.js        ← Loads the right .env file based on ENV variable
├── server.js        ← Express app entry point
├── routes/
│   └── books.js     ← All book CRUD endpoints
└── package.json     ← npm scripts: start:qa, start:stage, stop:qa, stop:stage, stop:all
```

---

## API Endpoints

| Method   | URL              | Description         |
|----------|------------------|---------------------|
| GET      | `/`              | App info            |
| GET      | `/health`        | Health check        |
| GET      | `/api/books`     | Get all books       |
| GET      | `/api/books/:id` | Get one book        |
| POST     | `/api/books`     | Add a book          |
| PUT      | `/api/books/:id` | Replace a book      |
| PATCH    | `/api/books/:id` | Partial update      |
| DELETE   | `/api/books/:id` | Delete a book       |

---

## Example cURL Commands

Use port **3000** for QA or **4000** for Stage.

```bash
# Get all books (QA)
curl http://localhost:3000/api/books

# Add a book
curl -X POST http://localhost:3000/api/books \
  -H "Content-Type: application/json" \
  -d '{"title": "Node.js in Action", "author": "Mike Cantelon", "year": 2017}'

# Update a book
curl -X PUT http://localhost:3000/api/books/1 \
  -H "Content-Type: application/json" \
  -d '{"title": "Clean Code 2e", "author": "Robert C. Martin", "year": 2024}'

# Partial update
curl -X PATCH http://localhost:3000/api/books/1 \
  -H "Content-Type: application/json" \
  -d '{"year": 2025}'

# Delete a book
curl -X DELETE http://localhost:3000/api/books/1
```

---

## Adding More Environments

1. Create `.env.production` (or any name)
2. Start with:
   - All platforms: add `"start:prod": "cross-env ENV=production node server.js"` to `package.json`, then `npm run start:prod`
   - Windows PowerShell: `$env:ENV="production"; node server.js`
   - macOS/Linux: `ENV=production node server.js`

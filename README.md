# Syncode 2.0

A real-time collaborative coding platform: write code together in a shared editor, run it in many languages, chat, and sketch ideas on a shared whiteboard.

Syncode 2.0 turns the original single Express server into **three independent microservices** (authentication, collaboration and code execution) behind **one Node.js gateway** (Express), with **Redis** for shared rate limits and a simple **BullMQ** email queue. It also adds **two-step sign-in (email + password or Google, each confirmed with an emailed code) plus passwordless email codes**, a **minimalist Tailwind UI**, and a full **Docker Compose** setup.

---

## Table of contents

- [Features](#features)
- [Architecture](#architecture)
- [Technology stack](#technology-stack)
- [Folder structure](#folder-structure)
- [Quick start with Docker](#quick-start-with-docker)
- [Environment variables](#environment-variables)
- [Email (SMTP) setup](#email-smtp-setup)
- [Google sign-in setup](#google-sign-in-setup)
- [Code execution setup (onlinecompiler.io)](#code-execution-setup-onlinecompilerio)
- [Local development (without Docker)](#local-development-without-docker)
- [API documentation](#api-documentation)
- [Socket.IO events](#socketio-events)
- [Database design](#database-design)
- [Security](#security)
- [Limitations](#limitations)

---

## Features

**Authentication** (every sign-in is confirmed with a code emailed to the user)
- **Email + password, then code**: passwords hashed with bcrypt; after the correct password a 6-digit code is emailed, and the session starts only after the code
- **Google, then code**: "Continue with Google" (verified on the server), then a code sent to that Google email
- **Email code only** (passwordless) is still available
- Forgot password / set a password with an emailed code (also from the profile page)
- One account per verified email: all methods resolve to the same user
- Session stored in a secure **HTTP-only cookie** (JWT), issued only after the code step
- Profile page: edit username and profile picture, see sign-in methods, set or change password, sign out

**Rooms and permissions**
- Create rooms with a readable, unique ID (e.g. `k7dm-x2pq-9hzt`)
- Public rooms (join with the room ID) and private rooms (invite link only)
- Shareable invite links; the owner can reset the link at any time
- Three roles: **Owner** (full control), **Editor** (edit code and whiteboard), **Viewer** (read-only, can chat)
- The owner can change roles, remove participants and delete the room; members can leave

**Real-time collaboration**
- Shared Monaco editor with live code and language sync
- **Auto-save** to MongoDB (1.5 s debounce) with a *Saving… / Saved* indicator
- **Version history**: automatic and manual snapshots (max 30 per room), preview and restore
- Group chat stored in MongoDB: latest 50 messages on join, "load earlier", unread counter, message deletion
- Shared tldraw whiteboard, saved to MongoDB and restored on rejoin
- **Run with Ctrl+Enter** (Cmd+Enter on Mac) from the editor or the input box; copy or clear the output with one click
- Comfortable reading: larger text and controls everywhere (15 px code and body text, 44 px buttons), and the room toolbar fits on phones
- Dashboard with room cards (colour tile, language, member pictures, last activity); click anywhere on a card to open the room
- Online presence with avatars, join/leave notifications, multi-tab aware
- Live cursors: see who is moving their cursor in the editor (coloured caret with the person's name, plus their selection)

**Code execution**
- A dedicated **execution service**: 18 languages run on **onlinecompiler.io** (the code never runs inside a Syncode service)
- Custom stdin, compile errors, runtime errors, time-limit detection, exit code and duration
- Per-user limits stored in Redis: 10 runs per minute and 2 at the same time, plus code (100 KB) and input (16 KB) size limits

---

## Architecture

```
                                BROWSER
                                   │
                     http://localhost:3000  (the only public port)
                                   │
                                   ▼
  ┌────────────────────────────────────────────────────────────────┐
  │  GATEWAY            (gateway/ · Node.js + Express)             │
  │   /               → website files (built from client/)         │
  │   /api/auth/*     → auth-service:5001                          │
  │   /api/execute    → execution-service:5003                     │
  │   /api/*          → collaboration-service:5002                 │
  │   /socket.io/*    → collaboration-service:5002  (WebSocket)    │
  └───────┬────────────────────────┬───────────────────────┬───────┘
          ▼                        ▼                       ▼
  ┌───────────────┐   ┌───────────────────────┐   ┌───────────────────┐
  │ AUTH SERVICE  │   │ COLLABORATION SERVICE │   │ EXECUTION SERVICE │
  │ Express       │   │ Express + Socket.IO   │   │ Express           │
  │ accounts      │   │ rooms & roles         │   │ validate code     │
  │ passwords     │   │ live editing, cursors │   │ run limits        │
  │ email codes   │   │ chat, whiteboard      │   │ call code runner  │
  │ Google login  │   │ history, auto-save    │   │ (no database)     │
  │ issues JWT    │   │                       │   │                   │
  └──┬─────────┬──┘   └──┬───────────────┬────┘   └───┬───────────┬───┘
     │     SMTP, Google  │               │            │           │
     ▼                   ▼               ▼            ▼           ▼
  ┌──────────────────────────┐   ┌─────────────────────────┐   onlinecompiler.io
  │ MONGODB  (permanent)     │   │ REDIS  (short-term)     │   (hosted code
  │  syncode_auth            │   │  rate-limit counters    │    runner, HTTPS)
  │  syncode_collab          │   │  email queue (BullMQ)   │
  └──────────────────────────┘   └─────────────────────────┘

  ──────── private Docker network: only the gateway is reachable from outside ────────
```

| Container | Folder | Job | Memory cap |
|---|---|---|---|
| `gateway` | `gateway/` + `client/` | Serves the website and routes every request to its service | 64 MB |
| `auth-service` | `services/auth-service/` | Accounts, passwords, emailed codes, Google sign-in, issues the JWT | 128 MB |
| `collaboration-service` | `services/collaboration-service/` | Rooms, roles, live editing, chat, whiteboard, history | 192 MB |
| `execution-service` | `services/execution-service/` | Checks and limits code runs, sends them to the code runner | 96 MB |
| `mongodb` | – | Users, codes, rooms, chat, versions, whiteboards | 512 MB |
| `redis` | – | Short-lived rate-limit counters and the email queue | 32 MB |

**How the services work together**

1. **One address.** The browser only talks to the gateway. Because the website and all APIs share one origin, the login cookie reaches every service automatically: no cookie-domain or CORS setup is needed, and deploying needs one domain.
2. **Trust through the JWT.** The auth service signs a JWT (`userId`, `username`, `email`, `profilePic`) after the emailed code is verified, and stores it in the HTTP-only cookie `syncode_token`. The collaboration and execution services verify it with the **same `JWT_SECRET`**. No service calls another one.
3. **Own data.** Each service has its own database or none: `syncode_auth` (auth), `syncode_collab` (collaboration), nothing (execution). The collaboration service keeps a copy of each member's name and picture, refreshed when they rejoin.
4. **Live editing.** Socket.IO connects through the gateway (WebSocket upgrade) to the collaboration service, which checks the JWT on connect and room membership on `join`.
5. **Running code.** `POST /api/execute` goes to the execution service: JWT check → input validation → per-user limits in Redis → onlinecompiler.io → one standard result format. User code never runs inside any Syncode service.

### How the gateway works

`gateway/server.js` is one short file (about 60 lines) using **Express** and **http-proxy-middleware**:

| Job | How |
|---|---|
| Routing | `/api/auth` → auth, `/api/execute` → execution, `/api` and `/socket.io` → collaboration (most specific first) |
| WebSockets | `ws: true` on the `/socket.io` proxy, plus `server.on("upgrade", ...)` |
| Real client IP | `xfwd: true` adds the visitor's address to `X-Forwarded-For`; the services trust exactly one proxy (`TRUST_PROXY=1`), so a forged header cannot get around the rate limits |
| Service down | `502` with a short JSON message |
| Website | `express.static`: `/assets/*` cached for a year, other pages loaded fresh, `index.html` for app pages such as `/room/...` |
| Compression | `compression()` gzips website files and JSON |
| Health | `/gateway-health` answers `ok` |

Request size limits are enforced by each service (`express.json` limits). The service addresses can be changed with `AUTH_SERVICE_URL`, `COLLABORATION_SERVICE_URL` and `EXECUTION_SERVICE_URL`.

### Why Redis, and how

Redis holds **counters that delete themselves** and the **email queue** (below). Permanent data stays in MongoDB.

| Limit | Service | Per | Rule | Redis key |
|---|---|---|---|---|
| Emailed-code requests (send-otp, register, forgot-password) | auth | IP | 10 / 15 min | `rl:auth:send-otp:<ip>` |
| Code checks | auth | IP | 30 / 15 min | `rl:auth:verify:<ip>` |
| Password sign-ins | auth | IP | 20 / 15 min | `rl:auth:login:<ip>` |
| Google sign-ins | auth | IP | 30 / 15 min | `rl:auth:google:<ip>` |
| All auth requests | auth | IP | 500 / 15 min | `rl:auth:general:<ip>` |
| All room requests | collaboration | IP | 1000 / 15 min | `rl:collab:general:<ip>` |
| Chat messages | collaboration | user (all tabs together) | 15 / 10 s | `rl:chat:<userId>` |
| Code runs | execution | user | 10 / min (`RUNS_PER_MINUTE`) | `rl:exec:run:<userId>` |
| Runs at the same time | execution | user | 2 (`MAX_CONCURRENT_RUNS`) | `exec:active:<userId>` |

- Each hit runs `INCR` and, on the first hit, sets the key's expiry, in **one atomic Lua script**. When the window ends the key deletes itself.
- Because the counts live in Redis, they are **shared by every copy of a service and survive restarts**, and the services themselves stay stateless.
- **Redis is never required.** If it is down or slow (over 500 ms), each service counts in memory instead, logs one warning, and reconnects automatically. Users see no errors.
- Redis runs with `maxmemory 16mb`, `noeviction` (what BullMQ needs) and no disk persistence. It uses about 5 MB.

### Email queue (BullMQ)

Sign-in code emails are sent in the background through a [BullMQ](https://docs.bullmq.io) queue in Redis:

```
send-otp ──► code saved in MongoDB ──► job added to the "emails" queue ──► 200 right away
                                              │
                                  worker inside auth-service (2 at a time) ──► SMTP
                                  failed? retried after 2 s and 4 s (3 tries)
```

| | Without a queue | With the queue |
|---|---|---|
| Sign-in waits for the email server | yes (1–3 s, more if SMTP is slow) | **no** (answers in about 20–70 ms) |
| Email server fails for a moment | the user sees an error | **retried automatically** |
| Email server keeps failing | error | logged after 3 tries, and the code is deleted so the user can press *Resend* at once |

- **Simple on purpose:** one queue, one job type, and the worker runs inside auth-service (no extra container). The code is in `services/auth-service/queue/`: `emailQueue.js` adds jobs, `emailWorker.js` sends them.
- **The code is never left in Redis:** each job is deleted as soon as it is sent or has failed.
- **Redis is still optional:** if Redis is down, the email is sent directly (as before) and `/health` shows `"emailQueue": "direct (Redis unavailable)"`.
- `/health` of auth-service shows the queue: `"emailQueue": {"waiting": 0, "sending": 0, "retrying": 0}`.
- On shutdown the worker finishes the emails it is sending (up to 10 s) before the service stops.

---

## Technology stack

| Layer | Technologies |
|---|---|
| Frontend | React 18, Vite 5, Tailwind CSS 3, Fontsource (bundled fonts), Lucide React, React Router 6, Axios, Socket.IO Client, Monaco Editor, tldraw 2 |
| Gateway | Node.js 20, Express 4, http-proxy-middleware, compression |
| Auth service | Node.js 20, Express 4, MongoDB + Mongoose 8, jsonwebtoken, Nodemailer, BullMQ (email queue), google-auth-library, express-rate-limit, helmet, ioredis |
| Collaboration service | Node.js 20, Express 4, Socket.IO 4, MongoDB + Mongoose 8, jsonwebtoken, express-rate-limit, helmet, ioredis |
| Execution service | Node.js 20, Express 4, jsonwebtoken, express-rate-limit, helmet, ioredis, onlinecompiler.io API |
| Infrastructure | Docker (multi-stage builds), Docker Compose, MongoDB 7, Redis 7 |

---

## Folder structure

```
syncode/
├── gateway/                         # Single entry point (Node.js + Express)
│   ├── server.js                    # routing, WebSocket proxy, website files (about 60 lines)
│   ├── package.json                 # express, http-proxy-middleware, compression
│   └── Dockerfile                   # builds client/ (stage 1), runs the gateway with the files (stage 2)
│
├── client/                          # React website (source only; built by gateway/Dockerfile)
│   ├── src/
│   │   ├── components/
│   │   │   ├── ui/                  # Button, Modal, Avatar, TextField, Spinner, ...
│   │   │   ├── dashboard/           # CreateRoomModal, RoomList
│   │   │   └── room/                # CodeEditor, Whiteboard, ChatPanel, IOPanel, HistoryModal, ...
│   │   ├── pages/                   # Login, Dashboard, Room, Profile, NotFound
│   │   ├── hooks/                   # useRunCode, useCountdown
│   │   ├── context/                 # AuthContext, ToastContext
│   │   ├── services/                # api.js (authApi, collabApi, executionApi), socket.js, monaco.js
│   │   ├── utils/                   # date formatting, clipboard
│   │   └── styles/                  # index.css (Tailwind)
│   ├── vite.config.js               # dev server forwards /api and /socket.io like the gateway
│   └── package.json
│
├── services/
│   ├── auth-service/
│   │   ├── config/                  # env.js, db.js
│   │   ├── controllers/             # auth.controller.js, user.controller.js
│   │   ├── models/                  # user.model.js, otp.model.js
│   │   ├── routes/                  # auth.routes.js
│   │   ├── middlewares/             # requireAuth.js, rateLimiters.js
│   │   ├── redis/                   # client.js (connection), rateLimitStore.js (counters, memory fallback)
│   │   ├── queue/                   # emailQueue.js (adds jobs), emailWorker.js (sends them), queueConfig.js
│   │   ├── utils/                   # otp.js, password.js, token.js, mailer.js, validators.js
│   │   ├── server.js
│   │   ├── Dockerfile
│   │   └── package.json
│   │
│   ├── collaboration-service/
│   │   ├── config/                  # env.js, db.js, constants.js
│   │   ├── controllers/             # room, content (messages/code/history)
│   │   ├── models/                  # room, message, codeSnapshot, whiteboardSnapshot
│   │   ├── routes/                  # room.routes.js
│   │   ├── socket/                  # index.js (Socket.IO auth + events, chat limit)
│   │   ├── middlewares/             # requireAuth.js, roomAccess.js, rateLimiters.js
│   │   ├── redis/                   # client.js, rateLimitStore.js (also used for the chat limit)
│   │   ├── services/                # roomState.service.js (auto-save)
│   │   ├── utils/                   # ids.js, token.js, validators.js
│   │   ├── server.js
│   │   ├── Dockerfile
│   │   └── package.json
│   │
│   └── execution-service/
│       ├── config/                  # env.js, languages.js (onlinecompiler.io compiler ids)
│       ├── controllers/             # execute.controller.js (validation + run)
│       ├── routes/                  # execute.routes.js
│       ├── middlewares/             # requireAuth.js, runLimits.js
│       ├── redis/                   # client.js, rateLimitStore.js
│       ├── services/                # onlineCompiler.service.js
│       ├── utils/                   # token.js
│       ├── server.js
│       ├── Dockerfile
│       └── package.json
│
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

---

## Quick start with Docker

**Requirements:** Docker Desktop (or Docker Engine with the Compose plugin).

```bash
cp .env.example .env
```

Open `.env` and set at least:

- `JWT_SECRET`: a long random string. Generate one with:

  ```bash
  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
  ```

- `MONGO_ROOT_PASSWORD`: any strong password.
- SMTP settings (see [Email setup](#email-smtp-setup)), **or** `DEV_LOG_OTP=true` with `NODE_ENV=development` to read sign-in codes from the logs while trying things out.
- `ONLINECOMPILER_API_KEY`: your onlinecompiler.io key, for the Run button (see [Code execution setup](#code-execution-setup-onlinecompilerio)).

Start everything:

```bash
docker compose up -d --build
```

Open **http://localhost:3000** (the gateway, the only published port; change it with `GATEWAY_PORT`). The services, MongoDB and Redis are reachable only on the private Docker network.

Stop everything (your data is kept in the `mongo-data` volume):

```bash
docker compose down
```

Delete all data as well:

```bash
docker compose down -v
```

Useful commands: `docker compose ps`, `docker compose logs -f auth-service`, `docker stats`.

**Docker details**
- Node services use `node:20-alpine` with a **multi-stage build** (only production dependencies in the final image) and run as the unprivileged `node` user.
- The gateway image is built in two stages: Node builds the website from `client/` (passed in as an extra build context), then a `node:20-alpine` image runs `gateway/server.js` with the built files.
- Every container has a **health check** and `restart: unless-stopped`. The services wait for MongoDB, and the gateway waits for all three services.
- On shutdown, the collaboration service saves any unsaved code and whiteboard changes before exiting.
- No secrets are in any Dockerfile. Everything comes from `.env`.
- The website calls relative paths (`/api/...`), so the same build works on localhost and on any domain. Only `GOOGLE_CLIENT_ID` is baked in at build time.

### Memory usage

| Container | How memory is kept low | Cap |
|---|---|---|
| gateway | Heap capped at 32 MB; files streamed from disk (uses about 20 MB) | 64 MB |
| auth-service | Node heap capped at 64 MB; Google's library is loaded only on the first Google sign-in | 128 MB |
| collaboration-service | Node heap capped at 96 MB | 192 MB |
| execution-service | Node heap capped at 48 MB; no database driver | 96 MB |
| redis | 16 MB data limit, nothing on disk | 32 MB |
| mongodb | WiredTiger cache 0.25 GB (the minimum; the default is about half the machine's RAM), diagnostics recording off, TCP health check instead of `mongosh` | 512 MB |

Measured with `docker stats` (5 users editing, chatting and running code): about **270 MB idle and 280 MB under that load** for all six containers, of which MongoDB is about 170 MB. The caps keep the whole app under about 1 GB in the worst case. Code runs on onlinecompiler.io, so it uses no memory on your server. If you raise the limits for heavy use, change `mem_limit` and `NODE_OPTIONS` together in `docker-compose.yml`.

---

## Environment variables

All variables live in the root `.env` (template: [`.env.example`](.env.example)). For running the services without Docker, each one also has its own `.env.example`.

| Variable | Used by | Required | Description |
|---|---|---|---|
| `JWT_SECRET` | all three services | **yes** | Signs and verifies login tokens. Must be identical everywhere, 32+ characters. |
| `JWT_EXPIRES_IN` | auth | no | Session length (default `7d`). |
| `MONGO_ROOT_USERNAME` / `MONGO_ROOT_PASSWORD` | mongodb, auth, collaboration | **yes** | MongoDB credentials (created on first start). |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | auth | for email codes | SMTP server used to send codes. |
| `MAIL_FROM` | auth | no | Sender, e.g. `"Syncode <no-reply@yourdomain.com>"`. |
| `DEV_LOG_OTP` | auth | no | `true` prints codes in the auth-service logs. **Ignored when `NODE_ENV=production`.** |
| `NODE_ENV` | all services | no | `production` (default in Docker) or `development`. |
| `GOOGLE_CLIENT_ID` | auth + website build | for Google sign-in | OAuth Web client ID. Leave empty to hide the Google button. |
| `ONLINECOMPILER_API_KEY` | execution | for Run | Your onlinecompiler.io API key. Without it, Run reports that code execution is not configured. |
| `ONLINECOMPILER_API_URL` | execution | no | Default `https://api.onlinecompiler.io`. |
| `RUNS_PER_MINUTE`, `MAX_CONCURRENT_RUNS` | execution | no | Run limits per user (default 10 and 2). |
| `CLIENT_URL` | auth, collaboration | no | The website address(es), comma-separated. Used for invite links and CORS (default `http://localhost:3000`). |
| `GATEWAY_PORT` | compose | no | Published port of the gateway (default 3000). |
| `TRUST_PROXY` | all services | no | Proxies in front of the services (default `1`, the gateway). Use `2` if another proxy (e.g. Caddy) sits in front of the gateway. |
| `COOKIE_SECURE`, `COOKIE_SAMESITE` | auth | no | Cookie settings. Use `COOKIE_SECURE=true` behind HTTPS. |

If an external service is not configured, the app says so and does not pretend it works:
- Without SMTP (and without `DEV_LOG_OTP`), `send-otp` returns *503 Email sign-in is not configured*, and the login page shows a notice.
- Without `GOOGLE_CLIENT_ID`, the Google button is replaced by a "not configured" note, and `/api/auth/google` returns 503.
- Without a reachable code runner, Run shows *"The code runner is not available right now"*. Everything else keeps working.

---

## Email (SMTP) setup

Any SMTP provider works. Two common options:

**Gmail (good for testing)**
1. Turn on 2-Step Verification for your Google account.
2. Create an **App password** at <https://myaccount.google.com/apppasswords>.
3. Set:
   ```env
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_SECURE=true
   SMTP_USER=you@gmail.com
   SMTP_PASS=your-16-character-app-password
   MAIL_FROM="Syncode <you@gmail.com>"
   ```

**Transactional providers** (Brevo, Mailgun, SendGrid, Resend, Amazon SES, ...): use the SMTP host, port 587, `SMTP_SECURE=false` and the SMTP credentials from the provider's dashboard.

**Testing inbox:** [Mailtrap](https://mailtrap.io) gives you a fake inbox that shows every email the app sends.

On startup, the auth service logs `SMTP connection verified` or the reason the connection failed. Emails are sent through the [email queue](#email-queue-bullmq); a failed email is logged as `Email to … failed after 3 tries: <reason>`.

---

## Google sign-in setup

1. Open the [Google Cloud Console](https://console.cloud.google.com/) and create (or select) a project.
2. Go to **APIs & Services → OAuth consent screen**, choose **External**, and fill in the app name and your email. While in *Testing* mode, add your Google account as a test user.
3. Go to **APIs & Services → Credentials → Create credentials → OAuth client ID**, and choose **Web application**.
4. Under **Authorized JavaScript origins**, add every URL you open the app from:
   - `http://localhost:3000` (Docker)
   - `http://localhost:5173` (local development)
   - plus your production URL if you deploy

   No redirect URI is needed: Google Identity Services returns the ID token directly to the page.
5. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`) into `.env`:
   ```env
   GOOGLE_CLIENT_ID=1234567890-abc.apps.googleusercontent.com
   ```
6. Rebuild the frontend so the ID is baked in: `docker compose up --build`.

**Flow:** the browser shows Google's button → Google returns an **ID token** → the frontend posts it to `POST /api/auth/google` → the auth service verifies its signature, audience, issuer, expiry and `email_verified` with `google-auth-library` → it emails a 6-digit code to that address and returns a `challengeToken` → the user enters the code (`POST /api/auth/verify-otp` with the challenge token) → the service finds or creates the user by email, links the Google ID, and sets the session cookie.

---

## Code execution setup (onlinecompiler.io)

Code is run by [onlinecompiler.io](https://onlinecompiler.io), a hosted code execution API. The execution service only checks, limits and forwards the code; it never runs it. Nothing extra runs on your server, so it uses no disk or RAM there.

1. Create a free account at [onlinecompiler.io](https://onlinecompiler.io) and copy your API key. The free plan includes 100,000 runs a month.
2. Put it in `.env`:

   ```env
   ONLINECOMPILER_API_KEY=your-key
   ```

3. Rebuild: `docker compose up -d --build`.

| Syncode language | onlinecompiler.io compiler id |
|---|---|
| JavaScript | `nodejs-24` |
| TypeScript | `typescript-deno` |
| Python 3 | `python-3.14` |
| Java | `openjdk-25` |
| C++ | `g++-15` |
| C | `gcc-15` |
| C# | `dotnet-csharp-10` |
| Go | `go-1.26` |
| Rust | `rust-1.93` |
| PHP | `php-8.5` |
| Ruby | `ruby-4.0` |
| Kotlin | `kotlin-2.4` |
| Swift | `swift-6.4` |
| Dart | `dart-3.13` |
| Perl | `perl-5.44` |
| Lua | `lua-5.5` |
| Bash | `bash-5.2` |
| R | `r-4.6` |

The mapping lives in `services/execution-service/config/languages.js`. To use another version, change the id there (all ids: [onlinecompiler.io/docs/compilers](https://onlinecompiler.io/docs/compilers)).

**How a run works:** `POST https://api.onlinecompiler.io/api/run-code-sync/` with the header `Authorization: <key>` and the body `{ compiler, code, input }`. The answer's `output`, `error`, `exit_code`, `signal` and `time` are turned into the result the Output panel shows. Exit code `124` means the time limit was reached, `137` the memory limit.

**Limits of the code runner:** up to 30 seconds and 512 MB per run, 64 KB of output per stream, and no network access for the program. If the account's limit is reached, Run shows *"The code runner's limit was reached"*. If the key is missing or wrong, Run shows that code execution is not configured, and the execution-service log says why.

**Keep the key secret:** it is only in `.env` (never in the code or the website). The browser never sees it, because only the execution service calls onlinecompiler.io.

---

## Local development (without Docker)

Requirements: Node.js 20+, MongoDB and (optionally) Redis. To start just those with Docker:

```bash
docker run -d --name syncode-mongo -p 27017:27017 mongo:7
```

```bash
docker run -d --name syncode-redis -p 6379:6379 redis:7-alpine
```

Without Redis the services still run: rate limits are counted in memory and emails are sent directly.

**1. Auth service** (port 5001)

```bash
cd services/auth-service && cp .env.example .env
```

Edit `.env` (`JWT_SECRET`, SMTP or `DEV_LOG_OTP=true`), then:

```bash
npm install && npm run dev
```

**2. Collaboration service** (port 5002), in a second terminal

```bash
cd services/collaboration-service && cp .env.example .env
```

Use the **same `JWT_SECRET`** as the auth service, then:

```bash
npm install && npm run dev
```

**3. Execution service** (port 5003), in a third terminal

```bash
cd services/execution-service && cp .env.example .env
```

Use the **same `JWT_SECRET`**, and set `ONLINECOMPILER_API_KEY`, then:

```bash
npm install && npm run dev
```

**4. Website** (port 5173), in a fourth terminal

```bash
cd client && cp .env.example .env && npm install && npm run dev
```

Open <http://localhost:5173>. The Vite dev server does the gateway's job: it forwards `/api/auth` to 5001, `/api/execute` to 5003, and `/api` and `/socket.io` to 5002. `npm run dev` in the services uses Node's built-in `--watch` to restart them on file changes.

---

## API documentation

All endpoints are reached through the gateway at `http://localhost:3000` and return JSON. Errors look like `{ "error": "message" }`. Authenticated endpoints read the `syncode_token` cookie, or an `Authorization: Bearer <token>` header. Rate-limited endpoints answer `429` with a message and `RateLimit` headers.

### Auth service (`/api/auth/*` → auth-service:5001)

| Method | Endpoint | Auth | Body | Description |
|---|---|---|---|---|
| POST | `/api/auth/register` | – | `{ email, password, username? }` | Step 1 of creating a password account: checks the password rules and emails a code. Returns `{ otpRequired: true, challengeToken }`. `409` if the email already has a password. |
| POST | `/api/auth/login` | – | `{ email, password }` | Step 1 of password sign-in: checks the password (bcrypt) and emails a code. Returns `{ otpRequired: true, challengeToken }`. Wrong email and wrong password give the same `401`. |
| POST | `/api/auth/google` | – | `{ credential }` | Step 1 of Google sign-in: verifies the Google ID token and emails a code to that address. Returns `{ otpRequired: true, challengeToken }`. |
| POST | `/api/auth/forgot-password` | – | `{ email }` | Step 1 of setting/resetting a password. Always answers the same way, whether the account exists or not. |
| POST | `/api/auth/send-otp` | – | `{ email }` or `{ challengeToken }` | Passwordless: sends a 6-digit code. With a challenge token: resends the step-2 code. `429` with `retryAfter` during the 60 s cooldown. |
| POST | `/api/auth/verify-otp` | – | `{ email, otp }`, `{ challengeToken, otp }` or `{ challengeToken, otp, newPassword }` | Step 2 for every flow: checks the code and **only then** sets the JWT cookie. Returns `{ user, isNewUser }`. |
| POST | `/api/auth/logout` | – | – | Clears the session cookie. |
| GET | `/api/auth/me` | ✔ | – | Returns the current user. |
| PUT | `/api/auth/profile` | ✔ | `{ username?, profilePic? }` | Updates the profile and re-issues the token. |
| GET | `/api/auth/config` | – | – | `{ emailOtpEnabled, passwordEnabled, googleEnabled }` for the login page. |
| GET | `/health` | – | – | Service and database status. |

### Collaboration service (`/api/*` → collaboration-service:5002)

| Method | Endpoint | Role | Body | Description |
|---|---|---|---|---|
| POST | `/api/rooms` | any user | `{ name, visibility?, defaultRole? }` | Create a room (you become the owner). |
| GET | `/api/rooms` | any user | – | Rooms you are a member of, most recent first. |
| GET | `/api/rooms/:id` | member (public: preview) | – | Room details, members and your role. |
| PATCH | `/api/rooms/:id` | owner | `{ name?, visibility?, defaultRole? }` | Update room settings. |
| DELETE | `/api/rooms/:id` | owner | – | Delete the room and all of its data. |
| POST | `/api/rooms/:id/join` | any user | `{ inviteCode? }` | Join (public rooms, or private with a valid invite). Idempotent. |
| POST | `/api/rooms/:id/invite` | owner, editor | `{ regenerate? }` | Get the invite link. `regenerate: true` (owner only) resets it. |
| PATCH | `/api/rooms/:id/members/:userId` | owner | `{ role }` | Change a member's role (`editor` / `viewer`). |
| DELETE | `/api/rooms/:id/members/:userId` | owner (or `me`) | – | Remove a participant, or leave with `me`. |
| GET | `/api/rooms/:id/messages?before=` | member | – | Latest 50 messages (oldest first); `before` for older ones. |
| GET | `/api/rooms/:id/code` | member | – | Latest code and language. |
| GET | `/api/rooms/:id/history` | member | – | Saved versions (newest first). |
| POST | `/api/rooms/:id/history` | owner, editor | – | Save the current code as a version. |
| POST | `/api/rooms/:id/history/:snapshotId/restore` | owner, editor | – | Restore a version for everyone (the current code is backed up first). |
| GET | `/health` | – | – | Service and database status. |

### Execution service (`/api/execute` → execution-service:5003)

| Method | Endpoint | Role | Body | Description |
|---|---|---|---|---|
| POST | `/api/execute` | any user | `{ language, code, stdin? }` | Run code. Returns `{ status, stdout, stderr, output, exitCode, signal, durationMs, language, version }`. `status` is `success`, `compile_error`, `runtime_error` or `timeout`. `429` above 10 runs a minute or 2 runs at once. `429` also when the onlinecompiler.io limit is reached. `503` if the code runner is not reachable or not configured. |
| GET | `/health` | – | – | Service status, code runner and Redis connection (internal only). |

The services' `/health` endpoints are only reachable inside the Docker network (the health checks use them). The gateway has its own `/gateway-health`.

Example:

```bash
curl -X POST http://localhost:3000/api/auth/send-otp -H "Content-Type: application/json" -d '{"email":"you@example.com"}'
```

---

## Socket.IO events

Connect to the gateway (`http://localhost:3000`, path `/socket.io`) with credentials (cookie) or `auth: { token }`. The gateway forwards the WebSocket to the collaboration service. Connections without a valid token are rejected.

| Direction | Event | Payload | Notes |
|---|---|---|---|
| client → server | `join` | `{ roomId }`, ack `{ ok, role }` | Members only (join over REST first). |
| server → client | `sync-changes` | `{ roomData: { code, language, whiteboard, lastSavedAt }, role }` | Sent to the user who joined. |
| server → room | `joined` | `{ clients, username, userId, socketId, isNewUserInRoom }` | Presence update + join notification. |
| server → room | `disconnected` | `{ socketId, userId, username, userLeft }` | `userLeft` is false if the user still has another tab open. |
| both | `code-change` | `{ roomId, code }` / `{ code }` | Owners and editors only. Debounced auto-save. |
| both | `language-change` | `{ roomId, language }` | Owners and editors only. |
| server → room | `code-saved` | `{ savedAt, savedBy }` | Code was written to MongoDB. |
| both | `message` | `{ roomId, message }` / message object | Stored in MongoDB. Viewers can chat. |
| client → server | `delete-message` | `{ roomId, messageId }` | Own messages; the owner can delete any. |
| server → room | `message-deleted` | `{ messageId }` | |
| both | `cursor-move` | `{ roomId, position, selection }` / `{ socketId, userId, username, position, selection }` | Live cursor of another person (1-based line/column). Relayed only, never saved. Viewers share theirs too. |
| both | `canvas-change` | `{ roomId, newChanges }` | tldraw store diffs. Owners and editors only. |
| server → room | `code-restored`, `history-updated` | | After a version is saved or restored. |
| server → user | `role-updated`, `removed-from-room`, `room-deleted`, `room-error` | | Permission and room lifecycle events. |

---

## Database design

**`syncode_auth` database (auth service)**

| Collection | Fields | Indexes |
|---|---|---|
| `users` | `username`, `email`, `passwordHash?` (bcrypt), `googleId?`, `profilePic`, `isEmailVerified`, `lastLoginAt`, `createdAt`, `updatedAt` | `email` unique, `googleId` unique + sparse |
| `otps` | `email`, `hashedOTP`, `expiresAt`, `attempts`, `purpose` (`login` / `register` / `password` / `google` / `reset`), `challengeId`, `data` (e.g. pending bcrypt hash or Google ID, never a password), `createdAt` | `email` unique, **TTL** on `expiresAt` (MongoDB deletes expired codes automatically) |

**`syncode_collab` database (collaboration service)**

| Collection | Fields | Indexes |
|---|---|---|
| `rooms` | `roomId`, `name`, `ownerId`, `members[] {userId, username, profilePic, role, joinedAt}`, `visibility`, `defaultRole`, `inviteCode`, `code`, `language`, `codeUpdatedAt`, `lastEditedBy`, timestamps | `roomId` unique, `inviteCode` unique, `ownerId`, `{members.userId, updatedAt}` |
| `messages` | `roomId`, `senderId`, `senderName`, `senderPic`, `content`, `createdAt` | `{roomId, createdAt}` |
| `codesnapshots` | `roomId`, `code`, `language`, `savedBy {userId, username}`, `reason` (`auto` / `manual` / `restore`), `createdAt` | `{roomId, createdAt}`; max 30 per room |
| `whiteboardsnapshots` | `roomId`, `data` (JSON string of tldraw records), `updatedBy`, timestamps | `roomId` unique |

The **latest code** is stored in the room document; **older versions** are in `codesnapshots`. An automatic version is created at most every 2 minutes, and only when the code has changed. Only shared tldraw records (shapes, pages, bindings, assets) are stored, never per-user state like camera position or cursor.

---

## Security

- **No plain-text OTPs**: codes are stored as an HMAC-SHA256 (keyed with the server secret) and compared in constant time.
- **OTP rules**: 5-minute expiry (plus a TTL index), 60-second resend cooldown per email, at most 5 attempts per code (counted atomically), single use (deleted on success), and per-IP rate limits on send and verify.
- **Two-step sign-in**: a password or Google account alone never creates a session. Step 1 returns a short-lived **challenge token** (15 min, signed, different audience, so it is never accepted as a session by any service). The emailed code only works together with that token, so a code cannot finish a sign-in that someone else started.
- **Passwords**: bcrypt (cost 12), 8–72 characters with a letter and a number, never stored or logged in plain text. Login answers the same for unknown emails and wrong passwords (with equal bcrypt work), is rate-limited per IP, and "forgot password" does not reveal whether an account exists.
- **Session**: JWT in an `HttpOnly` cookie (not readable by JavaScript), `SameSite=Lax`, optional `Secure`; tokens are verified with a fixed issuer.
- **Google**: ID tokens are verified with Google's official library, and the audience must match your client ID. Accounts are only linked by **verified** emails.
- **Authorization** is checked on the server for every REST route and every socket event (owner, editor and viewer roles). Invite codes are visible only to owners and editors.
- **Input validation** on every endpoint, a JSON body size limit, and `helmet` security headers. CORS allows only `CLIENT_URL`.
- **Rate limits in Redis**, keyed by the real client IP (see [Why Redis](#why-redis-and-how)).
- **Code execution** runs only on onlinecompiler.io, never inside a Syncode service. The API key stays on the server (only the execution service uses it). The execution service has no database access and is limited per user (runs per minute and runs at once).
- Only the gateway publishes a port. The three services, MongoDB and Redis are reachable only on the private Docker network. Node containers run as non-root users.

---

## Limitations

These are deliberate simplifications for a project of this size:

- **Single collaboration instance.** Online presence and the live room state (latest code before the debounced save, whiteboard) are kept **in memory** in one collaboration-service process. Running several instances would need the room state in a shared store and the Socket.IO Redis adapter. (Rate limits are already shared through Redis.)
- **Whole-document code sync.** Each edit sends the full code (as in the original Syncode). This works well for small groups. Two people typing in the *same line at the same moment* can overwrite each other's keystrokes. A CRDT library (e.g. Yjs) would fix this, at the cost of more complexity.
- **Logout is per browser.** JWTs are stateless, so a token that was copied elsewhere stays valid until it expires (`JWT_EXPIRES_IN`).
- **Profile pictures** are URLs (no file upload).
- **Run depends on onlinecompiler.io.** It needs internet access and an API key, and is subject to the account's limits (free plan: 100,000 runs a month; 30 s and 512 MB per run).
- The frontend bundles Monaco and tldraw (about 1.2 MB gzipped for the room page, loaded only when a room is opened), so it works without any CDN.

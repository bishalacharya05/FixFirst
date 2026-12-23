# FixFirst

> **A research project on community-driven repair reporting.** The sample data the seed script creates (reports, people and photos) is made up.

Residents report local problems in 11 categories: potholes, broken streetlights, water leaks, garbage, blocked drains and sewage, waterlogging, broken footpaths, hanging electric wires, traffic lights and signs, fallen trees, and anything else. An admin sees which ones to fix first, and a field worker closes them with proof.

- **A public feed, like a social network:** every report is a post (who, when, where, photo). Anyone can read it; residents support posts, and anyone logged in can comment ("still not fixed!"). Replies from admins and field crews are marked as official.
- **Report in under a minute:** take a photo, drop a pin (or "use my location"), add a short note. An AI model suggests the category, severity and title. You can edit them, and the form still works if the AI is down.
- **No duplicate pile-ups:** if the same kind of problem is already open within 100 m, you're offered the existing report to support instead.
- **A clear workflow:** Reported → Verified → In progress → Fixed. Every change is kept in the history.
- **Priority you can explain:** each report has a score out of 100, and the page shows how it was calculated.
- **Map view** with filters.
- **Separate panels:** an admin panel (dashboard with charts, reports queue, field workers) and a field-worker panel (open jobs, finished jobs). A job can only be closed with a photo of the finished repair.

## Contents
- [Architecture](#architecture)
- [Roles](#roles)
- [Priority score](#priority-score)
- [Local setup](#local-setup)
- [Demo data and logins](#demo-data-and-logins)
- [Tests](#tests)
- [Deployment (free tiers)](#deployment-free-tiers)
- [Security](#security)
- [AI notes](#ai-notes)
- [Limitations](#limitations)

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        SPA["React SPA<br/>Vite · TypeScript · Tailwind<br/>TanStack Query · Leaflet"]
    end
    OSM[("OpenStreetMap tiles")]
    subgraph Render["Render (free web service)"]
        API["FastAPI<br/>JWT auth · role checks · rate limits"]
    end
    DB[("Neon Postgres + PostGIS")]
    CDN[("Cloudinary<br/>photo storage")]
    AI["OpenRouter<br/>free Gemma vision model"]

    SPA -- "REST / JSON" --> API
    SPA -- "map tiles" --> OSM
    SPA -- "photo URLs" --> CDN
    API -- "SQLAlchemy 2 + GeoAlchemy2" --> DB
    API -- "cleaned uploads" --> CDN
    API -- "photo → category, severity, title" --> AI
```

| Part | Tech | Hosted on |
|---|---|---|
| Frontend | React 19, Vite, TypeScript, Tailwind 4, React Router, TanStack Query, react-leaflet | Vercel |
| Backend | FastAPI, SQLAlchemy 2, Alembic, Pydantic 2, slowapi | Render |
| Database | PostgreSQL + PostGIS (`geography(Point)` with a GiST index) | Neon |
| Photos | Cloudinary (re-encoded by the API first, so EXIF/GPS is stripped) | Cloudinary |
| AI | OpenRouter Responses API with JSON-schema output, checked by Pydantic | OpenRouter |

Repository layout:

```
backend/   FastAPI app (app/), Alembic migrations, pytest suite, seed script
frontend/  React app (src/pages, src/components, src/api)
render.yaml  Render Blueprint for the API
```

**Tables:** `users`, `reports`, `photos`, `supports` (unique per user and report), `status_history`, `assignments` (at most one active per report), `comments`.

**Screens:**

| Who | Where | What |
|---|---|---|
| Everyone | `/` | Landing page: what FixFirst is, who it is for, how it works, live numbers and the latest reports |
| Everyone | `/feed`, `/feed?view=map`, `/reports/:id` | Feed and map; a report's post, progress, priority and comments |
| Resident | `/reports/new`, `/my` | Post a problem; my reports and the ones I follow |
| Admin | `/admin`, `/admin/reports`, `/admin/workers` | Dashboard, queue (verify, assign, merge, reply), each crew's jobs |
| Field worker | `/worker`, `/worker/done` | Open jobs with directions; close with a proof photo |

## Roles

| Role | Can |
|---|---|
| Resident | register, log in, post reports, support (follow) reports, comment, see their own and followed reports |
| Admin | verify, change status, assign a field worker, merge duplicates, view statistics and crews, **create field-worker accounts**, comment officially, remove any comment |
| Field worker | log in with their own account, see only the jobs assigned to them, upload a proof photo to mark a job fixed, comment officially |

Anyone can sign up, but always as a resident. Field-worker accounts are created by an admin (Admin panel → Field workers → **Add field worker**) with a temporary password, which the worker can change under **Account**. Every user can change their password there, except the shared demo logins. Roles are checked on the server for every request; the UI only hides buttons.

## Priority score

```
score = severity part + supporters part + age part          (0–100)

severity part   = severity × 10                    1–5  → 10–50
supporters part = min(supporters, 20) × 1.5        0–20 → 0–30
age part        = min(days open, 30) × 2/3         0–30 → 0–20
```

Fixed and merged reports score 0. Python calculates the breakdown shown in the UI, and the same formula is written in SQL so lists and the admin queue can sort by it. Tests check that both give the same results.

## Local setup

Requirements: Python 3.11, Node 22+, and free accounts on [Neon](https://neon.com), [Cloudinary](https://cloudinary.com) and [OpenRouter](https://openrouter.ai) (OpenRouter is optional).

### 1. Database (Neon)
Create a project. Then create a second branch called `test`, which the test suite wipes on every run. Copy three connection strings: the pooled and direct strings for the main branch, and the string for `test`.

### 2. Backend
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate                 # Windows (macOS/Linux: source .venv/bin/activate)
pip install -r requirements-dev.txt
cp .env.example .env                   # fill in the values, see below
alembic upgrade head                   # PostGIS extension + tables
python -m scripts.seed                 # demo logins + Kathmandu demo reports
uvicorn app.main:app --reload          # http://localhost:8000/docs
```

| Variable | What |
|---|---|
| `DATABASE_URL` | Neon pooled connection string (used by the app) |
| `DATABASE_URL_UNPOOLED` | Neon direct connection string (used by Alembic) |
| `TEST_DATABASE_URL` | the `test` branch. The tests refuse to run if this matches the main database. |
| `JWT_SECRET` | a long random string, e.g. `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `CORS_ORIGINS` | comma-separated frontend origins, e.g. `http://localhost:5173` |
| `APP_URL` | the frontend URL (sent to OpenRouter as the referer) |
| `CLOUDINARY_*` | from the Cloudinary dashboard. Without them, photo uploads return 503. |
| `AI_API_KEY`, `AI_MODEL`, `AI_FALLBACK_MODELS` | OpenRouter key and models. Without a key, the form works manually. |

### 3. Frontend
```bash
cd frontend
npm install
cp .env.example .env                   # VITE_API_URL=http://localhost:8000
npm run dev                            # http://localhost:5173
```

## Demo data and logins

`python -m scripts.seed` creates the demo logins and 7 reports at real places around the Kathmandu Valley. The reports cover every status and include supporters, assignments, proof photos and one merged duplicate. The photos are generated placeholders labelled "DEMO PHOTO".

### Try it

The staff panels can't be opened with a self-registered account, so use these shared demo logins to look around:

| Role | Email | Password | What you can do |
|---|---|---|---|
| Admin | `admin@fixfirst.demo` | `demo1234` | Dashboard and charts, verify reports, assign field workers, merge duplicates |
| Field worker (Hari) | `worker1@fixfirst.demo` | `demo1234` | See **their own** assigned jobs, close them with a photo of the finished repair |
| Field worker (Sunita) | `worker2@fixfirst.demo` | `demo1234` | Same, with a different set of jobs |
| Field worker (Prakash) | `worker3@fixfirst.demo` | `demo1234` | Same, with a different set of jobs |

**Residents:** register your own account on the Register page (`/register`) to report problems, support others' reports and comment. Every new account is a resident.

Each worker sees only the jobs assigned to them: log in as two different workers to compare. As the admin you can also create a new field worker, assign them a job, and log in as them.

These are shared demo accounts, so other visitors may have changed the data, and their passwords can't be changed. Please don't upload real personal information.

- `python -m scripts.seed --reset` deletes the demo reports (only those created by `@fixfirst.demo` accounts) and the field-worker accounts created by the demo admin, then recreates the reports. Workers created by other admins are never touched.
- `python -m scripts.seed --users-only` creates only the logins.
- The seed also creates `resident@fixfirst.demo` (password `demo1234`), which owns the demo reports. It isn't advertised; visitors register their own resident accounts.

## Tests

```bash
cd backend
pytest
```

The tests run against `TEST_DATABASE_URL`. They cover auth, role permissions, report creation and upload checks, filters and map bounds, the AI parser and its failure cases (with a fake model), duplicate detection, supports, the full status workflow, the priority score, the statistics and the seed. Cloudinary and the AI are replaced by fakes, so the suite needs no keys.

Frontend checks: `npm run build` (type-checks) and `npm run lint` (oxlint).

## Deployment (free tiers)

### Backend → Render
1. Push the repo to GitHub.
2. In Render, choose **New → Blueprint** and pick the repo. It reads [`render.yaml`](render.yaml): a free Python web service with `rootDir: backend` and a health check on `/api/health`.
3. Fill in the prompted secrets: both Neon URLs, the Cloudinary keys and the OpenRouter key. `JWT_SECRET` is generated for you. Leave `CORS_ORIGINS` and `APP_URL` as a placeholder for now.
4. Deploy. The start command runs `alembic upgrade head` and then starts uvicorn. The free plan has no pre-deploy step, so migrations run at start-up.
5. Seed once from your machine against the production database: `python -m scripts.seed`.

### Frontend → Vercel
1. In Vercel, choose **Add New → Project**, pick the repo and set **Root Directory** to `frontend`. Vite is detected automatically.
2. Add the environment variable `VITE_API_URL=https://<your-service>.onrender.com`.
3. Deploy. [`frontend/vercel.json`](frontend/vercel.json) rewrites every path to `index.html`, so deep links work.

### Connect them
In Render, set `CORS_ORIGINS` and `APP_URL` to the Vercel URL (e.g. `https://fixfirst.vercel.app`, with no trailing slash), then redeploy.

Free-tier behaviour to expect:
- The Render service sleeps after about 15 minutes idle, so the first request can take about a minute.
- Neon scales to zero.
- OpenRouter's free models allow about 20 requests a minute and 50 a day.

## Security

- **Passwords and tokens:** Argon2id password hashes. Login takes the same time whether or not the email exists. JWTs are signed with HS256, and the user's role is read from the database on every request, never trusted from the token.
- **Server-side checks:** role checks on every admin and worker endpoint. Field workers can only complete their own jobs, and status changes can only move forward.
- **Uploads:** JPEG, PNG and WebP only, up to 5 MB. Files are opened with Pillow (which guards against decompression bombs), resized and re-encoded, which removes EXIF and GPS metadata.
- **Rate limits:** 10 reports, 20 AI calls and 30 comments per hour per user, plus limits on login and register.
- **Comments:** plain text only (rendered as text, never HTML), 1–500 characters. Authors can delete their own; admins can delete any.
- **AI output:** treated as untrusted. It's validated against a schema and only ever pre-fills fields the user can edit. The prompt tells the model to ignore any text inside the photo.
- **Secrets and CORS:** all secrets are in `.env`, which is git-ignored, and `.env.example` documents them. CORS only allows the configured frontend origin.

## AI notes

The API sends the cleaned photo and an optional note to OpenRouter's Responses API and asks for strict JSON: `{category, severity, title}`. The default is the free `google/gemma-4-31b-it:free`, with fallbacks if that provider is busy. If anything fails (timeout, rate limit, invalid JSON), the endpoint still returns 200 with no suggestion and a message, and the user fills the form in by hand. Reports record whether the AI suggested the values.

## Limitations

- The demo logins are public. Anyone can act as the demo admin, so the data may be messy. Re-run `python -m scripts.seed --reset` to restore it (for example nightly).
- Rate limits are kept in memory, so they reset when the service restarts and only hold for a single instance.
- There's no email verification, password reset or notifications.
- Free-tier cold starts and AI quotas apply (see above).
- Map tiles come from the public OpenStreetMap servers, which is fine for a demo but not for heavy traffic.

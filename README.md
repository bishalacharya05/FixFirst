# FixFirst

> **Demo portfolio project, not a real government service.**

Residents report local problems (potholes, broken streetlights, water leaks, garbage) and admins see which to fix first.

Status: **phase 1 of 6** (setup, database, auth). Full docs, architecture diagram and deployment steps come in phase 6.

## Local setup

Requirements: Python 3.11+, Node 22+, a free [Neon](https://neon.tech) Postgres project with a `test` branch.

### Backend
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # Windows  (macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt
cp .env.example .env            # then fill in DATABASE_URL, TEST_DATABASE_URL, JWT_SECRET
alembic upgrade head            # creates PostGIS + tables
python -m scripts.seed          # demo logins
uvicorn app.main:app --reload   # http://localhost:8000/docs
pytest                          # runs against TEST_DATABASE_URL (wipes it)
```

### Frontend
```bash
cd frontend
npm install
cp .env.example .env            # VITE_API_URL=http://localhost:8000
npm run dev                     # http://localhost:5173
```

## Demo logins (password `demo1234`)
| Role | Email |
|---|---|
| Resident | resident@fixfirst.demo |
| Admin | admin@fixfirst.demo |
| Field worker | worker@fixfirst.demo |

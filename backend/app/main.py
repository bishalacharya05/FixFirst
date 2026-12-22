from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.api import admin, ai, auth, comments, reports, worker
from app.config import get_settings
from app.core.rate_limit import limiter
from app.services.workflow import WorkflowError

settings = get_settings()

app = FastAPI(
    title="FixFirst API",
    description="DEMO portfolio project, not a real government service.",
    version="0.1.0",
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)


@app.exception_handler(WorkflowError)
def workflow_error(_: Request, exc: WorkflowError) -> JSONResponse:
    return JSONResponse({"detail": str(exc)}, status_code=exc.code)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,  # only the frontend, never "*"
    allow_credentials=False,  # we use Bearer tokens, not cookies
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(reports.router)
app.include_router(comments.router)
app.include_router(ai.router)
app.include_router(worker.router)


@app.get("/api/health", tags=["meta"])
def health() -> dict[str, str]:
    return {"status": "ok"}

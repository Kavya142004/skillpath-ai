import logging
import time
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy import text

from app.api import account, admin, auth, careers, learning
from app.core.cache import get_cache
from app.core.config import get_settings
from app.core.errors import register_error_handlers
from app.core.logging import configure_logging, request_id_var
from app.db.session import get_engine, get_sessionmaker
from app.services.catalog import sync_catalog

logger = logging.getLogger("app.access")
ROUTERS: list[APIRouter] = [
    auth.router,
    account.router,
    careers.router,
    learning.router,
    admin.router,
]
_CSP = (
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; "
    "font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; "
    "form-action 'self'"
)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    with get_sessionmaker()() as db:
        sync_catalog(db)
    yield
    get_engine().dispose()


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging(settings.log_level)
    app = FastAPI(
        title="SkillPath AI API",
        version="1.0.0",
        description="Career guidance from real developer data: match, skill gap and learning plan",
        lifespan=lifespan,
        docs_url="/api/docs",
        redoc_url=None,
        openapi_url="/api/openapi.json",
    )
    register_error_handlers(app)
    app.add_middleware(GZipMiddleware, minimum_size=1024)
    if settings.cors_list:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_list,
            allow_credentials=True,
            allow_methods=["*"],
            allow_headers=["Authorization", "Content-Type"],
        )

    @app.middleware("http")
    async def observe(request: Request, call_next):
        request_id = uuid.uuid4().hex[:12]
        token = request_id_var.set(request_id)
        started = time.perf_counter()
        try:
            response = await call_next(request)
            elapsed = (time.perf_counter() - started) * 1000
            path = request.url.path
            if path.startswith("/api/"):
                logger.info("%s %s %s %.1fms", request.method, path, response.status_code, elapsed)
        finally:
            request_id_var.reset(token)
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        if path != "/api/docs":  # Swagger UI loads its assets from a CDN
            response.headers["Content-Security-Policy"] = _CSP
        if settings.environment == "production":
            response.headers["Strict-Transport-Security"] = "max-age=31536000"
        return response

    for router in ROUTERS:
        app.include_router(router, prefix="/api/v1")

    @app.get("/api/health/live", tags=["Health"])
    def live() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/api/health/ready", tags=["Health"])
    def ready() -> JSONResponse:
        try:
            with get_engine().connect() as connection:
                connection.execute(text("SELECT 1"))
            database = "ok"
        except Exception:
            logging.getLogger(__name__).exception("Database health check failed")
            database = "unavailable"
        ok = database == "ok"
        return JSONResponse(
            {"status": "ok" if ok else "degraded", "database": database,
             "cache": get_cache().status()},
            200 if ok else 503,
        )  # fmt: skip

    if settings.static_dir:
        _serve_frontend(app, settings.static_dir.resolve())
    return app


def _serve_frontend(app: FastAPI, root: Path) -> None:
    """Serve the built single-page app; unknown paths fall back to index.html."""

    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str) -> FileResponse:
        target = (root / path).resolve()
        if path.startswith("api/"):
            return JSONResponse({"error": {"code": "not_found", "message": "Not found."}}, 404)
        if target.is_relative_to(root) and target.is_file():
            # Vite puts a hash in the asset names, so browsers can keep them forever.
            is_asset = path.startswith("assets/")
            age = "public, max-age=31536000, immutable" if is_asset else "no-cache"
            return FileResponse(target, headers={"Cache-Control": age})
        return FileResponse(root / "index.html", headers={"Cache-Control": "no-cache"})


app = create_app()

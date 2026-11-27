from contextlib import asynccontextmanager
import json
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import OperationalError

from app.core.config import settings
from app.core.exceptions import setup_exception_handlers
from app.database.db import init_db
from app.schemas.api_response import APIResponse
from app.routers import auth, categories, dish, health, ingredients, orders, recipes, users, wallet, kitchen_orders, notifications


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        init_db()
        print(f"[DB] Đã kết nối MySQL {settings.DB_HOST}:{settings.DB_PORT}/{settings.DB_NAME}")
    except OperationalError as error:
        print("[DB] KHÔNG kết nối được MySQL! Kiểm tra MySQL đã bật chưa và file .env.")
        print(f"[DB] Chi tiết: {error.orig}")
    except Exception as error:  # noqa: BLE001
        print("[DB] KHÔNG kết nối được MySQL! Kiểm tra MySQL đã bật chưa và file .env.")
        print(f"[DB] Chi tiết: {error}")
    yield


app = FastAPI(title=settings.APP_NAME, lifespan=lifespan)
setup_exception_handlers(app)


@app.middleware("http")
async def standard_api_response(request, call_next):
    response = await call_next(request)
    if request.url.path == "/openapi.json":
        return response
    content_type = response.headers.get("content-type", "")
    if "application/json" not in content_type or response.status_code == 204:
        return response

    chunks = [chunk async for chunk in response.body_iterator]
    body = b"".join(chunks)
    try:
        payload = json.loads(body) if body else None
    except (json.JSONDecodeError, UnicodeDecodeError):
        return response

    if isinstance(payload, dict) and "statusCode" in payload and "path" in payload:
        envelope = payload
    elif response.status_code >= 400:
        envelope = APIResponse[Any](
            statusCode=response.status_code,
            error=str(payload.get("error") or payload.get("message") or "Request failed") if isinstance(payload, dict) else "Request failed",
            message=str(payload.get("message") or "Yêu cầu không thành công") if isinstance(payload, dict) else "Yêu cầu không thành công",
            data=payload.get("details") if isinstance(payload, dict) else payload,
            path=request.url.path,
        ).model_dump(mode="json")
    else:
        message = payload.get("message", "Thành công") if isinstance(payload, dict) else "Thành công"
        envelope = APIResponse[Any](
            statusCode=response.status_code,
            error=None,
            message=str(message),
            data=payload,
            path=request.url.path,
        ).model_dump(mode="json")

    headers = {key: value for key, value in response.headers.items() if key.lower() not in {"content-length", "content-type"}}
    from fastapi.responses import JSONResponse
    return JSONResponse(content=envelope, status_code=response.status_code, headers=headers)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix="/api")
app.include_router(auth.router, prefix="/api")
app.include_router(dish.router, prefix="/api")
app.include_router(dish.search_router, prefix="/api")
app.include_router(ingredients.router, prefix="/api")
app.include_router(categories.router, prefix="/api")
app.include_router(recipes.router, prefix="/api")
app.include_router(users.router, prefix="/api")
app.include_router(orders.router, prefix="/api")
app.include_router(wallet.router_wallet, prefix="/api", tags=["Wallet"])
app.include_router(kitchen_orders.router, prefix="/api")
app.include_router(notifications.router, prefix="/api")

@app.get("/")
def root():
    return {"message": f"{settings.APP_NAME} đang chạy. Xem tài liệu API tại /docs"}

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import OperationalError

from app.core.config import settings
from app.core.api_response import wrap_api_response
from app.core.exceptions import setup_exception_handlers
from app.database.db import init_db
from app.routers import (
    auth,
    categories,
    dish,
    delivery,
    health,
    ingredients,
    inventory,
    kitchen_orders,
    notifications,
    orders,
    recipes,
    reports,
    users,
    wallet,
)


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
async def api_response_envelope(request, call_next):
    return await wrap_api_response(request, call_next)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "Idempotency-Key"],
)

app.include_router(health.router, prefix="/api")
app.include_router(auth.router, prefix="/api")
app.include_router(dish.router, prefix="/api")
app.include_router(dish.search_router, prefix="/api")
app.include_router(delivery.router, prefix="/api")
app.include_router(ingredients.router, prefix="/api")
app.include_router(inventory.router, prefix="/api")
app.include_router(categories.router, prefix="/api")
app.include_router(recipes.router, prefix="/api")
app.include_router(reports.router, prefix="/api")
app.include_router(users.router, prefix="/api")
app.include_router(orders.router, prefix="/api")
app.include_router(wallet.router_wallet, prefix="/api", tags=["Wallet"])
app.include_router(kitchen_orders.router, prefix="/api")
app.include_router(notifications.router, prefix="/api")


@app.get("/")
def root():
    return {"message": f"{settings.APP_NAME} đang chạy. Xem tài liệu API tại /docs"}

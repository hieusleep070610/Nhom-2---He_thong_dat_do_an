from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.db import get_db
from app.routers.auth import get_current_admin, get_current_kitchen_staff
from app.schemas.inventory import (
    InventoryItemResponse,
    InventoryTransactionPage,
    RestockRequest,
    RestockResponse,
)
from app.services import ingredient_inventory_service

router = APIRouter(
    prefix="/ingredients",
    tags=["Ingredient Inventory"],
)


@router.get("/inventory", response_model=list[InventoryItemResponse])
def get_inventory_list(
    low_stock_only: bool = Query(default=False, description="Chỉ lấy nguyên liệu tồn <= min_stock"),
    is_active: bool | None = Query(default=None, description="Lọc theo trạng thái hoạt động"),
    search: str | None = Query(default=None, description="Tìm theo tên nguyên liệu"),
    _staff=Depends(get_current_kitchen_staff),
    db: Session = Depends(get_db),
):
    return ingredient_inventory_service.list_inventory(
        db,
        low_stock_only=low_stock_only,
        is_active=is_active,
        search=search,
    )


@router.get("/low-stock", response_model=list[InventoryItemResponse])
def get_low_stock_alerts(
    is_active: bool | None = Query(default=True, description="Mặc định lọc nguyên liệu đang hoạt động"),
    _staff=Depends(get_current_kitchen_staff),
    db: Session = Depends(get_db),
):
    return ingredient_inventory_service.list_low_stock_ingredients(
        db,
        is_active=is_active,
    )


@router.post("/{ingredient_id}/restock", response_model=RestockResponse)
def restock_ingredient_endpoint(
    ingredient_id: int,
    payload: RestockRequest,
    admin=Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    return ingredient_inventory_service.restock_ingredient(
        db,
        ingredient_id=ingredient_id,
        quantity=payload.quantity,
        unit_cost=payload.unit_cost,
        supplier_name=payload.supplier_name,
        note=payload.note,
        actor_user_id=admin.user_id,
    )


@router.get("/{ingredient_id}/transactions", response_model=InventoryTransactionPage)
def get_ingredient_transactions(
    ingredient_id: int,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=50, ge=1, le=100),
    _admin=Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    return ingredient_inventory_service.list_inventory_transactions(
        db,
        ingredient_id=ingredient_id,
        page=page,
        limit=limit,
    )

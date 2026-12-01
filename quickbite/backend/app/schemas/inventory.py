from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from pydantic import BaseModel, Field


class InventoryItemResponse(BaseModel):
    ingredient_id: int
    ingredient_name: str
    unit: str | None = None
    stock_quantity: Decimal
    min_stock: Decimal
    is_active: bool
    is_low_stock: bool
    deficit_quantity: Decimal
    unit_cost: Decimal | None = None
    warning: str | None = None


class RestockRequest(BaseModel):
    quantity: Decimal = Field(..., gt=0, description="Số lượng nhập thêm (> 0)")
    unit_cost: Decimal = Field(..., gt=0, description="Đơn giá nhập trên một đơn vị")
    supplier_name: str | None = Field(default=None, max_length=150)
    note: str | None = Field(default=None, max_length=255)


class RestockResponse(InventoryItemResponse):
    transaction_id: int
    action: str = "restock"
    previous_stock: Decimal
    delta_quantity: Decimal
    total_cost: Decimal
    supplier_name: str | None = None
    note: str | None = None


class InventoryTransactionResponse(BaseModel):
    id: int
    ingredient_id: int
    ingredient_name: str
    movement_type: str
    quantity_delta: Decimal
    stock_before: Decimal
    stock_after: Decimal
    unit_cost: Decimal | None = None
    total_cost: Decimal | None = None
    supplier_name: str | None = None
    note: str | None = None
    order_id: int | None = None
    actor_name: str | None = None
    created_at: datetime


class InventoryTransactionPage(BaseModel):
    items: list[InventoryTransactionResponse]
    total: int
    page: int
    limit: int

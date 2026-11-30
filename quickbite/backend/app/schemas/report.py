from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel


class DishSalesStatItem(BaseModel):
    dish_id: int | None = None
    item_code: str
    item_name: str
    total_orders: int
    total_servings_sold: int
    total_revenue: Decimal


class DishSalesReportResponse(BaseModel):
    date_from: date | None = None
    date_to: date | None = None
    items: list[DishSalesStatItem]


class PeriodSalesStatItem(BaseModel):
    period: str
    start_date: date
    end_date: date
    total_orders: int
    total_servings_sold: int
    total_revenue: Decimal


class PeriodSalesReportResponse(BaseModel):
    group_by: Literal["day", "week"]
    date_from: date | None = None
    date_to: date | None = None
    items: list[PeriodSalesStatItem]
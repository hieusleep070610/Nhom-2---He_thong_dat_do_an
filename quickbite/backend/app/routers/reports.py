from __future__ import annotations

from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database.db import get_db
from app.routers.auth import get_current_admin
from app.schemas.report import DishSalesReportResponse, PeriodSalesReportResponse
from app.services import report_service

router = APIRouter(
    prefix="/reports",
    tags=["Reports"],
    dependencies=[Depends(get_current_admin)],
)


def _validate_date_range(date_from: date | None, date_to: date | None) -> None:
    if date_from and date_to and date_from > date_to:
        raise HTTPException(
            status_code=400,
            detail="date_from không được lớn hơn date_to",
        )


@router.get("/sales/by-dish", response_model=DishSalesReportResponse)
def sales_by_dish_endpoint(
    date_from: date | None = Query(default=None, description="Từ ngày (YYYY-MM-DD)"),
    date_to: date | None = Query(default=None, description="Đến ngày (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
):
    _validate_date_range(date_from, date_to)
    return report_service.get_sales_by_dish(db, date_from=date_from, date_to=date_to)


@router.get("/sales", response_model=PeriodSalesReportResponse)
def sales_by_period_endpoint(
    group_by: Literal["day", "week"] = Query(
        default="day", description="Nhóm theo ngày ('day') hoặc tuần ('week')"
    ),
    date_from: date | None = Query(default=None, description="Từ ngày (YYYY-MM-DD)"),
    date_to: date | None = Query(default=None, description="Đến ngày (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
):
    _validate_date_range(date_from, date_to)
    return report_service.get_sales_by_period(
        db,
        group_by=group_by,
        date_from=date_from,
        date_to=date_to,
    )
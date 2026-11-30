from __future__ import annotations

from datetime import date, datetime, time, timedelta
from decimal import Decimal
from typing import Literal

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.order import Order
from app.models.order_item import OrderItem


def _base_valid_orders_query(
    db: Session,
    date_from: date | None = None,
    date_to: date | None = None,
):
    query = db.query(Order).filter(Order.status != "cancelled")
    if date_from is not None:
        start_dt = datetime.combine(date_from, time.min)
        query = query.filter(Order.created_at >= start_dt)
    if date_to is not None:
        end_dt = datetime.combine(date_to, time.max)
        query = query.filter(Order.created_at <= end_dt)
    return query


def get_sales_by_dish(
    db: Session,
    date_from: date | None = None,
    date_to: date | None = None,
) -> dict:
    valid_order_ids_subq = (
        _base_valid_orders_query(db, date_from, date_to)
        .with_entities(Order.id)
        .subquery()
    )

    rows = (
        db.query(
            OrderItem.dish_id.label("dish_id"),
            OrderItem.item_code.label("item_code"),
            OrderItem.item_name.label("item_name"),
            func.count(func.distinct(OrderItem.order_id)).label("total_orders"),
            func.coalesce(func.sum(OrderItem.quantity), 0).label("total_servings_sold"),
            func.coalesce(func.sum(OrderItem.line_total), 0).label("total_revenue"),
        )
        .filter(OrderItem.order_id.in_(db.query(valid_order_ids_subq.c.id)))
        .group_by(
            OrderItem.dish_id,
            OrderItem.item_code,
            OrderItem.item_name,
        )
        .order_by(func.coalesce(func.sum(OrderItem.quantity), 0).desc())
        .all()
    )

    items = [
        {
            "dish_id": row.dish_id,
            "item_code": row.item_code,
            "item_name": row.item_name,
            "total_orders": int(row.total_orders or 0),
            "total_servings_sold": int(row.total_servings_sold or 0),
            "total_revenue": Decimal(str(row.total_revenue or 0)),
        }
        for row in rows
    ]

    return {
        "date_from": date_from,
        "date_to": date_to,
        "items": items,
    }


def get_sales_by_period(
    db: Session,
    group_by: Literal["day", "week"] = "day",
    date_from: date | None = None,
    date_to: date | None = None,
) -> dict:
    orders = (
        _base_valid_orders_query(db, date_from, date_to)
        .outerjoin(OrderItem, OrderItem.order_id == Order.id)
        .with_entities(
            Order.id.label("order_id"),
            Order.created_at.label("created_at"),
            OrderItem.quantity.label("quantity"),
            OrderItem.line_total.label("line_total"),
        )
        .all()
    )

    buckets: dict[str, dict] = {}

    for row in orders:
        created_date: date = (
            row.created_at.date()
            if isinstance(row.created_at, datetime)
            else row.created_at
        )

        if group_by == "day":
            key = created_date.isoformat()
            start_d = created_date
            end_d = created_date
            period_label = key
        else:
            start_d = created_date - timedelta(days=created_date.weekday())
            end_d = start_d + timedelta(days=6)
            iso_year, iso_week, _ = created_date.isocalendar()
            key = f"{iso_year}-W{iso_week:02d}"
            period_label = key

        if key not in buckets:
            buckets[key] = {
                "period": period_label,
                "start_date": start_d,
                "end_date": end_d,
                "order_ids": set(),
                "total_servings_sold": 0,
                "total_revenue": Decimal("0"),
            }

        bucket = buckets[key]
        bucket["order_ids"].add(row.order_id)
        bucket["total_servings_sold"] += int(row.quantity or 0)
        bucket["total_revenue"] += Decimal(str(row.line_total or 0))

    sorted_keys = sorted(buckets.keys())
    items = [
        {
            "period": buckets[k]["period"],
            "start_date": buckets[k]["start_date"],
            "end_date": buckets[k]["end_date"],
            "total_orders": len(buckets[k]["order_ids"]),
            "total_servings_sold": buckets[k]["total_servings_sold"],
            "total_revenue": buckets[k]["total_revenue"],
        }
        for k in sorted_keys
    ]

    return {
        "group_by": group_by,
        "date_from": date_from,
        "date_to": date_to,
        "items": items,
    }
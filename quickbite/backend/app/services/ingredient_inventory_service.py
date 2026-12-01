from __future__ import annotations

from decimal import Decimal
from sqlalchemy.orm import Session

from app.core.exceptions import BadRequestException, NotFoundException
from app.models.ingredient import Ingredient
from app.models.inventory_transaction import InventoryTransaction
from app.models.user import User


def _to_decimal(value: Decimal | int | float | str | None, default: str = "0") -> Decimal:
    if value is None:
        return Decimal(default)
    return Decimal(str(value))


def _serialize_inventory_item(ingredient: Ingredient) -> dict:
    stock_qty = _to_decimal(ingredient.stock_quantity, "0")
    min_stock = _to_decimal(ingredient.min_stock, "0")
    is_low_stock = stock_qty <= min_stock
    return {
        "ingredient_id": ingredient.Ingredient_ID,
        "ingredient_name": ingredient.Ingredient_Name,
        "unit": ingredient.Unit,
        "stock_quantity": stock_qty,
        "min_stock": min_stock,
        "is_active": bool(ingredient.is_active),
        "unit_cost": ingredient.unit_cost,
        "is_low_stock": is_low_stock,
        "deficit_quantity": max(min_stock - stock_qty, Decimal("0")),
        "warning": "Sắp hết nguyên liệu" if is_low_stock else None,
    }


def list_inventory(
    db: Session,
    *,
    low_stock_only: bool = False,
    is_active: bool | None = None,
    search: str | None = None,
) -> list[dict]:
    query = db.query(Ingredient)

    if is_active is not None:
        query = query.filter(Ingredient.is_active == is_active)

    if search and search.strip():
        keyword = f"%{search.strip()}%"
        query = query.filter(Ingredient.Ingredient_Name.ilike(keyword))

    ingredients = query.order_by(Ingredient.Ingredient_ID.asc()).all()
    items = [_serialize_inventory_item(item) for item in ingredients]

    if low_stock_only:
        items = [item for item in items if item["is_low_stock"]]

    return items


def list_low_stock_ingredients(
    db: Session,
    *,
    is_active: bool | None = True,
) -> list[dict]:
    return list_inventory(
        db,
        low_stock_only=True,
        is_active=is_active,
        search=None,
    )


def restock_ingredient(
    db: Session,
    ingredient_id: int,
    quantity: Decimal,
    unit_cost: Decimal,
    supplier_name: str | None = None,
    note: str | None = None,
    actor_user_id: int | None = None,
) -> dict:
    if quantity <= Decimal("0"):
        raise BadRequestException(message="Số lượng nhập kho phải lớn hơn 0.")
    if unit_cost <= Decimal("0"):
        raise BadRequestException(message="Đơn giá nhập phải lớn hơn 0.")

    ingredient = (
        db.query(Ingredient)
        .filter(Ingredient.Ingredient_ID == ingredient_id)
        .with_for_update()
        .first()
    )
    if ingredient is None:
        raise NotFoundException(message=f"Không tìm thấy nguyên liệu với ID {ingredient_id}.")

    previous_stock = _to_decimal(ingredient.stock_quantity, "0")
    added_qty = _to_decimal(quantity, "0")
    new_stock = previous_stock + added_qty
    cost = _to_decimal(unit_cost)
    previous_cost = ingredient.unit_cost
    if previous_stock <= Decimal("0") or previous_cost is None:
        # Legacy opening stock has no valuation; use the first receipt as its baseline estimate.
        average_cost = cost
    else:
        average_cost = (
            (previous_stock * Decimal(previous_cost) + added_qty * cost) / new_stock
        ).quantize(Decimal("0.01"))

    ingredient.stock_quantity = new_stock
    ingredient.unit_cost = average_cost
    transaction = InventoryTransaction(
        ingredient_id=ingredient.Ingredient_ID,
        movement_type="receipt",
        quantity_delta=added_qty,
        stock_before=previous_stock,
        stock_after=new_stock,
        unit_cost=cost,
        total_cost=(added_qty * cost).quantize(Decimal("0.01")),
        supplier_name=(supplier_name or "").strip() or None,
        note=(note or "").strip() or None,
        actor_user_id=actor_user_id,
    )
    db.add_all([ingredient, transaction])
    db.commit()
    db.refresh(ingredient)
    db.refresh(transaction)

    return {
        **_serialize_inventory_item(ingredient),
        "action": "restock",
        "previous_stock": previous_stock,
        "delta_quantity": added_qty,
        "transaction_id": transaction.id,
        "total_cost": transaction.total_cost,
        "supplier_name": transaction.supplier_name,
        "note": (note or "").strip() or None,
    }


def record_inventory_movement(
    db: Session,
    ingredient: Ingredient,
    *,
    movement_type: str,
    quantity_delta: Decimal,
    stock_before: Decimal,
    order_id: int | None = None,
    actor_user_id: int | None = None,
    note: str | None = None,
    reference_key: str | None = None,
) -> InventoryTransaction:
    unit_cost = _to_decimal(ingredient.unit_cost) if ingredient.unit_cost is not None else None
    transaction = InventoryTransaction(
        ingredient_id=ingredient.Ingredient_ID,
        movement_type=movement_type,
        quantity_delta=quantity_delta,
        stock_before=stock_before,
        stock_after=_to_decimal(ingredient.stock_quantity),
        unit_cost=unit_cost,
        total_cost=(quantity_delta * unit_cost).quantize(Decimal("0.01")) if unit_cost is not None else None,
        note=(note or "").strip() or None,
        order_id=order_id,
        actor_user_id=actor_user_id,
        reference_key=reference_key,
    )
    db.add(transaction)
    return transaction


def list_inventory_transactions(
    db: Session,
    ingredient_id: int,
    *,
    page: int = 1,
    limit: int = 50,
) -> dict:
    ingredient = db.query(Ingredient).filter(Ingredient.Ingredient_ID == ingredient_id).first()
    if ingredient is None:
        raise NotFoundException(message=f"Không tìm thấy nguyên liệu với ID {ingredient_id}.")

    query = (
        db.query(InventoryTransaction, User.full_name)
        .outerjoin(User, User.user_id == InventoryTransaction.actor_user_id)
        .filter(InventoryTransaction.ingredient_id == ingredient_id)
    )
    total = query.count()
    rows = (
        query.order_by(InventoryTransaction.created_at.desc(), InventoryTransaction.id.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )
    return {
        "items": [
            {
                "id": transaction.id,
                "ingredient_id": ingredient.Ingredient_ID,
                "ingredient_name": ingredient.Ingredient_Name,
                "movement_type": transaction.movement_type,
                "quantity_delta": transaction.quantity_delta,
                "stock_before": transaction.stock_before,
                "stock_after": transaction.stock_after,
                "unit_cost": transaction.unit_cost,
                "total_cost": transaction.total_cost,
                "supplier_name": transaction.supplier_name,
                "note": transaction.note,
                "order_id": transaction.order_id,
                "actor_name": actor_name,
                "created_at": transaction.created_at,
            }
            for transaction, actor_name in rows
        ],
        "total": total,
        "page": page,
        "limit": limit,
    }

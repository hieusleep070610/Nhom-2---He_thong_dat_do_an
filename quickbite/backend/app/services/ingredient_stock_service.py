from decimal import Decimal

from sqlalchemy.orm import Session

from app.core.exceptions import ConflictException
from app.models.ingredient import DishIngredient, Ingredient
from app.models.order_item import OrderItem
from app.models.order_item_ingredient_snapshot import OrderItemIngredientSnapshot
from app.models.inventory_transaction import InventoryTransaction
from app.services.ingredient_inventory_service import record_inventory_movement


def deduct_order_ingredient_stock(db: Session, order_id: int, actor_user_id: int | None = None) -> None:
    """Deduct required ingredients and persist immutable snapshots for an order."""
    order_items = (
        db.query(OrderItem)
        .filter(OrderItem.order_id == order_id)
        .order_by(OrderItem.id)
        .all()
    )
    if not order_items:
        return

    order_item_ids = [item.id for item in order_items]
    totals_by_ingredient: dict[int, Decimal] = {}
    snapshots = (
        db.query(OrderItemIngredientSnapshot)
        .filter(OrderItemIngredientSnapshot.order_item_id.in_(order_item_ids))
        .all()
    )
    if snapshots:
        for snapshot in snapshots:
            if snapshot.ingredient_id is not None:
                totals_by_ingredient[snapshot.ingredient_id] = (
                    totals_by_ingredient.get(snapshot.ingredient_id, Decimal("0"))
                    + Decimal(snapshot.required_quantity)
                )
    else:
        dish_ids = sorted({item.dish_id for item in order_items if item.dish_id is not None})
        if not dish_ids:
            return
        recipe_rows = (
            db.query(DishIngredient)
            .filter(DishIngredient.Dish_ID.in_(dish_ids))
            .order_by(DishIngredient.Ingredient_ID, DishIngredient.Dish_ID, DishIngredient.Dish_Ingredient_ID)
            .all()
        )
        recipes_by_dish: dict[int, list[DishIngredient]] = {}
        for row in recipe_rows:
            recipes_by_dish.setdefault(row.Dish_ID, []).append(row)
        for item in order_items:
            if item.dish_id is None:
                continue
            for row in recipes_by_dish.get(item.dish_id, []):
                required = Decimal(row.Quantity) * Decimal(item.quantity)
                totals_by_ingredient[row.Ingredient_ID] = (
                    totals_by_ingredient.get(row.Ingredient_ID, Decimal("0")) + required
                )

    if not totals_by_ingredient:
        return

    existing_movements = {
        row.ingredient_id
        for row in db.query(InventoryTransaction.ingredient_id)
        .filter(
            InventoryTransaction.order_id == order_id,
            InventoryTransaction.movement_type == "order_out",
        )
        .all()
    }
    if set(totals_by_ingredient).issubset(existing_movements):
        return
    if existing_movements:
        raise ConflictException(
            message="Nhật ký xuất kho của đơn chưa đầy đủ; cần kiểm tra trước khi tiếp nhận.",
            code="INCOMPLETE_ORDER_STOCK_MOVEMENT",
        )

    ingredient_ids = sorted(totals_by_ingredient)
    ingredients = (
        db.query(Ingredient)
        .filter(Ingredient.Ingredient_ID.in_(ingredient_ids))
        .order_by(Ingredient.Ingredient_ID)
        .with_for_update()
        .all()
    )
    ingredients_by_id = {ing.Ingredient_ID: ing for ing in ingredients}

    for ingredient_id in ingredient_ids:
        required = totals_by_ingredient[ingredient_id]
        ingredient = ingredients_by_id.get(ingredient_id)
        if ingredient is None or not ingredient.is_active:
            raise ConflictException(
                message="Công thức có nguyên liệu không tồn tại hoặc đã ngừng theo dõi.",
                code="INGREDIENT_UNAVAILABLE",
                details={"ingredient_id": ingredient_id},
            )
        if ingredient.stock_quantity is None:
            raise ConflictException(
                message=f"Nguyên liệu '{ingredient.Ingredient_Name}' chưa được cấu hình tồn kho.",
                code="INGREDIENT_STOCK_UNCONFIGURED",
                details={
                    "ingredient_id": ingredient_id,
                    "ingredient_name": ingredient.Ingredient_Name,
                },
            )
        current_stock = Decimal(ingredient.stock_quantity)
        if current_stock < required:
            raise ConflictException(
                message=f"Tồn kho nguyên liệu '{ingredient.Ingredient_Name}' không đủ.",
                code="INSUFFICIENT_INGREDIENTS",
                details={
                    "ingredient_id": ingredient_id,
                    "ingredient_name": ingredient.Ingredient_Name,
                    "unit": ingredient.Unit,
                    "required": str(required),
                    "remaining": str(current_stock),
                },
            )

    for ingredient_id in ingredient_ids:
        required = totals_by_ingredient[ingredient_id]
        ingredient = ingredients_by_id[ingredient_id]
        previous_stock = Decimal(ingredient.stock_quantity)
        ingredient.stock_quantity = Decimal(ingredient.stock_quantity) - required
        record_inventory_movement(
            db,
            ingredient,
            movement_type="order_out",
            quantity_delta=-required,
            stock_before=previous_stock,
            order_id=order_id,
            actor_user_id=actor_user_id,
            note="Xuất nguyên liệu theo đơn hàng",
            reference_key=f"order-out:{order_id}:{ingredient_id}",
        )

    if not snapshots:
        for item in order_items:
            if item.dish_id is None:
                continue
            item_qty = Decimal(item.quantity)
            for row in recipes_by_dish.get(item.dish_id, []):
                ingredient = ingredients_by_id[row.Ingredient_ID]
                qty_per_serving = Decimal(row.Quantity)
                db.add(
                    OrderItemIngredientSnapshot(
                        order_item_id=item.id,
                        ingredient_id=ingredient.Ingredient_ID,
                        ingredient_name=ingredient.Ingredient_Name,
                        unit=ingredient.Unit,
                        quantity_per_serving=qty_per_serving,
                        required_quantity=qty_per_serving * item_qty,
                    )
                )


def restore_order_ingredient_stock(
    db: Session, order_id: int, actor_user_id: int | None = None
) -> None:
    """Restore tracked ingredient balances from immutable order snapshots."""
    snapshots = (
        db.query(OrderItemIngredientSnapshot)
        .join(OrderItem, OrderItem.id == OrderItemIngredientSnapshot.order_item_id)
        .filter(OrderItem.order_id == order_id)
        .order_by(OrderItemIngredientSnapshot.ingredient_id)
        .all()
    )
    totals: dict[int, Decimal] = {}
    for snapshot in snapshots:
        if snapshot.ingredient_id is not None:
            totals[snapshot.ingredient_id] = totals.get(snapshot.ingredient_id, Decimal("0")) + Decimal(snapshot.required_quantity)
    if not totals:
        return
    deducted_ids = {
        row.ingredient_id
        for row in db.query(InventoryTransaction.ingredient_id)
        .filter(
            InventoryTransaction.order_id == order_id,
            InventoryTransaction.movement_type == "order_out",
        )
        .all()
    }
    totals = {ingredient_id: quantity for ingredient_id, quantity in totals.items() if ingredient_id in deducted_ids}
    if not totals:
        return
    ingredients = (
        db.query(Ingredient)
        .filter(Ingredient.Ingredient_ID.in_(sorted(totals)))
        .order_by(Ingredient.Ingredient_ID)
        .with_for_update()
        .all()
    )
    for ingredient in ingredients:
        if ingredient.stock_quantity is not None:
            previous_stock = Decimal(ingredient.stock_quantity)
            restored = totals[ingredient.Ingredient_ID]
            ingredient.stock_quantity = Decimal(ingredient.stock_quantity) + totals[ingredient.Ingredient_ID]
            record_inventory_movement(
                db,
                ingredient,
                movement_type="order_return",
                quantity_delta=restored,
                stock_before=previous_stock,
                order_id=order_id,
                actor_user_id=actor_user_id,
                note="Hoàn nguyên liệu do đơn bị hủy",
                reference_key=f"order-return:{order_id}:{ingredient.Ingredient_ID}",
            )

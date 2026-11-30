from decimal import Decimal

from sqlalchemy.orm import Session

from app.core.exceptions import ConflictException
from app.models.ingredient import DishIngredient, Ingredient
from app.models.order_item import OrderItem
from app.models.order_item_ingredient_snapshot import OrderItemIngredientSnapshot


def deduct_order_ingredient_stock(db: Session, order_id: int) -> None:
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
    existing_snapshot = (
        db.query(OrderItemIngredientSnapshot.id)
        .filter(OrderItemIngredientSnapshot.order_item_id.in_(order_item_ids))
        .first()
    )
    if existing_snapshot is not None:
        return

    dish_ids = sorted({item.dish_id for item in order_items if item.dish_id is not None})
    if not dish_ids:
        return

    recipe_rows = (
        db.query(DishIngredient)
        .filter(DishIngredient.Dish_ID.in_(dish_ids))
        .order_by(DishIngredient.Ingredient_ID, DishIngredient.Dish_ID, DishIngredient.Dish_Ingredient_ID)
        .all()
    )
    if not recipe_rows:
        return

    recipes_by_dish: dict[int, list[DishIngredient]] = {}
    totals_by_ingredient: dict[int, Decimal] = {}
    for row in recipe_rows:
        recipes_by_dish.setdefault(row.Dish_ID, []).append(row)

    for item in order_items:
        if item.dish_id is None:
            continue
        item_qty = Decimal(item.quantity)
        for row in recipes_by_dish.get(item.dish_id, []):
            required = Decimal(row.Quantity) * item_qty
            totals_by_ingredient[row.Ingredient_ID] = (
                totals_by_ingredient.get(row.Ingredient_ID, Decimal("0")) + required
            )

    if not totals_by_ingredient:
        return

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
        ingredient.stock_quantity = Decimal(ingredient.stock_quantity) - required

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


def restore_order_ingredient_stock(db: Session, order_id: int) -> None:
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
    ingredients = (
        db.query(Ingredient)
        .filter(Ingredient.Ingredient_ID.in_(sorted(totals)))
        .order_by(Ingredient.Ingredient_ID)
        .with_for_update()
        .all()
    )
    for ingredient in ingredients:
        if ingredient.stock_quantity is not None:
            ingredient.stock_quantity = Decimal(ingredient.stock_quantity) + totals[ingredient.Ingredient_ID]
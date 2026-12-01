from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database.db import get_db
from app.models.food import Dish
from app.models.ingredient import DishIngredient, Ingredient
from app.routers.auth import get_current_admin
from app.schemas.recipe import RecipeUpdate

router = APIRouter(prefix="/recipes", tags=["Recipes"])


def _recipe_output(dish: Dish, db: Session) -> dict:
    rows = (db.query(DishIngredient, Ingredient)
            .join(Ingredient, Ingredient.Ingredient_ID == DishIngredient.Ingredient_ID)
            .filter(DishIngredient.Dish_ID == dish.id, Ingredient.is_active.is_(True))
            .order_by(Ingredient.Ingredient_Name).all())
    ingredients = []
    cost_known = bool(rows)
    total_cost = Decimal("0")
    sufficient = True
    for link, ingredient in rows:
        quantity = Decimal(link.Quantity)
        stock = Decimal(ingredient.stock_quantity or 0)
        unit_cost = Decimal(ingredient.unit_cost) if ingredient.unit_cost is not None else None
        line_cost = (quantity * unit_cost).quantize(Decimal("0.01")) if unit_cost is not None else None
        if line_cost is None:
            cost_known = False
        else:
            total_cost += line_cost
        sufficient = sufficient and stock >= quantity
        ingredients.append({
            "ingredient_id": ingredient.Ingredient_ID,
            "name": ingredient.Ingredient_Name,
            "unit": ingredient.Unit,
            "quantity": quantity,
            "stock_quantity": stock,
            "unit_cost": unit_cost,
            "line_cost": line_cost,
        })

    estimated_cost = total_cost.quantize(Decimal("0.01")) if cost_known else None
    selling_price = Decimal(dish.price)
    return {
        "dish_id": dish.id,
        "dish_name": dish.name,
        "image_url": dish.image_url,
        "price": selling_price,
        "ingredient_count": len(ingredients),
        "ingredients": ingredients,
        "has_recipe": bool(ingredients),
        "stock_ok": bool(ingredients) and sufficient,
        "cost_available": cost_known,
        "estimated_cost": estimated_cost,
        "estimated_margin": (selling_price - estimated_cost).quantize(Decimal("0.01")) if estimated_cost is not None else None,
    }


@router.get("")
def list_recipes(_admin=Depends(get_current_admin), db: Session = Depends(get_db)):
    dishes = db.query(Dish).filter(Dish.is_available.is_(True)).order_by(Dish.id).all()
    return [_recipe_output(dish, db) for dish in dishes]


@router.get("/{dish_id}/cost")
def get_dish_recipe_cost(dish_id: int, _admin=Depends(get_current_admin), db: Session = Depends(get_db)):
    dish = db.query(Dish).filter(Dish.id == dish_id).first()
    if not dish:
        raise HTTPException(status_code=404, detail="Không tìm thấy món ăn.")
    return _recipe_output(dish, db)


@router.get("/ingredients")
def list_recipe_ingredients(_admin=Depends(get_current_admin), db: Session = Depends(get_db)):
    rows = db.query(Ingredient).filter(Ingredient.is_active.is_(True)).order_by(Ingredient.Ingredient_Name).all()
    return [{"id": row.Ingredient_ID, "name": row.Ingredient_Name, "unit": row.Unit,
             "stock_quantity": row.stock_quantity} for row in rows]


@router.put("/{dish_id}")
def replace_recipe(dish_id: int, data: RecipeUpdate, _admin=Depends(get_current_admin), db: Session = Depends(get_db)):
    dish = db.query(Dish).filter(Dish.id == dish_id, Dish.is_available.is_(True)).first()
    if not dish:
        raise HTTPException(status_code=404, detail="Không tìm thấy món ăn.")
    ids = [item.ingredient_id for item in data.ingredients]
    if len(ids) != len(set(ids)):
        raise HTTPException(status_code=422, detail="Không được lặp nguyên liệu trong công thức.")
    known = {row.Ingredient_ID for row in db.query(Ingredient).filter(Ingredient.Ingredient_ID.in_(ids), Ingredient.is_active.is_(True)).all()}
    if set(ids) != known:
        raise HTTPException(status_code=404, detail="Một hoặc nhiều nguyên liệu không tồn tại hoặc đã ngừng theo dõi.")
    db.query(DishIngredient).filter(DishIngredient.Dish_ID == dish_id).delete(synchronize_session=False)
    db.add_all([DishIngredient(Dish_ID=dish_id, Ingredient_ID=item.ingredient_id, Quantity=item.quantity) for item in data.ingredients])
    db.commit()
    return {"message": "Đã lưu công thức món ăn."}


@router.delete("/{dish_id}")
def delete_recipe(dish_id: int, _admin=Depends(get_current_admin), db: Session = Depends(get_db)):
    if not db.query(Dish.id).filter(Dish.id == dish_id).first():
        raise HTTPException(status_code=404, detail="Không tìm thấy món ăn.")
    db.query(DishIngredient).filter(DishIngredient.Dish_ID == dish_id).delete(synchronize_session=False)
    db.commit()
    return {"message": "Đã xóa định lượng công thức."}

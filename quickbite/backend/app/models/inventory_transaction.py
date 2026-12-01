from sqlalchemy import BigInteger, Column, DateTime, ForeignKey, Index, Integer, Numeric, String, func

from app.database.db import Base


class InventoryTransaction(Base):
    __tablename__ = "inventory_transactions"

    id = Column(BigInteger().with_variant(Integer, "sqlite"), primary_key=True, autoincrement=True)
    ingredient_id = Column(Integer, ForeignKey("Ingredient.Ingredient_ID", ondelete="RESTRICT"), nullable=False)
    movement_type = Column(String(24), nullable=False)
    quantity_delta = Column(Numeric(15, 3), nullable=False)
    stock_before = Column(Numeric(15, 3), nullable=False)
    stock_after = Column(Numeric(15, 3), nullable=False)
    unit_cost = Column(Numeric(15, 2), nullable=True)
    total_cost = Column(Numeric(17, 2), nullable=True)
    supplier_name = Column(String(150), nullable=True)
    note = Column(String(255), nullable=True)
    order_id = Column(BigInteger().with_variant(Integer, "sqlite"), ForeignKey("orders.id", ondelete="SET NULL"), nullable=True)
    actor_user_id = Column(Integer, ForeignKey("users.user_id", ondelete="SET NULL"), nullable=True)
    reference_key = Column(String(120), unique=True, nullable=True)
    created_at = Column(DateTime, nullable=False, server_default=func.now())

    __table_args__ = (
        Index("ix_inventory_transactions_ingredient_created", "ingredient_id", "created_at"),
        Index("ix_inventory_transactions_order", "order_id"),
    )

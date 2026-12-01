from datetime import date, datetime
from decimal import Decimal
from typing import Literal, List, Optional

from pydantic import BaseModel, ConfigDict, Field


class OrderCreateItem(BaseModel):
    dish_id: int = Field(..., gt=0)
    quantity: int = Field(..., ge=1, le=10)
    toppings: list[str] = Field(default_factory=list, max_length=20)
    size: Literal["small", "medium", "large"] = "medium"


class OrderCreate(BaseModel):
    pickup_date: date
    pickup_slot_id: int = Field(..., gt=0)
    items: list[OrderCreateItem] = Field(..., min_length=1, max_length=50)
    coupon_code: str | None = Field(default=None, max_length=40)
    payment_method: Literal["wallet", "cod"] = "wallet"
    delivery_address: str | None = Field(default=None, max_length=500)
    delivery_instructions: str | None = Field(default=None, max_length=255)
    delivery_quote_token: str = Field(..., min_length=20, max_length=2048)
    delivery_latitude: float = Field(..., ge=-90, le=90)
    delivery_longitude: float = Field(..., ge=-180, le=180)
    note: str | None = Field(default=None, max_length=200)


class CreatedOrderItem(BaseModel):
    dish_id: int
    quantity: int
    unit_price: Decimal
    line_total: Decimal


class CreatedOrderResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    order_id: int
    order_code: str
    status: str
    payment_status: str
    payment_method: str
    subtotal: Decimal
    discount: Decimal
    total_amount: Decimal
    delivery_distance_km: Decimal
    delivery_fee: Decimal
    pickup_date: date
    pickup_slot_id: int
    delivery_address: str
    delivery_instructions: str | None = None
    items: list[CreatedOrderItem]

class OrderStatusUpdate(BaseModel):
    new_status: str = Field(
        ...,
        min_length=1,
        max_length=30,
        description="Trạng thái mới của đơn hàng"
    )
class OrderItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    item_code: str
    item_name: str
    unit_price: Decimal
    quantity: int
    line_total: Decimal


class OrderSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    status: str
    total_amount: Decimal
    delivery_distance_km: Decimal = Decimal("0")
    delivery_fee: Decimal = Decimal("0")
    payment_status: str = "unpaid"
    pickup_date: date
    pickup_slot_id: int
    created_at: datetime


class OrderDetailResponse(OrderSummaryResponse):
    customer_name: str
    customer_phone: str
    delivery_address: str | None = None
    delivery_instructions: str | None = None
    note: Optional[str] = None
    updated_at: datetime
    items: List[OrderItemResponse] = []


class PaginatedOrderResponse(BaseModel):
    total: int
    page: int
    limit: int
    items: List[OrderSummaryResponse]

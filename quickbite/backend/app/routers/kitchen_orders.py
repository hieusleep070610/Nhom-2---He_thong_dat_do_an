from datetime import date
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database.db import get_db
from app.routers.auth import get_current_kitchen_staff
from app.schemas.kitchen_order import (
    KitchenOrderDecisionRequest,
    KitchenOrderDecisionResponse,
    KitchenOrderResponse,
    OrderStatusEnum,
)
from app.schemas.order import OrderStatusUpdate
from app.services.kitchen_order_service import decide_order, get_kitchen_orders
from app.services.order_service import update_order_status

router = APIRouter(
    prefix="/kitchen/orders",
    tags=["Kitchen Orders"],
)


@router.get("", response_model=list[KitchenOrderResponse])
def list_orders_by_date_and_slot(
    pickup_date: date = Query(..., description="Ngày nhận đơn (YYYY-MM-DD)"),
    pickup_slot_id: int | None = Query(default=None, description="ID khung giờ nhận"),
    slot_label: str | None = Query(default=None, description="Nhãn khung giờ, vd: 11:00"),
    order_status: OrderStatusEnum | None = Query(
        default=None, alias="status", description="Lọc theo trạng thái"
    ),
    current_user=Depends(get_current_kitchen_staff),
    db: Session = Depends(get_db),
):
    return get_kitchen_orders(
        db=db,
        pickup_date=pickup_date,
        pickup_slot_id=pickup_slot_id,
        slot_label=slot_label,
        order_status=order_status,
    )


@router.patch("/{order_id}/decision", response_model=KitchenOrderDecisionResponse)
def accept_or_reject_order(
    order_id: int,
    payload: KitchenOrderDecisionRequest,
    current_user=Depends(get_current_kitchen_staff),
    db: Session = Depends(get_db),
):
    return decide_order(
        db=db,
        order_id=order_id,
        payload=payload,
        changed_by=current_user.user_id,
    )


@router.patch("/{order_id}/status")
def update_kitchen_order_status(
    order_id: int,
    payload: OrderStatusUpdate,
    current_user=Depends(get_current_kitchen_staff),
    db: Session = Depends(get_db),
):
    new_status = payload.new_status.strip().lower()
    if new_status not in {"preparing", "ready"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bếp chỉ được chuyển đơn sang đang chuẩn bị hoặc sẵn sàng nhận. Khách hàng xác nhận khi đã nhận hàng.",
        )
    order = update_order_status(
        db=db,
        order_id=order_id,
        new_status=new_status,
        changed_by=current_user.user_id,
    )
    return {"order_id": order.id, "status": order.status, "message": "Đã cập nhật trạng thái đơn."}

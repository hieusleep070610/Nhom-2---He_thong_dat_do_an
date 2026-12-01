from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database.db import get_db
from app.models.store_setting import StoreSetting
from app.routers.auth import get_current_admin, get_current_customer
from app.services.delivery_service import quote_delivery

router = APIRouter(prefix="/delivery", tags=["Delivery"])


class DeliveryQuoteRequest(BaseModel):
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    servings: int = Field(..., ge=1, le=500)


class StoreLocationUpdate(BaseModel):
    address: str = Field(..., min_length=5, max_length=500)
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)


@router.get("/store-location")
def get_store_location(db: Session = Depends(get_db)):
    row = db.query(StoreSetting).filter(StoreSetting.id == 1).first()
    if row is None:
        return {"configured": False}
    return {"configured": True, "latitude": row.latitude, "longitude": row.longitude, "address": row.address}


@router.put("/store-location")
def update_store_location(
    data: StoreLocationUpdate,
    _admin=Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    row = db.query(StoreSetting).filter(StoreSetting.id == 1).first()
    if row is None:
        row = StoreSetting(id=1, address=data.address.strip(), latitude=data.latitude, longitude=data.longitude)
        db.add(row)
    else:
        row.address = data.address.strip()
        row.latitude = data.latitude
        row.longitude = data.longitude
    db.commit()
    return {"message": "Đã lưu vị trí cửa hàng.", "configured": True, "latitude": row.latitude, "longitude": row.longitude, "address": row.address}


@router.post("/quote")
def get_delivery_quote(
    data: DeliveryQuoteRequest,
    _customer=Depends(get_current_customer),
    db: Session = Depends(get_db),
):
    return quote_delivery(db, data.latitude, data.longitude, data.servings, _customer.user_id)

from __future__ import annotations

import json
import base64
import binascii
import hashlib
import hmac
import time
from datetime import datetime, timedelta
from decimal import Decimal, ROUND_CEILING, ROUND_HALF_UP
from time import sleep
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from urllib.parse import urlencode

from app.core.exceptions import BadRequestException
from app.core.config import settings
from app.models.delivery_geocoding import DeliveryGeocodeCache, DeliveryGeocodeRateLimit
from app.models.store_setting import StoreSetting

FREE_DISTANCE_KM = Decimal("10")
MAX_DELIVERY_DISTANCE_KM = Decimal("50")
FREE_ORDER_SERVINGS = 10
FREE_BULK_DISTANCE_KM = Decimal("20")
ADDITIONAL_FEE_PER_KM = Decimal("4000")
_QUOTE_TTL_SECONDS = 300
_NOMINATIM_INTERVAL_SECONDS = 1.05


def _json_get(url: str, *, user_agent: str) -> dict:
    request = Request(url, headers={"User-Agent": user_agent, "Accept": "application/json"})
    try:
        with urlopen(request, timeout=12) as response:
            return json.loads(response.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError, ValueError) as error:
        raise BadRequestException(message="Dịch vụ định vị đang bận. Vui lòng thử lại sau.") from error


def configured_store(db) -> StoreSetting:
    setting = db.query(StoreSetting).filter(StoreSetting.id == 1).first()
    if setting is None:
        raise BadRequestException(message="Quản trị viên cần cấu hình địa chỉ và tọa độ cửa hàng trước.")
    return setting


def _nominatim_slot(db, latitude: float, longitude: float) -> tuple[str, str, float]:
    """Reserve a shared Nominatim request slot and return cache keys and delay."""
    now = datetime.utcnow()
    lat_key, lon_key = f"{latitude:.5f}", f"{longitude:.5f}"
    key = f"{lat_key},{lon_key}"
    cached = db.get(DeliveryGeocodeCache, key)
    if cached:
        return key, cached.address, 0
    try:
        limiter = db.query(DeliveryGeocodeRateLimit).filter_by(id=1).with_for_update().first()
        if limiter is None:
            limiter = DeliveryGeocodeRateLimit(id=1, next_request_at=now)
            db.add(limiter)
            db.flush()
        scheduled = max(now, limiter.next_request_at or now)
        limiter.next_request_at = scheduled + timedelta(seconds=_NOMINATIM_INTERVAL_SECONDS)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return key, "", max(0, (scheduled - datetime.utcnow()).total_seconds())


def reverse_geocode_delivery_point(db, latitude: float, longitude: float) -> str:
    """Resolve a map pin with a database-shared cache and global rate limiter."""
    key, cached_address, delay = _nominatim_slot(db, latitude, longitude)
    if cached_address:
        return cached_address
    if delay:
        sleep(delay)
    # Another worker may have populated this address while this request waited.
    cached = db.get(DeliveryGeocodeCache, key)
    if cached:
        return cached.address
    lat_key, lon_key = key.split(",")
    query = urlencode({"format": "jsonv2", "lat": lat_key, "lon": lon_key,
        "zoom": 18, "addressdetails": 1, "accept-language": "vi"})
    result = _json_get(f"https://nominatim.openstreetmap.org/reverse?{query}",
        user_agent="QuickBite/1.0 (customer delivery address lookup)")
    address = str(result.get("display_name") or "").strip() if isinstance(result, dict) else ""
    if not address:
        raise BadRequestException(message="Không xác định được địa chỉ tại ghim đã chọn. Hãy ghim vị trí khác.")
    address = address[:500]
    db.merge(DeliveryGeocodeCache(cache_key=key, address=address))
    db.commit()
    return address


def _sign_quote(payload: dict) -> str:
    encoded = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":"), sort_keys=True).encode()).decode().rstrip("=")
    signature = hmac.new(settings.SECRET_KEY.encode(), encoded.encode(), hashlib.sha256).digest()
    return f"{encoded}.{base64.urlsafe_b64encode(signature).decode().rstrip('=')}"


def verify_delivery_quote(db, token: str | None, latitude: float, longitude: float, servings: int, customer_id: int) -> dict:
    try:
        encoded, signature = (token or "").split(".", 1)
        expected = base64.urlsafe_b64encode(hmac.new(settings.SECRET_KEY.encode(), encoded.encode(), hashlib.sha256).digest()).decode().rstrip("=")
        if not hmac.compare_digest(signature, expected):
            raise ValueError("signature")
        payload = json.loads(base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4)))
        store = configured_store(db)
        if (payload["exp"] < int(time.time()) or payload["customer_id"] != customer_id
                or payload["servings"] != servings
                or payload["latitude"] != round(latitude, 6)
                or payload["longitude"] != round(longitude, 6)
                or payload["store_latitude"] != round(store.latitude, 6)
                or payload["store_longitude"] != round(store.longitude, 6)):
            raise ValueError("mismatch")
        return {"delivery_address": payload["address"], "distance_km": Decimal(payload["distance_km"]),
            "delivery_fee": Decimal(payload["delivery_fee"]), "free_shipping": payload["free_shipping"],
            "message": payload["message"], "delivery_latitude": latitude, "delivery_longitude": longitude}
    except (ValueError, KeyError, TypeError, json.JSONDecodeError, binascii.Error):
        raise BadRequestException(message="Báo giá giao hàng không hợp lệ hoặc đã hết hạn. Vui lòng tính lại phí giao hàng.",
            details={"code": "INVALID_DELIVERY_QUOTE"})


def quote_delivery(db, latitude: float, longitude: float, servings: int, customer_id: int | None = None) -> dict:
    store = configured_store(db)
    coordinates = f"{store.longitude},{store.latitude};{longitude},{latitude}"
    route = _json_get(
        f"https://router.project-osrm.org/route/v1/driving/{coordinates}?overview=false&steps=false",
        user_agent="QuickBite/1.0 (delivery distance calculation)",
    )
    routes = route.get("routes") if isinstance(route, dict) else None
    if not isinstance(route, dict) or route.get("code") != "Ok" or not routes:
        raise BadRequestException(message="Không tìm được tuyến đường đến địa chỉ giao hàng.")
    exact_distance = Decimal(str(routes[0]["distance"])) / Decimal("1000")
    if exact_distance > MAX_DELIVERY_DISTANCE_KM:
        raise BadRequestException(message="Địa chỉ nằm ngoài phạm vi giao hàng 50 km.")
    delivery_address = reverse_geocode_delivery_point(db, latitude, longitude)

    if exact_distance <= FREE_DISTANCE_KM:
        fee, reason = Decimal("0"), "Miễn phí 10 km đầu."
    elif servings > FREE_ORDER_SERVINGS and exact_distance <= FREE_BULK_DISTANCE_KM:
        fee, reason = Decimal("0"), "Đơn trên 10 suất được miễn phí trong phạm vi 20 km."
    elif servings > FREE_ORDER_SERVINGS:
        additional_km = (exact_distance - FREE_BULK_DISTANCE_KM).to_integral_value(rounding=ROUND_CEILING)
        fee = additional_km * ADDITIONAL_FEE_PER_KM
        reason = "Đơn trên 10 suất miễn phí 20 km đầu, sau đó 4.000₫ cho mỗi km tiếp theo."
    else:
        additional_km = (exact_distance - FREE_DISTANCE_KM).to_integral_value(rounding=ROUND_CEILING)
        fee = additional_km * ADDITIONAL_FEE_PER_KM
        reason = "Miễn phí 10 km đầu; sau đó 4.000₫ cho mỗi km tiếp theo, làm tròn lên km lẻ."
    distance = exact_distance.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    response = {
        "distance_km": distance,
        "delivery_fee": fee,
        "free_shipping": fee == 0,
        "message": reason,
        "delivery_address": delivery_address,
        "delivery_latitude": latitude,
        "delivery_longitude": longitude,
        "servings": servings,
    }
    if customer_id is not None:
        response["quote_token"] = _sign_quote({"exp": int(time.time()) + _QUOTE_TTL_SECONDS,
            "customer_id": customer_id, "servings": servings, "latitude": round(latitude, 6),
            "longitude": round(longitude, 6), "store_latitude": round(store.latitude, 6),
            "store_longitude": round(store.longitude, 6), "address": delivery_address,
            "distance_km": str(distance), "delivery_fee": str(fee), "free_shipping": fee == 0,
            "message": reason})
    return response

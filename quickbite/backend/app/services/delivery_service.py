from __future__ import annotations

import json
from decimal import Decimal, ROUND_CEILING, ROUND_HALF_UP
from threading import Lock
from time import monotonic, sleep
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from urllib.parse import urlencode

from app.core.exceptions import BadRequestException
from app.models.store_setting import StoreSetting

FREE_DISTANCE_KM = Decimal("10")
MAX_DELIVERY_DISTANCE_KM = Decimal("50")
FREE_ORDER_SERVINGS = 10
FREE_BULK_DISTANCE_KM = Decimal("20")
ADDITIONAL_FEE_PER_KM = Decimal("4000")
_NOMINATIM_LOCK = Lock()
_NOMINATIM_LAST_REQUEST_AT = 0.0
_REVERSE_GEOCODE_CACHE: dict[tuple[str, str], str] = {}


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


def reverse_geocode_delivery_point(latitude: float, longitude: float) -> str:
    """Resolve a map pin to its canonical address, with per-process rate limiting and cache."""
    global _NOMINATIM_LAST_REQUEST_AT
    lat_key, lon_key = f"{latitude:.5f}", f"{longitude:.5f}"
    cache_key = (lat_key, lon_key)
    with _NOMINATIM_LOCK:
        cached_address = _REVERSE_GEOCODE_CACHE.get(cache_key)
        if cached_address:
            return cached_address

        wait_seconds = 1.05 - (monotonic() - _NOMINATIM_LAST_REQUEST_AT)
        if wait_seconds > 0:
            sleep(wait_seconds)
        _NOMINATIM_LAST_REQUEST_AT = monotonic()
        query = urlencode({
            "format": "jsonv2",
            "lat": lat_key,
            "lon": lon_key,
            "zoom": 18,
            "addressdetails": 1,
            "accept-language": "vi",
        })
        result = _json_get(
            f"https://nominatim.openstreetmap.org/reverse?{query}",
            user_agent="QuickBite/1.0 (customer delivery address lookup)",
        )
        if not isinstance(result, dict):
            raise BadRequestException(message="Không xác định được địa chỉ tại ghim đã chọn. Hãy ghim vị trí khác.")
        address = str(result.get("display_name") or "").strip()
        if not address:
            raise BadRequestException(message="Không xác định được địa chỉ tại ghim đã chọn. Hãy ghim vị trí khác.")
        _REVERSE_GEOCODE_CACHE[cache_key] = address[:500]
        if len(_REVERSE_GEOCODE_CACHE) > 1024:
            _REVERSE_GEOCODE_CACHE.pop(next(iter(_REVERSE_GEOCODE_CACHE)))
        return _REVERSE_GEOCODE_CACHE[cache_key]


def quote_delivery(db, latitude: float, longitude: float, servings: int) -> dict:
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
    delivery_address = reverse_geocode_delivery_point(latitude, longitude)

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
    return {
        "distance_km": distance,
        "delivery_fee": fee,
        "free_shipping": fee == 0,
        "message": reason,
        "delivery_address": delivery_address,
        "delivery_latitude": latitude,
        "delivery_longitude": longitude,
    }

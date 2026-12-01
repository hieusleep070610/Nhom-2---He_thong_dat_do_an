from __future__ import annotations

import json
from decimal import Decimal, ROUND_CEILING, ROUND_HALF_UP
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from app.core.exceptions import BadRequestException
from app.models.store_setting import StoreSetting

FREE_DISTANCE_KM = Decimal("10")
MAX_DELIVERY_DISTANCE_KM = Decimal("50")
FREE_ORDER_SERVINGS = 10
FREE_BULK_DISTANCE_KM = Decimal("20")
BASE_DELIVERY_FEE = Decimal("15000")
BASE_FEE_DISTANCE_KM = Decimal("2")
ADDITIONAL_FEE_PER_KM = Decimal("4000")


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

    if exact_distance < FREE_DISTANCE_KM:
        fee, reason = Decimal("0"), "Miễn phí trong phạm vi dưới 10 km."
    elif servings > FREE_ORDER_SERVINGS and exact_distance <= FREE_BULK_DISTANCE_KM:
        fee, reason = Decimal("0"), "Đơn trên 10 suất được miễn phí trong phạm vi 20 km."
    elif servings > FREE_ORDER_SERVINGS:
        additional_km = (exact_distance - FREE_BULK_DISTANCE_KM).to_integral_value(rounding=ROUND_CEILING)
        fee = additional_km * ADDITIONAL_FEE_PER_KM
        reason = "Đơn trên 10 suất miễn phí 20 km đầu, sau đó 4.000₫ cho mỗi km tiếp theo."
    else:
        charged_km = max(Decimal("0"), exact_distance - BASE_FEE_DISTANCE_KM)
        additional_km = charged_km.to_integral_value(rounding=ROUND_CEILING)
        fee = BASE_DELIVERY_FEE + additional_km * ADDITIONAL_FEE_PER_KM
        reason = "Phí gồm 15.000₫ cho 2 km đầu và 4.000₫ cho mỗi km tiếp theo."
    distance = exact_distance.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return {
        "distance_km": distance,
        "delivery_fee": fee,
        "free_shipping": fee == 0,
        "message": reason,
        "delivery_latitude": latitude,
        "delivery_longitude": longitude,
    }

from sqlalchemy import Column, DateTime, Integer, String, func

from app.database.db import Base


class DeliveryGeocodeCache(Base):
    __tablename__ = "delivery_geocode_cache"

    cache_key = Column(String(32), primary_key=True)
    address = Column(String(500), nullable=False)
    created_at = Column(DateTime, nullable=False, server_default=func.current_timestamp())


class DeliveryGeocodeRateLimit(Base):
    __tablename__ = "delivery_geocode_rate_limit"

    id = Column(Integer, primary_key=True)
    next_request_at = Column(DateTime, nullable=True)

from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy_utils import create_database, database_exists

from app.core.config import settings

engine = create_engine(settings.DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(autoflush=False, autocommit=False, bind=engine)
Base = declarative_base()


def init_db() -> None:
    """Tạo database (nếu chưa có) và các bảng còn thiếu."""
    from app import models  # noqa: F401 - đăng ký model trước create_all

    if not database_exists(engine.url):
        create_database(engine.url)
    Base.metadata.create_all(bind=engine)
    from app.services.role_service import seed_roles_and_assign_users
    from app.models.store_setting import StoreSetting
    from app.models.delivery_geocoding import DeliveryGeocodeRateLimit

    with SessionLocal() as db:
        seed_roles_and_assign_users(db)
        if db.query(StoreSetting).filter(StoreSetting.id == 1).first() is None:
            db.add(StoreSetting(
                id=1,
                address="Số 310/3, Ngọc Đại, Xã Đại Mỗ, Huyện Từ Liêm, Đại Mỗ, Hà Nội, Việt Nam",
                latitude=20.9869444,
                longitude=105.7650000,
            ))
            db.commit()
        if db.query(DeliveryGeocodeRateLimit).filter(DeliveryGeocodeRateLimit.id == 1).first() is None:
            db.add(DeliveryGeocodeRateLimit(id=1))
            db.commit()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

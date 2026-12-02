import os
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy.orm import Session

from app.core.exceptions import BadRequestException, NotFoundException
from app.models.order import Order
from app.models.user import User
from app.models.wallet import WalletModel, WalletTransactionModel
from app.schemas.wallet import WalletCreate
from app.services.refund_service import payment_key

MIN_TOPUP = Decimal("10000")             # tối thiểu mỗi lần
MAX_TOPUP = Decimal("5000000")           # tối đa mỗi lần
DAILY_TOPUP_LIMIT = Decimal("10000000")  # tối đa nạp trong 1 ngày
MAX_WALLET_BALANCE = Decimal("20000000") # số dư ví tối đa
TOPUP_TYPE = "TOPUP"
MAX_TOPUPS_PER_DAY = 5                   # tối đa số lần nạp trong 1 ngày
TOPUP_COOLDOWN_SECONDS = 60              # giãn cách tối thiểu giữa 2 lần nạp
VN_TZ = timezone(timedelta(hours=7))


def _vn_day_start_utc():
    """0h hôm nay theo giờ Việt Nam, đổi sang UTC không kèm múi giờ (khớp cách DB đang lưu created_at)."""
    now_vn = datetime.now(VN_TZ)
    start_vn = now_vn.replace(hour=0, minute=0, second=0, microsecond=0)
    return start_vn.astimezone(timezone.utc).replace(tzinfo=None)


def get_wallet_by_id(db: Session, wallet_id: int):
    return db.query(WalletModel).filter(WalletModel.id == wallet_id).first()


def get_wallet_by_user_id(db: Session, user_id: int):
    return db.query(WalletModel).filter(WalletModel.user_id == user_id).first()


def create_wallet(db: Session, wallet_in: WalletCreate):
    if db.query(WalletModel).filter(WalletModel.user_id == wallet_in.user_id).first():
        raise BadRequestException(message=f"Người dùng {wallet_in.user_id} đã có ví rồi!")

    db_wallet = WalletModel(
        user_id=wallet_in.user_id,
        balance=Decimal("0.00"),
        status="ACTIVE",
    )
    db.add(db_wallet)
    db.commit()
    db.refresh(db_wallet)
    return db_wallet


def update_wallet(db: Session, wallet_id: int, status: str = None):
    wallet = get_wallet_by_id(db, wallet_id)
    if not wallet:
        raise NotFoundException(message="Không tìm thấy ví")

    if status:
        wallet.status = status
    db.commit()
    db.refresh(wallet)
    return wallet


def topup_wallet(db: Session, user_id: int, amount: Decimal):
    """Nạp tiền vào ví của user. Chế độ DEMO: không qua cổng thanh toán."""
    if os.getenv("WALLET_DEMO_TOPUP", "true").lower() != "true":
        raise BadRequestException(message="Tính năng nạp tiền trực tuyến chưa được bật.")
    if amount < MIN_TOPUP or amount > MAX_TOPUP:
        raise BadRequestException(message="Số tiền nạp mỗi lần từ 10.000₫ đến 5.000.000₫.")
    if amount % 1000 != 0:
        raise BadRequestException(message="Số tiền nạp phải là bội số của 1.000₫.")

    try:
        # Khóa dòng ví: các lần nạp cùng lúc phải xếp hàng, không qua mặt được hạn mức
        wallet = (
            db.query(WalletModel)
            .filter(WalletModel.user_id == user_id)
            .with_for_update()
            .first()
        )
        if not wallet:
            raise NotFoundException(message="Tài khoản chưa có ví điện tử.")
        if (wallet.status or "").strip().casefold() != "active":
            raise BadRequestException(message="Ví điện tử hiện không hoạt động.")

        # Đọc các lần nạp hôm nay bằng locking read (FOR UPDATE) để thấy cả giao dịch vừa commit
        # của request song song, không bị snapshot cũ của transaction che mất.
        today_rows = (
            db.query(WalletTransactionModel.amount_money, WalletTransactionModel.created_at)
            .filter(
                WalletTransactionModel.wallet_id == wallet.id,
                WalletTransactionModel.type_transaction == TOPUP_TYPE,
                WalletTransactionModel.created_at >= _vn_day_start_utc(),
            )
            .with_for_update()
            .all()
        )

        # Giãn cách giữa hai lần nạp (chống bấm liên tục)
        if today_rows:
            last_time = max(r.created_at for r in today_rows)
            now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
            wait = TOPUP_COOLDOWN_SECONDS - int((now_utc - last_time).total_seconds())
            if wait > 0:
                raise BadRequestException(message=f"Bạn vừa nạp tiền. Vui lòng thử lại sau {wait} giây.")

        # Số lần nạp tối đa trong ngày
        if len(today_rows) >= MAX_TOPUPS_PER_DAY:
            raise BadRequestException(message=f"Bạn đã nạp tối đa {MAX_TOPUPS_PER_DAY} lần trong hôm nay.")

        # Tổng tiền nạp tối đa trong ngày
        topped_today = sum((Decimal(r.amount_money) for r in today_rows), Decimal("0"))
        if topped_today + amount > DAILY_TOPUP_LIMIT:
            raise BadRequestException(message="Vượt hạn mức nạp tiền trong ngày (10.000.000₫).")

        # Trần số dư ví
        if Decimal(wallet.balance) + amount > MAX_WALLET_BALANCE:
            raise BadRequestException(message="Số dư ví sau khi nạp không được vượt quá 20.000.000₫.")

        wallet.balance = Decimal(wallet.balance) + amount
        db.add(
            WalletTransactionModel(
                wallet_id=wallet.id,
                type_transaction=TOPUP_TYPE,
                amount_money=amount,
            )
        )
        db.commit()
        db.refresh(wallet)
        return wallet
    except Exception:
        db.rollback()
        raise


def list_wallet_transactions(db: Session, user_id: int, limit: int = 20):
    limit = max(1, min(limit, 100))
    rows = (
        db.query(WalletTransactionModel)
        .join(WalletModel, WalletModel.id == WalletTransactionModel.wallet_id)
        .filter(WalletModel.user_id == user_id)
        .order_by(WalletTransactionModel.created_at.desc(), WalletTransactionModel.id.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "id": t.id,
            "type": t.type_transaction,
            "amount": t.amount_money,   # thanh toán là số âm, nạp/hoàn là số dương
            "created_at": t.created_at.replace(tzinfo=timezone.utc).isoformat() if t.created_at else None,
        }
        for t in rows
    ]


def process_payment(db: Session, wallet_id: int, order_id: int):
    try:
        order = (
            db.query(Order)
            .filter(Order.id == order_id)
            .with_for_update()
            .first()
        )
        if not order:
            raise NotFoundException(message=f"Không tìm thấy đơn hàng ID {order_id}")

        if order.status == "cancelled":
            raise BadRequestException(message="Đơn hàng đã bị hủy, không thể thanh toán.")
        if order.status not in {"pending", "confirmed"}:
            raise BadRequestException(message="Đơn hàng đã chuyển sang chế biến, không thể thanh toán.")
        if order.payment_status == "paid":
            raise BadRequestException(message="Đơn hàng này đã được thanh toán trước đó.")

        amount = Decimal(order.total_amount)
        already_paid = (
            db.query(WalletTransactionModel)
            .filter(WalletTransactionModel.type_transaction == payment_key(order_id))
            .first()
        )
        if already_paid:
            raise BadRequestException(message="Đơn hàng này đã được thanh toán trước đó.")

        wallet = (
            db.query(WalletModel)
            .filter(WalletModel.id == wallet_id)
            .with_for_update()
            .first()
        )
        if not wallet:
            raise NotFoundException(message="Không tìm thấy ví điện tử.")
        if wallet.user_id != order.user_id:
            raise BadRequestException(message="Ví không thuộc về khách hàng của đơn hàng.")
        if (wallet.status or "").strip().casefold() != "active":
            raise BadRequestException(message="Ví điện tử hiện không hoạt động.")

        if wallet.balance < amount:
            raise BadRequestException(message=f"Số dư không đủ! Cần {amount}, hiện có {wallet.balance}.")

        wallet.balance = Decimal(wallet.balance) - amount
        order.payment_method = "wallet"
        order.payment_status = "paid"
        db.add(
            WalletTransactionModel(
                wallet_id=wallet.id,
                type_transaction=payment_key(order_id),
                amount_money=-amount,
            )
        )
        db.commit()
        db.refresh(wallet)
        return wallet
    except Exception:
        db.rollback()
        raise
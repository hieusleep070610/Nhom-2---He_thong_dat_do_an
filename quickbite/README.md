# QuickBite / Foodie

Ứng dụng đặt món gồm frontend HTML/CSS/JavaScript và backend FastAPI/MySQL.

## Chạy dự án

1. Xem [hướng dẫn backend](backend/README.md) để cấu hình môi trường, MySQL và API.
2. Mở `frontend/index.html` qua VS Code Live Server hoặc HTTP server cục bộ. Địa chỉ backend được cấu hình tại `frontend/js/config/config.js`.
3. Mở `http://127.0.0.1:8000/docs` để xem API và `/api/health` để kiểm tra kết nối database.

Luồng khách hàng đã nối với API cho đăng nhập, xem menu, đặt hàng bằng ví và xem lịch sử. Giao diện quản trị và bếp hiện chỉ là mẫu.

## Đăng ký và đăng nhập

1. Khởi động MySQL và backend theo [hướng dẫn backend](backend/README.md), sau đó kiểm tra `http://127.0.0.1:8000/api/health`.
2. Chạy frontend qua VS Code Live Server bằng cách mở `frontend/index.html`. Không mở bằng `file://`. API mặc định là `http://127.0.0.1:8000/api` trong `frontend/js/config/config.js`; nếu đổi địa chỉ frontend/backend, cập nhật `CORS_ORIGINS` trong `backend/.env` cho đúng origin. Mẫu `.env.example` có sẵn origin cho Live Server cổng 5500 và 5501.
3. Mở trang [đăng ký](frontend/pages/customer/register.html), nhập họ tên, email, số điện thoại và mật khẩu. Email phải chưa được sử dụng; số điện thoại bắt đầu bằng `0` và có 9–11 chữ số; mật khẩu tối thiểu 8 ký tự. Đăng ký thành công sẽ tự đăng nhập với quyền khách hàng và chuyển đến trang hồ sơ.
4. Mở trang [đăng nhập](frontend/pages/customer/login.html), nhập email hoặc số điện thoại cùng mật khẩu đã đăng ký. Tùy chọn “Ghi nhớ đăng nhập” quyết định lưu phiên trong trình duyệt. Sau khi đăng nhập, hệ thống chuyển người dùng đến trang phù hợp với vai trò.

Backend cung cấp `POST /api/auth/register` và `POST /api/auth/login`. Chức năng quên mật khẩu hiện chưa được triển khai.

Xem [hướng dẫn frontend](frontend/README.md). Kiểm thử backend: cài `backend/requirements-dev.txt`, sau đó chạy `python -m pytest -q` trong thư mục `backend`.

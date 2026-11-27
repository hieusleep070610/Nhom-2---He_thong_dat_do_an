// Cấu hình chung của frontend.
// Đổi API_BASE_URL nếu backend chạy ở địa chỉ/cổng khác (hoặc khi deploy).
const CONFIG = {
  API_BASE_URL: "http://127.0.0.1:8000/api",
  APP_NAME: "KS25 Base",
};

// Đọc response theo hợp đồng chung của backend, đồng thời giữ lỗi HTTP rõ ràng.
async function readApiResponse(response) {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || (payload?.statusCode != null && payload.statusCode >= 400)) {
    const message = payload?.message || payload?.error || payload?.detail || `Lỗi ${response.status}`;
    const details = Array.isArray(payload?.data)
      ? payload.data.map((item) => `${item.field || item.loc?.at(-1) || "field"}: ${item.msg}`).join("; ")
      : "";
    throw new Error(details ? `${message}: ${details}` : message);
  }
  return payload && Object.hasOwn(payload, "statusCode") && Object.hasOwn(payload, "path")
    ? payload.data
    : payload; // tương thích tạm với API cũ trong lúc chuyển đổi.
}

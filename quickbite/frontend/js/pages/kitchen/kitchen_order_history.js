const historyState = { date: historyToday(), status: "all", orders: [], expanded: new Set() };
const historyStatusLabels = { pending: "Chờ tiếp nhận", confirmed: "Đã tiếp nhận", preparing: "Đang chuẩn bị", ready: "Sẵn sàng nhận", completed: "Hoàn tất", cancelled: "Đã hủy / Từ chối" };

function historyToday() {
  const now = new Date();
  return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
}
function historyEscape(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}
function historyFormatDate(value) {
  if (!value) return "Chưa ghi nhận";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleString("vi-VN");
}
function historyBadge(status) {
  const classes = { pending: "status-pending", confirmed: "status-confirmed", preparing: "status-preparing", ready: "status-ready", completed: "status-completed", cancelled: "status-cancelled" };
  return '<span class="status-badge ' + (classes[status] || "") + '">' + historyEscape(historyStatusLabels[status] || status || "Không rõ") + "</span>";
}
function renderHistory() {
  const list = document.getElementById("historyList");
  const orders = historyState.orders.filter((order) => historyState.status === "all" || order.status === historyState.status);
  if (!orders.length) {
    list.innerHTML = '<div class="kitchen-empty"><strong>Không có đơn phù hợp</strong><span>Thử ngày khác hoặc chọn trạng thái khác.</span></div>';
    return;
  }
  list.innerHTML = orders.map((order) => {
    const id = Number(order.id);
    const expanded = historyState.expanded.has(id);
    const slot = order.pickup_slot?.label || (order.pickup_slot?.start_time ? String(order.pickup_slot.start_time).slice(0, 5) : "Chưa rõ");
    const eventArea = expanded ? '<div class="history-events" data-events-for="' + id + '"><div class="history-event">Đang tải các lần cập nhật…</div></div>' : "";
    return '<article class="history-order-card"><div class="history-order-main"><div><span class="detail-eyebrow">' + historyEscape(order.code || "#" + id) + '</span><div class="history-order-meta">' + historyEscape(order.customer_name) + ' · Nhận ' + historyEscape(slot) + '</div></div>' + historyBadge(order.status) + '</div><div class="history-order-footer"><span>Cập nhật gần nhất: ' + historyEscape(historyFormatDate(order.updated_at)) + '</span><button class="history-toggle" type="button" data-history-order="' + id + '">' + (expanded ? "Ẩn diễn biến" : "Xem diễn biến") + '</button></div>' + eventArea + '</article>';
  }).join("");
  for (const order of orders) if (historyState.expanded.has(Number(order.id))) loadOrderEvents(order.id);
}
async function loadOrderEvents(orderId) {
  const target = document.querySelector('[data-events-for="' + Number(orderId) + '"]');
  if (!target || target.dataset.loaded === "true" || target.dataset.loading === "true") return;
  target.dataset.loading = "true";
  try {
    const payload = await api.get("/orders/" + orderId + "/status-history");
    const events = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];
    target.dataset.loaded = "true";
    if (!events.length) {
      target.innerHTML = '<div class="history-event">Đơn chưa có bản ghi thay đổi trạng thái.</div>';
      return;
    }
    target.innerHTML = "<ol>" + events.map((event) => {
      const label = historyStatusLabels[event.new_status] || event.new_status;
      const old = event.old_status ? "Từ " + (historyStatusLabels[event.old_status] || event.old_status) : "Trạng thái ban đầu";
      return '<li><span>' + historyEscape(label) + '</span><time>' + historyEscape(historyFormatDate(event.changed_at)) + '</time><small>' + historyEscape(old) + "</small></li>";
    }).join("") + "</ol>";
  } catch (error) {
    target.innerHTML = '<div class="history-event history-event-error">Không tải được diễn biến: ' + historyEscape(error.message || "lỗi kết nối") + "</div>";
  } finally {
    target.dataset.loading = "false";
  }
}
async function loadKitchenHistory() {
  const refresh = document.getElementById("historyRefresh");
  const list = document.getElementById("historyList");
  refresh.disabled = true;
  list.innerHTML = '<div class="kitchen-empty">Đang tải lịch sử…</div>';
  try {
    const result = await api.get("/kitchen/orders", { pickup_date: historyState.date });
    historyState.orders = Array.isArray(result) ? result : [];
    historyState.orders.sort((a, b) => new Date(b.updated_at || b.created_at) - new Date(a.updated_at || a.created_at));
    renderHistory();
    const orderId = new URLSearchParams(location.search).get("order_id");
    if (orderId && historyState.orders.some((order) => Number(order.id) === Number(orderId))) {
      historyState.expanded.add(Number(orderId));
      renderHistory();
    }
  } catch (error) {
    list.innerHTML = '<div class="kitchen-empty kitchen-empty-error"><strong>Không tải được lịch sử chế biến</strong><span>' + historyEscape(error.message || "Vui lòng thử lại.") + "</span></div>";
  } finally {
    refresh.disabled = false;
  }
}
document.addEventListener("DOMContentLoaded", () => {
  const dateInput = document.getElementById("historyDate");
  dateInput.value = historyState.date;
  dateInput.addEventListener("change", () => { historyState.date = dateInput.value || historyToday(); historyState.expanded.clear(); loadKitchenHistory(); });
  document.getElementById("historyRefresh").addEventListener("click", loadKitchenHistory);
  document.getElementById("historyTabs").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-status]");
    if (!button) return;
    historyState.status = button.dataset.status;
    document.querySelectorAll("#historyTabs button[data-status]").forEach((tab) => { tab.className = tab === button ? "tab-active" : "tab-inactive"; });
    renderHistory();
  });
  document.getElementById("historyList").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-history-order]");
    if (!button) return;
    const id = Number(button.dataset.historyOrder);
    if (historyState.expanded.has(id)) historyState.expanded.delete(id); else historyState.expanded.add(id);
    renderHistory();
  });
  loadKitchenHistory();
});

const detailState = { date: getDetailToday(), orders: [], updatingOrderId: null };

function getDetailToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function detailEscape(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function detailStatus(status) {
  const labels = {
    pending: ["Chờ tiếp nhận", "status-pending"],
    confirmed: ["Đã tiếp nhận", "status-confirmed"],
    preparing: ["Đang chuẩn bị", "status-preparing"],
    ready: ["Sẵn sàng nhận", "status-ready"],
    completed: ["Hoàn tất", "status-completed"],
    cancelled: ["Đã hủy / Từ chối", "status-cancelled"],
  };
  const [label, className] = labels[String(status || "").toLowerCase()] || [status || "Không rõ", ""];
  return `<span class="status-badge ${className}">${detailEscape(label)}</span>`;
}

function nextKitchenStep(status) {
  return ({
    confirmed: ["preparing", "Bắt đầu chuẩn bị"],
    preparing: ["ready", "Sẵn sàng nhận"],
    ready: ["completed", "Đánh dấu hoàn tất"],
  })[String(status || "").toLowerCase()] || null;
}

function renderKitchenDetails() {
  const root = document.getElementById("orderDetailContent");
  if (!detailState.orders.length) {
    root.innerHTML = '<div class="kitchen-empty"><strong>Chưa có đơn trong ngày này</strong><span>Chọn ngày khác hoặc quay lại hàng đợi bếp.</span></div>';
    return;
  }
  root.innerHTML = detailState.orders.map((order) => {
    const items = Array.isArray(order.items) ? order.items : [];
    const itemsHtml = items.length
      ? items.map((item) => `<li><span><strong>${detailEscape(item.item_name)}</strong><small>${detailEscape(item.item_code || "")}</small></span><b>× ${detailEscape(item.quantity)}</b></li>`).join("")
      : '<li class="detail-no-items">Đơn chưa có thông tin món.</li>';
    const slot = order.pickup_slot;
    const pickup = slot?.label || (slot?.start_time ? String(slot.start_time).slice(0, 5) : "Chưa có khung giờ");
    const nextStep = nextKitchenStep(order.status);
    const action = nextStep
      ? `<button type="button" class="btn-accept" data-detail-status="${nextStep[0]}" data-order-id="${order.id}" ${detailState.updatingOrderId === order.id ? "disabled" : ""}>${detailState.updatingOrderId === order.id ? "Đang cập nhật…" : nextStep[1]}</button>`
      : "";
    return `<article class="kitchen-detail-card">
      <header class="kitchen-detail-heading"><div><span class="detail-eyebrow">ĐƠN BẾP</span><h2>${detailEscape(order.code || `#${order.id}`)}</h2></div>${detailStatus(order.status)}</header>
      <div class="kitchen-detail-meta"><div><span>Khách hàng</span><strong>${detailEscape(order.customer_name)}</strong></div><div><span>Điện thoại</span><strong>${detailEscape(order.customer_phone)}</strong></div><div><span>Giờ nhận</span><strong>${detailEscape(pickup)}</strong></div><div><span>Tổng món</span><strong>${items.reduce((sum, item) => sum + Number(item.quantity || 0), 0)} phần</strong></div></div>
      <div class="kitchen-detail-items"><h3>Món cần chuẩn bị</h3><ul>${itemsHtml}</ul></div>
      ${order.note ? `<p class="kitchen-detail-note"><strong>Ghi chú:</strong> ${detailEscape(order.note)}</p>` : ""}
      <footer class="kitchen-detail-footer"><span>Tổng đơn</span><strong>${Number(order.total_amount || 0).toLocaleString("vi-VN")}đ</strong><a href="order_status.html?order_id=${encodeURIComponent(order.id)}">Xem lịch sử đơn →</a>${action}</footer>
    </article>`;
  }).join("");
}

async function updateKitchenDetailStatus(orderId, newStatus) {
  detailState.updatingOrderId = Number(orderId);
  renderKitchenDetails();
  const feedback = document.getElementById("detailFeedback");
  try {
    const result = await api.patch(`/kitchen/orders/${orderId}/status`, { new_status: newStatus });
    feedback.textContent = result?.message || "Đã cập nhật trạng thái đơn.";
    feedback.className = "kitchen-feedback show success";
    await loadKitchenDetails();
  } catch (error) {
    feedback.textContent = error.message || "Không thể cập nhật trạng thái đơn.";
    feedback.className = "kitchen-feedback show error";
  } finally {
    detailState.updatingOrderId = null;
    renderKitchenDetails();
  }
}

async function loadKitchenDetails() {
  const button = document.getElementById("detailRefresh");
  const root = document.getElementById("orderDetailContent");
  button.disabled = true;
  try {
    const orders = await api.get("/kitchen/orders", { pickup_date: detailState.date });
    detailState.orders = Array.isArray(orders) ? orders : [];
    detailState.orders.sort((a, b) => String(a.pickup_slot?.start_time || "").localeCompare(String(b.pickup_slot?.start_time || "")));
    renderKitchenDetails();
    document.getElementById("detailFeedback").className = "kitchen-feedback";
  } catch (error) {
    root.innerHTML = `<div class="kitchen-empty kitchen-empty-error"><strong>Không tải được chi tiết đơn</strong><span>${detailEscape(error.message || "Vui lòng thử lại.")}</span></div>`;
  } finally {
    button.disabled = false;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const dateInput = document.getElementById("detailDate");
  dateInput.value = detailState.date;
  dateInput.addEventListener("change", () => { detailState.date = dateInput.value || getDetailToday(); loadKitchenDetails(); });
  document.getElementById("detailRefresh").addEventListener("click", loadKitchenDetails);
  document.getElementById("orderDetailContent").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-detail-status][data-order-id]");
    if (button && !button.disabled) updateKitchenDetailStatus(button.dataset.orderId, button.dataset.detailStatus);
  });
  loadKitchenDetails();
});

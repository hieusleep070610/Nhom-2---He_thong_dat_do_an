const pickupDate = document.getElementById("pickup-date");
const timeSlots = document.getElementById("time-slots");
const slotStatus = document.getElementById("slot-status");
const pickupSummary = document.getElementById("pickup-summary");
const confirmButton = document.getElementById("btn-confirm");
const state = { slotId: null, slotLabel: "", slots: [], remaining: {}, loading: false, wallet: null, customer: null, notice: "", deliveryMap: null, deliveryMarker: null, deliveryPoint: null, deliveryQuote: null, quoteRequestId: 0 };
const PENDING_ORDER_KEY = "foodie_pending_order";

function todayString(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function escapeHtml(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}
function money(value) { return `${Number(value).toLocaleString("vi-VN")}đ`; }
function cartNow() { return typeof readCart === "function" ? readCart() : []; }
function totalServings() { return cartNow().reduce((sum, item) => sum + (Number(item.qty) || 0), 0); }
function formatDate(value) {
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}
function getToken() {
  return localStorage.getItem("access_token") || sessionStorage.getItem("access_token");
}
function slotIsPast(slot) {
  if (pickupDate.value !== todayString()) return false;
  const [hour, minute] = String(slot.end_time).slice(0, 5).split(":").map(Number);
  const end = new Date(); end.setHours(hour, minute, 0, 0);
  return end <= new Date();
}
function renderSummary() {
  const cart = cartNow();
  const subtotal = cart.reduce((sum, item) => sum + Number(item.unitPrice || 0) * Number(item.qty || 0), 0);
  const shipping = Number(state.deliveryQuote?.delivery_fee || 0);
  document.getElementById("checkout-subtotal").textContent = money(subtotal);
  document.getElementById("checkout-shipping").textContent = state.deliveryQuote ? money(shipping) : "Chọn vị trí";
  document.getElementById("checkout-total").textContent = money(subtotal + shipping);
  document.getElementById("checkout-lines").innerHTML = cart.length ? cart.map((item) => `
    <article class="ck-line"><div class="cart-thumb ${item.tone === "green" ? "art-green" : "art-peach"}">${item.image_url ? `<img class="cart-dish-image" src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.name)}" loading="lazy">` : '<div class="no-image no-image--compact" role="img" aria-label="No image"><span aria-hidden="true">▧</span><small>No image</small></div>'}</div>
      <div><strong>${escapeHtml(item.name)} × ${Number(item.qty) || 0}</strong><small>Size ${escapeHtml(({small:"nhỏ",medium:"vừa",large:"lớn"})[item.size] || "vừa")}</small>${item.toppings?.length ? `<small>${escapeHtml(item.toppings.join(" · "))}</small>` : ""}<small class="ck-remaining" hidden></small><span>${money(Number(item.unitPrice || 0) * Number(item.qty || 0))}</span></div>
    </article>`).join("") : '<p class="cart-empty">Giỏ hàng đang trống.</p>';
  document.querySelectorAll("#checkout-lines .cart-dish-image").forEach((image) => image.addEventListener("error", () => {
    const fallback = document.createElement("div"); fallback.className = "no-image no-image--compact"; fallback.setAttribute("role", "img"); fallback.setAttribute("aria-label", "No image"); fallback.innerHTML = '<span aria-hidden="true">▧</span><small>No image</small>'; image.replaceWith(fallback);
  }, { once: true }));
  renderSlots();
}
async function loadDeliveryMap() {
  const status = document.getElementById("delivery-location-status");
  if (!window.L) { status.textContent = "Không tải được bản đồ. Vui lòng tải lại trang."; return; }
  try {
    const store = await api.get("/delivery/store-location");
    if (!store.configured) { status.textContent = "Cửa hàng chưa cấu hình vị trí giao hàng. Vui lòng liên hệ quản trị viên."; return; }
    state.deliveryMap = L.map("delivery-map").setView([store.latitude, store.longitude], 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(state.deliveryMap);
    L.marker([store.latitude, store.longitude], { title: "Vị trí cửa hàng" }).addTo(state.deliveryMap).bindPopup("Cửa hàng");
    state.deliveryMap.on("click", (event) => {
      if (state.deliveryMarker) state.deliveryMarker.setLatLng(event.latlng);
      else {
        state.deliveryMarker = L.marker(event.latlng, { draggable: true, title: "Điểm giao hàng" }).addTo(state.deliveryMap);
        state.deliveryMarker.on("dragend", (dragEvent) => {
          const point = dragEvent.target.getLatLng();
          setDeliveryPoint(point.lat, point.lng);
        });
      }
      setDeliveryPoint(event.latlng.lat, event.latlng.lng);
    });
    status.textContent = "Chạm hoặc nhấp vào bản đồ để ghim điểm giao hàng.";
  } catch (error) { status.textContent = error.message || "Không tải được vị trí cửa hàng."; }
}
function setDeliveryPoint(latitude, longitude) {
  state.deliveryPoint = { latitude, longitude };
  state.deliveryQuote = null;
  document.getElementById("checkout-address").value = "";
  document.getElementById("delivery-location-status").textContent = "Đã ghim vị trí. Đang xác định địa chỉ và tính phí…";
  renderSummary();
  refreshDeliveryQuote();
}
async function refreshDeliveryQuote() {
  const requestId = ++state.quoteRequestId;
  state.deliveryQuote = null;
  renderSummary();
  if (!state.deliveryPoint || !cartNow().length || !getToken()) return;
  const status = document.getElementById("delivery-location-status");
  status.textContent = "Đang tính quãng đường và phí giao hàng…";
  try {
    const quote = await api.post("/delivery/quote", { ...state.deliveryPoint, servings: totalServings() });
    if (requestId !== state.quoteRequestId) return;
    if (!quote.delivery_address) throw new Error("Không xác định được địa chỉ tại ghim đã chọn. Hãy chọn lại vị trí.");
    state.deliveryQuote = quote;
    document.getElementById("checkout-address").value = quote.delivery_address;
    status.textContent = `${quote.message} Quãng đường ${Number(quote.distance_km).toLocaleString("vi-VN")} km.`;
  } catch (error) {
    if (requestId !== state.quoteRequestId) return;
    status.textContent = error.message || "Không tính được phí giao hàng.";
  }
  renderSummary();
}
function renderSlots() {
  const validSlots = state.slots.filter((slot) => slot.is_active && !slot.is_full && !slotIsPast(slot)
    && Number(slot.remaining_servings) >= totalServings());
  const selected = state.slots.find((slot) => Number(slot.pickup_slot_id) === state.slotId);
  if (!selected || !validSlots.includes(selected)) state.slotId = null;
  updateRemainingLabels();
  pickupSummary.textContent = state.slotId
    ? `${formatDate(pickupDate.value)} · ${state.slotLabel}` : "Chưa chọn";
  if (state.loading) slotStatus.textContent = "Đang tải khung giờ và số suất còn lại…";
  else if (state.notice) slotStatus.textContent = state.notice;
  else if (!state.slots.length) slotStatus.textContent = slotStatus.dataset.error || "Ngày này chưa có khung giờ nhận món.";
  else if (!validSlots.length) slotStatus.textContent = "Không còn khung giờ hợp lệ đủ chỗ cho giỏ hàng.";
  else slotStatus.textContent = `Chọn khung giờ · ${validSlots.length} khung đủ chỗ`;
  timeSlots.innerHTML = state.slots.map((slot) => {
    const label = `${String(slot.start_time).slice(0, 5)}–${String(slot.end_time).slice(0, 5)}`;
    let status = "Còn chỗ";
    if (!slot.is_active) status = "Ngừng hoạt động";
    else if (slotIsPast(slot)) status = "Đã qua";
    else if (slot.is_full || Number(slot.remaining_servings) <= 0) status = "Đã đầy";
    else if (Number(slot.remaining_servings) < totalServings()) status = "Không đủ chỗ";
    const disabled = status !== "Còn chỗ";
    return `<button type="button" role="option" class="ck-slot ${Number(slot.pickup_slot_id) === state.slotId ? "is-selected" : ""} ${disabled ? "is-unavailable" : ""}"
      data-slot-id="${Number(slot.pickup_slot_id)}" ${disabled ? "disabled" : ""} aria-selected="${Number(slot.pickup_slot_id) === state.slotId}">
      <strong>${escapeHtml(label)}</strong><small>${escapeHtml(status)} · ${Number(slot.remaining_servings) || 0} suất</small></button>`;
  }).join("");
}
function updateRemainingLabels() {
  const cart = cartNow();
  document.querySelectorAll("#checkout-lines .ck-remaining").forEach((label, index) => {
    const item = cart[index];
    const remaining = item ? state.remaining[item.dish_id] : null;
    label.hidden = !state.slotId || remaining == null;
    if (label.hidden) return;
    const insufficient = Number(remaining) < Number(item.qty);
    label.textContent = `Còn ${Number(remaining)} suất trong ngày${insufficient ? " · Không đủ số lượng" : ""}`;
    label.classList.toggle("is-insufficient", insufficient);
  });
}
async function loadDateData({ preserveNotice = false } = {}) {
  state.loading = true; state.slots = []; state.remaining = {}; state.slotId = null; slotStatus.dataset.error = "";
  if (!preserveNotice) state.notice = "";
  renderSlots();
  try {
    const [menuResponse, slotResponse] = await Promise.all([
      fetch(`${CONFIG.API_BASE_URL}/menu/daily-menus/remaining?menu_date=${encodeURIComponent(pickupDate.value)}`),
      fetch(`${CONFIG.API_BASE_URL}/menu/pickup-slots?service_date=${encodeURIComponent(pickupDate.value)}`),
    ]);
    if (!menuResponse.ok || !slotResponse.ok) throw new Error("Không lấy được dữ liệu ngày nhận từ máy chủ.");
    const [menuPayload, slotPayload] = await Promise.all([menuResponse.json(), slotResponse.json()]);
    const menu = menuPayload?.statusCode ? menuPayload.data : menuPayload;
    const slotData = slotPayload?.statusCode ? slotPayload.data : slotPayload;
    if (!menu || !Array.isArray(menu.items) || !slotData || !Array.isArray(slotData.slots)) {
      throw new Error("Dữ liệu ngày nhận không đúng định dạng.");
    }
    state.slots = slotData.slots;
    state.remaining = Object.fromEntries(menu.items.map((item) => [Number(item.dish_id), Number(item.remaining_quantity || 0)]));
    if (!menu.items.length) slotStatus.dataset.error = "Ngày này chưa có thực đơn.";
  } catch (error) {
    slotStatus.dataset.error = error.message || "Không tải được dữ liệu. Hãy thử lại.";
  } finally { state.loading = false; renderSlots(); }
}
async function loadCustomerAndWallet() {
  const balanceLabel = document.getElementById("checkout-wallet-balance");
  const addressStatus = document.getElementById("checkout-address-status");
  if (!getToken()) {
    balanceLabel.textContent = "Đăng nhập để thanh toán bằng ví.";
    addressStatus.textContent = "Địa chỉ giao hàng sẽ được xác định theo ghim trên bản đồ.";
    return;
  }
  try {
    const user = await api.get("/auth/me");
    state.customer = user;
    document.getElementById("checkout-name").value = user.full_name || "";
    document.getElementById("checkout-phone").value = user.phone || "";
    addressStatus.textContent = user.address
      ? "Địa chỉ hồ sơ không quyết định điểm giao. Hãy ghim vị trí giao trên bản đồ."
      : "Hãy ghim vị trí giao trên bản đồ để hệ thống xác định địa chỉ.";
  } catch (error) {
    if (error.status === 401) balanceLabel.textContent = "Phiên đăng nhập hết hạn. Hãy đăng nhập lại.";
    addressStatus.textContent = "Không tải được hồ sơ. Hãy ghim vị trí trên bản đồ để xác định địa chỉ giao.";
  }
  try {
    const wallet = await api.get("/wallets/mine");
    if (wallet.status?.toLowerCase() !== "active") {
      state.wallet = null;
      balanceLabel.textContent = "Ví hiện không hoạt động.";
      return;
    }
    state.wallet = wallet;
    balanceLabel.textContent = `Số dư khả dụng: ${money(wallet.balance)}`;
  } catch (error) {
    state.wallet = null;
    balanceLabel.textContent = error.status === 404 ? "Tài khoản chưa có ví điện tử." : error.message;
  }
}
function pendingIdempotencyKey(payload) {
  const serialized = JSON.stringify(payload);
  try {
    const saved = JSON.parse(sessionStorage.getItem(PENDING_ORDER_KEY) || "null");
    if (saved && saved.payload === serialized && saved.key) return saved.key;
  } catch (error) { /* replace unreadable saved state */ }
  const key = globalThis.crypto?.randomUUID?.()
    || `web-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  sessionStorage.setItem(PENDING_ORDER_KEY, JSON.stringify({ payload: serialized, key }));
  return key;
}

pickupDate.min = todayString();
const maxDate = new Date(); maxDate.setDate(maxDate.getDate() + 7);
pickupDate.max = todayString(maxDate); pickupDate.value = todayString();
pickupDate.addEventListener("change", () => {
  if (!pickupDate.value || pickupDate.value < pickupDate.min || pickupDate.value > pickupDate.max) pickupDate.value = pickupDate.min;
  loadDateData();
});
timeSlots.addEventListener("click", (event) => {
  const button = event.target.closest("[data-slot-id]");
  if (!button || button.disabled) return;
  const slot = state.slots.find((item) => Number(item.pickup_slot_id) === Number(button.dataset.slotId));
  if (!slot) return;
  state.slotId = Number(slot.pickup_slot_id);
  state.slotLabel = `${String(slot.start_time).slice(0, 5)}–${String(slot.end_time).slice(0, 5)}`;
  renderSlots();
});
document.getElementById("pay-methods").addEventListener("change", (event) => {
  document.querySelectorAll(".ck-pay").forEach((row) => row.classList.toggle("is-selected", row.contains(event.target) && event.target.checked));
});
document.getElementById("btn-save-address").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  const address = state.deliveryQuote?.delivery_address || "";
  const status = document.getElementById("checkout-address-status");
  if (!address) { status.textContent = "Hãy ghim vị trí và đợi hệ thống xác định địa chỉ trước khi lưu."; return; }
  if (!getToken()) { status.textContent = "Hãy đăng nhập để lưu địa chỉ."; return; }
  button.disabled = true;
  try {
    state.customer = await api.put("/auth/me", { address });
    document.getElementById("checkout-address").value = state.customer.address || "";
    status.textContent = "Địa chỉ đã được lưu vào trang cá nhân.";
  } catch (error) {
    status.textContent = error.message || "Không thể lưu địa chỉ.";
  } finally { button.disabled = false; }
});
confirmButton.addEventListener("click", async () => {
  const cart = cartNow();
  if (!getToken()) { showToast("Hãy đăng nhập trước khi đặt hàng.", "error"); return; }
  if (!cart.length) { showToast("Giỏ hàng đang trống.", "error"); return; }
  const deliveryAddress = state.deliveryQuote?.delivery_address || "";
  if (!deliveryAddress) { showToast("Hãy ghim vị trí giao hàng và chờ hệ thống xác định địa chỉ.", "error"); return; }
  if (cart.some((item) => !Number.isInteger(Number(item.dish_id)) || Number(item.dish_id) < 1)) {
    showToast("Giỏ hàng có món thiếu mã. Hãy xóa món đó và thêm lại từ thực đơn.", "error"); return;
  }
  if (cart.some((item) => !Number.isInteger(Number(item.qty)) || Number(item.qty) < 1 || Number(item.qty) > 10)) {
    showToast("Mỗi món chỉ đặt được từ 1 đến 10 suất.", "error"); return;
  }
  if (!pickupDate.value || pickupDate.value < pickupDate.min) { showToast("Hãy chọn ngày nhận hợp lệ.", "error"); return; }
  const slot = state.slots.find((item) => Number(item.pickup_slot_id) === state.slotId);
  if (!slot || !slot.is_active || slot.is_full || slotIsPast(slot) || Number(slot.remaining_servings) < totalServings()) {
    showToast("Khung giờ đã chọn không còn đủ chỗ. Hãy tải lại ngày nhận.", "error"); await loadDateData(); return;
  }
  const paymentMethod = document.querySelector('input[name="pay"]:checked')?.value;
  if (!['wallet', 'cod'].includes(paymentMethod)) { showToast("Hãy chọn phương thức thanh toán.", "error"); return; }
  if (paymentMethod === "wallet" && !state.wallet) { showToast("Cần có ví điện tử hoạt động để thanh toán.", "error"); return; }

  const orderRequest = {
    pickup_date: pickupDate.value,
    pickup_slot_id: state.slotId,
    items: cart.map((item) => ({ dish_id: Number(item.dish_id), quantity: Number(item.qty), toppings: item.toppings || [], size: ["small", "medium", "large"].includes(item.size) ? item.size : "medium" })),
    payment_method: paymentMethod,
    delivery_address: deliveryAddress,
    delivery_instructions: document.getElementById("checkout-delivery-instructions").value.trim() || null,
    delivery_quote_token: state.deliveryQuote?.quote_token,
    delivery_latitude: state.deliveryPoint?.latitude,
    delivery_longitude: state.deliveryPoint?.longitude,
    note: document.getElementById("checkout-note").value.trim() || null,
  };
  if (!state.deliveryPoint || !state.deliveryQuote?.quote_token) { showToast("Hãy ghim điểm giao hàng và chờ hệ thống tính phí trước khi đặt.", "error"); return; }
  confirmButton.disabled = true;
  const originalText = confirmButton.textContent;
  confirmButton.textContent = "Đang tạo đơn…";
  try {
    const order = await api.post("/orders", orderRequest, {
      headers: { "Idempotency-Key": pendingIdempotencyKey(orderRequest) },
    });
    writeCart([]);
    sessionStorage.removeItem(PENDING_ORDER_KEY);
    showToast(`Đặt hàng thành công · ${order.order_code} · ${money(order.total_amount)}`, "success");
    setTimeout(() => { window.location.href = "orders.html"; }, 900);
  } catch (error) {
    const details = error.data?.details;
    const code = details?.code;
    if (code === "INVALID_DELIVERY_QUOTE") {
      state.deliveryQuote = null;
      renderSummary();
      await refreshDeliveryQuote();
      showToast("Báo giá giao hàng đã hết hạn. Hệ thống đã tính lại, vui lòng xác nhận đơn lần nữa.", "error");
      return;
    }
    if (code === "INSUFFICIENT_SERVINGS") {
      const unavailable = (details.dishes || []).filter((dish) => !dish.enough);
      const dishNames = unavailable.map((dish) => dish.dish_name).filter(Boolean);
      state.notice = dishNames.length
        ? `${dishNames.join(", ")} đã hết hoặc không còn đủ suất. Hãy giảm số lượng, xóa món đó hoặc chọn ngày khác.`
        : "Món trong giỏ đã hết hoặc không còn đủ suất. Hãy giảm số lượng, xóa món đó hoặc chọn ngày khác.";
    } else if (code === "SLOT_FULL") {
      state.notice = "Khung giờ vừa đầy trước khi đơn được xác nhận. Hãy chọn khung giờ khác còn chỗ.";
    } else if (code === "INSUFFICIENT_INGREDIENTS") {
      state.notice = "Nguyên liệu cho món trong giỏ vừa hết. Hãy chọn món khác hoặc thử lại sau.";
    }
    showToast(state.notice || error.message || "Không thể tạo đơn. Hãy thử lại.", "error");
    if (["INSUFFICIENT_SERVINGS", "SLOT_FULL", "INSUFFICIENT_INGREDIENTS"].includes(code)) {
      await loadDateData({ preserveNotice: true });
    }
  } finally {
    confirmButton.disabled = false;
    confirmButton.textContent = originalText;
  }
});
window.addEventListener("storage", (event) => { if (event.key === "foodie_cart") { renderSummary(); refreshDeliveryQuote(); } });
renderSummary();
loadDateData();
loadCustomerAndWallet();
loadDeliveryMap();

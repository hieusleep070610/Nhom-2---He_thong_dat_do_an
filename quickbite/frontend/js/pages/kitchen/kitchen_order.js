(() => {
    const API_BASE = "http://127.0.0.1:8000/api";

    // Bộ lọc & danh sách
    const dateInput = document.getElementById("filterDate");
    const statusSelect = document.getElementById("filterStatus");
    const pickupTimeSelect = document.getElementById("filterPickupTime");
    const resetBtn = document.getElementById("resetFiltersBtn");
    const searchInput = document.querySelector(".search-input-top");
    const queueList = document.querySelector("#queueView .queue-list");
    const tabs = Array.from(document.querySelectorAll(".queue-tabs span"));
    const navItems = Array.from(document.querySelectorAll(".sidebar .nav-item"));
    const views = Array.from(document.querySelectorAll(".view-section"));
    const feedbackBanner = document.getElementById("kitchenFeedbackBanner");

    // 4 thẻ thống kê
    const statNewCount = document.getElementById("statNewCount");
    const statPreparingCount = document.getElementById("statPreparingCount");
    const statLateCount = document.getElementById("statLateCount");
    const statCompletedCount = document.getElementById("statCompletedCount");

    // Chi tiết chế biến
    const detailOrderCode = document.getElementById("detailOrderCode");
    const detailPickupTime = document.getElementById("detailPickupTime");
    const detailKitchenNote = document.getElementById("detailKitchenNote");
    const detailOrderStatus = document.getElementById("detailOrderStatus");
    const detailDishList = document.getElementById("detailDishList");
    const backToQueueBtn = document.getElementById("backToQueueBtn");
    const startPrepBtn = document.getElementById("startPrepBtn");
    const markReadyBtn = document.getElementById("markReadyBtn");

    // Modal từ chối đơn
    const rejectModal = document.getElementById("rejectReasonModal");
    const rejectModalBackdrop = document.getElementById("rejectModalBackdrop");
    const rejectModalOrderInfo = document.getElementById("rejectModalOrderInfo");
    const rejectReasonInput = document.getElementById("rejectReasonInput");
    const rejectReasonError = document.getElementById("rejectReasonError");
    const cancelRejectBtn = document.getElementById("cancelRejectBtn");
    const confirmRejectBtn = document.getElementById("confirmRejectBtn");

    function getLocalTodayStr() {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, "0");
        const d = String(now.getDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
    }

    const todayStr = getLocalTodayStr();
    if (dateInput && !dateInput.value) {
        dateInput.value = todayStr;
    }

    let allDayOrders = [];
    let currentFilteredOrders = [];
    let selectedOrderId = null;
    let activeTab = "Đơn mới";
    let pendingRejectOrder = null;
    let busyOrderId = null;

    // Ánh xạ mã khung giờ theo bảng pickup_slots
    const PICKUP_SLOT_MAP = {
        S1: { id: 1, start: "11:30", end: "12:00" },
        S2: { id: 2, start: "12:00", end: "12:30" },
    };

    const PICKUP_SLOT_BY_ID = Object.fromEntries(
        Object.entries(PICKUP_SLOT_MAP).map(([label, info]) => [info.id, { label, ...info }])
    );

    const TIME_SLOTS = {
        morning: [6 * 60, 11 * 60],
        noon: [11 * 60, 14 * 60],
        afternoon: [14 * 60, 18 * 60],
        evening: [18 * 60, 22 * 60],
    };

    const STATUS_LABELS = {
        pending: "Chờ xác nhận",
        confirmed: "Đã xác nhận",
        preparing: "Đang chế biến",
        ready: "Sẵn sàng nhận",
        completed: "Hoàn thành",
        cancelled: "Đã hủy",
    };

    const BADGE_CLASSES = {
        pending: "status-pending",
        confirmed: "status-confirmed",
        cancelled: "status-cancelled",
    };

    function escapeHtml(val) {
        return String(val ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function showFeedback(message, type = "success") {
        if (!feedbackBanner) return;
        feedbackBanner.textContent = message;
        feedbackBanner.className = `kitchen-feedback show ${type}`;
    }

    function clearFeedback() {
        if (!feedbackBanner) return;
        feedbackBanner.textContent = "";
        feedbackBanner.className = "kitchen-feedback";
    }

    function getAuthHeaders() {
        const token =
            localStorage.getItem("access_token") ||
            localStorage.getItem("token") ||
            sessionStorage.getItem("access_token") ||
            "";
        const clean = token.trim().replace(/^"(.*)"$/, "$1");
        return clean
            ? { Authorization: `Bearer ${clean}`, "Content-Type": "application/json" }
            : { "Content-Type": "application/json" };
    }

    function normalizeStatus(raw) {
        return String(raw || "").trim().toLowerCase();
    }

    function formatStatus(status) {
        const key = normalizeStatus(status);
        return STATUS_LABELS[key] || status || "-";
    }

    function getOrderItemCount(order) {
        if (Array.isArray(order?.items) && order.items.length > 0) {
            return order.items.reduce(
                (sum, item) => sum + (Number(item.quantity ?? item.qty ?? 1) || 1),
                0
            );
        }
        return Number(order?.items_count ?? order?.total_items ?? 0);
    }

    function formatErrorDetail(data, statusCode) {
        if (Array.isArray(data?.detail)) {
            return data.detail
                .map((item) => {
                    const loc = Array.isArray(item.loc) ? item.loc.slice(1).join(".") : "";
                    return loc ? `${loc}: ${item.msg}` : item.msg;
                })
                .filter(Boolean)
                .join(" | ");
        }
        return data?.detail || data?.message || `Không thể cập nhật trạng thái (HTTP ${statusCode})`;
    }

    function parseMinutes(val) {
        if (!val) return null;
        const match = String(val).match(/(\d{1,2}):(\d{2})/);
        if (!match) return null;
        return Number(match[1]) * 60 + Number(match[2]);
    }

    function resolveSlotInfo(order) {
        const slotObj =
            order?.pickup_slot && typeof order.pickup_slot === "object"
                ? order.pickup_slot
                : null;

        const rawLabel = String(
            slotObj?.label ||
                order?.slot_label ||
                order?.pickup_slot_label ||
                ""
        ).trim();

        const slotId = Number(order?.pickup_slot_id ?? slotObj?.id);
        const mapped =
            PICKUP_SLOT_MAP[rawLabel] ||
            (Number.isFinite(slotId) ? PICKUP_SLOT_BY_ID[slotId] : null);

        const label = rawLabel || mapped?.label || "";
        const startRaw = slotObj?.start_time || order?.start_time || mapped?.start || "";
        const endRaw = slotObj?.end_time || order?.end_time || mapped?.end || "";
        const start = startRaw ? String(startRaw).slice(0, 5) : "";
        const end = endRaw ? String(endRaw).slice(0, 5) : "";

        return { label, start, end };
    }

    function getPickupTimeText(order, fallback = "--:--") {
        const { label, start, end } = resolveSlotInfo(order);
        const range = start && end ? `${start} - ${end}` : start || "";

        if (label && range) return `${label} (${range})`;
        if (range) return range;
        if (label) return label;

        const direct = order?.pickup_time || order?.time_slot;
        return direct ? String(direct).trim() : fallback;
    }

    function getOrderPickupMinutes(order) {
        const { start } = resolveSlotInfo(order);
        return parseMinutes(start || order?.pickup_time || order?.time_slot || "");
    }

    function extractDateOnly(val) {
        if (!val) return "";
        const match = String(val).match(/(\d{4}-\d{2}-\d{2})/);
        return match ? match[1] : "";
    }

    // Kiểm tra đơn sắp trễ: chưa hoàn thành/hủy và giờ nhận <= hiện tại + 15 phút (hoặc backend gắn cờ is_late)
    function isOrderLate(order) {
        const st = normalizeStatus(order.status);
        if (["ready", "completed", "cancelled"].includes(st)) return false;

        const orderDate = extractDateOnly(order.pickup_date || order.created_at || "");
        if (orderDate && orderDate !== getLocalTodayStr()) return false;

        if (order.is_late === true) return true;

        const pickupMins = getOrderPickupMinutes(order);
        if (pickupMins === null) return false;

        const now = new Date();
        const nowMins = now.getHours() * 60 + now.getMinutes();
        return pickupMins - nowMins <= 15;
    }

    function updateStatsCards(orders) {
        let newCount = 0;
        let prepCount = 0;
        let lateCount = 0;
        let completedCount = 0;

        orders.forEach((o) => {
            const st = normalizeStatus(o.status);
            if (st === "pending" || st === "confirmed") newCount += 1;
            if (st === "preparing") prepCount += 1;
            if (isOrderLate(o)) lateCount += 1;
            if (st === "completed") completedCount += 1;
        });

        if (statNewCount) statNewCount.textContent = String(newCount);
        if (statPreparingCount) statPreparingCount.textContent = String(prepCount);
        if (statLateCount) statLateCount.textContent = String(lateCount);
        if (statCompletedCount) statCompletedCount.textContent = String(completedCount);
    }

    function switchView(viewId) {
        views.forEach((v) => v.classList.toggle("active", v.id === viewId));
        navItems.forEach((nav) => {
            nav.classList.toggle("active", nav.dataset.view === viewId);
        });
    }

    navItems.forEach((nav) => {
        nav.addEventListener("click", (e) => {
            e.preventDefault();
            const targetView = nav.dataset.view;
            if (targetView) switchView(targetView);
            if (targetView === "historyView") renderHistoryFromCache();
        });
    });

    backToQueueBtn?.addEventListener("click", () => switchView("queueView"));

    function matchFilters(order) {
        const selectedStatus = normalizeStatus(statusSelect?.value);
        const slotKey = pickupTimeSelect?.value || "";
        const kw = (searchInput?.value || "").trim().toLowerCase();
        const st = normalizeStatus(order.status);
        const timeText = getPickupTimeText(order, "");

        // 1. Lọc theo trạng thái (ưu tiên dropdown nếu đang chọn cụ thể, nếu để "Tất cả trạng thái" thì lọc theo Tab)
        if (selectedStatus) {
            if (st !== selectedStatus) return false;
        } else {
            if (activeTab === "Đơn mới" && st !== "pending" && st !== "confirmed") return false;
            if (activeTab === "Đang chế biến" && st !== "preparing") return false;
            if (activeTab === "Sắp trễ" && !isOrderLate(order)) return false;
        }

        // 2. Lọc theo khung giờ
        if (slotKey) {
            const mins = getOrderPickupMinutes(order);
            const [start, end] = TIME_SLOTS[slotKey] || [0, 24 * 60];
            if (mins === null || mins < start || mins > end) return false;
        }

        // 3. Lọc theo từ khóa
        if (kw) {
            const haystack = [
                order.code,
                order.order_code,
                order.customer_name,
                order.note,
                formatStatus(order.status),
                timeText,
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
            if (!haystack.includes(kw)) return false;
        }

        return true;
    }

    function openRejectModal(order) {
        if (!rejectModal) return;
        pendingRejectOrder = order;
        const code = order.code || order.order_code || `#${order.id}`;
        const timeText = getPickupTimeText(order);
        if (rejectModalOrderInfo) {
            rejectModalOrderInfo.textContent = `Đơn hàng: ${code} • Giờ nhận: ${timeText}`;
        }
        if (rejectReasonInput) rejectReasonInput.value = "";
        if (rejectReasonError) rejectReasonError.textContent = "";
        rejectModal.classList.remove("hidden");
        rejectModal.setAttribute("aria-hidden", "false");
        rejectReasonInput?.focus();
    }

    function closeRejectModal() {
        if (!rejectModal) return;
        pendingRejectOrder = null;
        if (rejectReasonInput) rejectReasonInput.value = "";
        if (rejectReasonError) rejectReasonError.textContent = "";
        rejectModal.classList.add("hidden");
        rejectModal.setAttribute("aria-hidden", "true");
    }

    rejectModalBackdrop?.addEventListener("click", closeRejectModal);
    cancelRejectBtn?.addEventListener("click", closeRejectModal);

    async function submitDecision(order, action, reason = null) {
        if (!order?.id || busyOrderId !== null) return;
        busyOrderId = order.id;
        clearFeedback();
        renderQueueList(currentFilteredOrders);

        const payload = action === "reject" ? { action: "reject", reason } : { action: "accept" };

        try {
            const res = await fetch(`${API_BASE}/kitchen/orders/${order.id}/decision`, {
                method: "PATCH",
                headers: getAuthHeaders(),
                body: JSON.stringify(payload),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                showFeedback(formatErrorDetail(data, res.status), "error");
                return;
            }
            closeRejectModal();
            const code = order.code || order.order_code || `#${order.id}`;
            showFeedback(
                data.message ||
                    (action === "accept"
                        ? `Đã tiếp nhận đơn ${code} và tạo thông báo cho khách hàng.`
                        : `Đã từ chối đơn ${code} và tạo thông báo cho khách hàng.`),
                "success"
            );
            await fetchOrdersByDate();
        } catch {
            showFeedback("Lỗi kết nối tới máy chủ khi cập nhật quyết định đơn hàng.", "error");
        } finally {
            busyOrderId = null;
            renderQueueList(currentFilteredOrders);
        }
    }

    confirmRejectBtn?.addEventListener("click", async () => {
        if (!pendingRejectOrder) return;
        const reason = (rejectReasonInput?.value || "").trim();
        if (!reason) {
            if (rejectReasonError) rejectReasonError.textContent = "Vui lòng nhập lý do từ chối.";
            rejectReasonInput?.focus();
            return;
        }
        if (rejectReasonError) rejectReasonError.textContent = "";
        await submitDecision(pendingRejectOrder, "reject", reason);
    });

    function renderQueueList(orders) {
        if (!queueList) return;
        if (!orders.length) {
            queueList.innerHTML = `<div class="empty-filter-state">Không có đơn hàng nào khớp với điều kiện lọc.</div>`;
            return;
        }

        queueList.innerHTML = orders
            .map((order, idx) => {
                const code = order.code || order.order_code || `#${order.id}`;
                const count = getOrderItemCount(order);
                const timeText = getPickupTimeText(order);
                const st = normalizeStatus(order.status);
                const statusText = formatStatus(order.status);
                const badgeClass = BADGE_CLASSES[st] || "";
                const isBusy = busyOrderId === order.id;

                const canDecide = st === "pending" || st === "confirmed";
                const actionsHtml = canDecide
                    ? `
                        <div class="queue-item-actions">
                            <button type="button" class="btn-accept" data-index="${idx}" ${isBusy ? "disabled" : ""}>Tiếp nhận</button>
                            <button type="button" class="btn-reject" data-index="${idx}" ${isBusy ? "disabled" : ""}>Từ chối</button>
                        </div>
                    `
                    : "";

                const noteHtml = order.note
                    ? `<div class="queue-item-note">Ghi chú: ${escapeHtml(order.note)}</div>`
                    : "";

                return `
                    <div class="queue-item" data-index="${idx}" data-id="${escapeHtml(order.id ?? "")}">
                        <div class="queue-item-left">
                            <div class="item-title">${escapeHtml(code)} <span>• ${count} món</span></div>
                            <div class="queue-item-meta">
                                <span class="item-time">${escapeHtml(timeText)}</span>
                                <span class="status-badge ${badgeClass}">${escapeHtml(statusText)}</span>
                            </div>
                            ${noteHtml}
                        </div>
                        ${actionsHtml}
                    </div>
                `;
            })
            .join("");

        queueList.querySelectorAll(".btn-accept").forEach((btn) => {
            btn.addEventListener("click", async (e) => {
                e.stopPropagation();
                const idx = Number(btn.dataset.index);
                const order = currentFilteredOrders[idx];
                if (order) await submitDecision(order, "accept");
            });
        });

        queueList.querySelectorAll(".btn-reject").forEach((btn) => {
            btn.addEventListener("click", (e) => {
                e.stopPropagation();
                const idx = Number(btn.dataset.index);
                const order = currentFilteredOrders[idx];
                if (order) openRejectModal(order);
            });
        });

        queueList.querySelectorAll(".queue-item").forEach((el) => {
            el.addEventListener("click", () => {
                const idx = Number(el.dataset.index);
                const order = currentFilteredOrders[idx];
                if (order) openOrderDetail(order);
            });
        });
    }

    function renderHistoryFromCache() {
        const historyList = document.getElementById("historyList");
        if (!historyList) return;
        const completed = allDayOrders.filter((o) => normalizeStatus(o.status) === "completed");
        if (!completed.length) {
            historyList.innerHTML = `<div class="empty-filter-state">Chưa có đơn hoàn thành trong ngày ${escapeHtml(dateInput?.value || todayStr)}.</div>`;
            return;
        }
        historyList.innerHTML = completed
            .map((o) => {
                const code = o.code || o.order_code || `#${o.id}`;
                const count = getOrderItemCount(o);
                const timeText = getPickupTimeText(o, "");
                return `
                    <div class="queue-item">
                        <div class="item-title">${escapeHtml(code)} <span>• ${count} món</span></div>
                        <div class="item-time">${escapeHtml(timeText)}${timeText ? " • " : ""}Hoàn thành</div>
                    </div>
                `;
            })
            .join("");
    }

    function syncDetailActionButtons(statusRaw) {
        const st = normalizeStatus(statusRaw);
        if (startPrepBtn) {
            startPrepBtn.disabled = !["pending", "confirmed"].includes(st);
        }
        if (markReadyBtn) {
            markReadyBtn.disabled = !["pending", "confirmed", "preparing"].includes(st);
        }
    }

    function renderDetailView(order) {
        selectedOrderId = order.id ?? null;
        if (detailOrderCode) detailOrderCode.textContent = order.code || order.order_code || `#${order.id || "-"}`;
        if (detailPickupTime) detailPickupTime.textContent = getPickupTimeText(order, "-");
        if (detailKitchenNote) detailKitchenNote.textContent = order.note || order.kitchen_note || "Không có ghi chú";
        if (detailOrderStatus) detailOrderStatus.textContent = formatStatus(order.status);

        syncDetailActionButtons(order.status);

        const items = Array.isArray(order.items) ? order.items : [];
        if (!detailDishList) return;

        if (!items.length) {
            detailDishList.innerHTML = `<div class="empty-filter-state">Đơn hàng chưa có danh sách món chi tiết từ API.</div>`;
            return;
        }

        detailDishList.innerHTML = items
            .map((item) => {
                const name = item.item_name || item.menu_item_name || item.name || item.title || "Món ăn";
                const code = item.item_code ? ` (${item.item_code})` : "";
                const qty = item.quantity ?? item.qty ?? 1;
                const priceVal = Number(item.line_total ?? item.unit_price ?? 0);
                const priceText = priceVal > 0 ? ` • ${priceVal.toLocaleString("vi-VN")}đ` : "";
                const noteText = item.note ? ` • ${item.note}` : "";
                return `
                    <div class="dish-item">
                        <span class="dish-name">${escapeHtml(name)}${escapeHtml(code)}</span>
                        <span class="dish-meta">SL: ${escapeHtml(qty)}${escapeHtml(priceText)}${escapeHtml(noteText)}</span>
                    </div>
                `;
            })
            .join("");
    }

    // Backend hiện không có GET /api/kitchen/orders/{id} hay GET /api/orders/{id} (trả 404), nên dùng thẳng dữ liệu đơn đã tải
    function openOrderDetail(order) {
        renderDetailView(order);
        switchView("detailView");
    }

    async function updateOrderStatus(newStatus) {
        if (!selectedOrderId) return;
        clearFeedback();

        const url = `${API_BASE}/orders/${selectedOrderId}/status`;
        try {
            const res = await fetch(url, {
                method: "PATCH",
                headers: getAuthHeaders(),
                body: JSON.stringify({ new_status: newStatus }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                showFeedback(formatErrorDetail(data, res.status), "error");
                return;
            }

            const updatedStatus = data?.data?.order_status || newStatus;
            if (detailOrderStatus) {
                detailOrderStatus.textContent = formatStatus(updatedStatus);
            }
            syncDetailActionButtons(updatedStatus);
            showFeedback(
                data.message || `Đã cập nhật trạng thái đơn sang "${formatStatus(updatedStatus)}".`,
                "success"
            );
            await fetchOrdersByDate();
        } catch {
            showFeedback("Lỗi kết nối tới máy chủ để cập nhật trạng thái.", "error");
        }
    }

    startPrepBtn?.addEventListener("click", () => updateOrderStatus("preparing"));
    markReadyBtn?.addEventListener("click", () => updateOrderStatus("ready"));

    function applyFilterAndRender(shouldSwitchToQueue = false) {
        if (shouldSwitchToQueue) {
            switchView("queueView");
        }
        currentFilteredOrders = allDayOrders.filter(matchFilters);
        renderQueueList(currentFilteredOrders);
    }

    function extractArray(payload) {
        if (Array.isArray(payload)) return payload;
        if (Array.isArray(payload?.items)) return payload.items;
        if (Array.isArray(payload?.orders)) return payload.orders;
        if (Array.isArray(payload?.data)) return payload.data;
        return null;
    }

    async function fetchOrdersByDate() {
        const pickupDate = dateInput?.value || todayStr;
        if (queueList) {
            queueList.innerHTML = `<div class="empty-filter-state">Đang tải dữ liệu đơn hàng...</div>`;
        }

        const endpoints = [
            `${API_BASE}/kitchen/orders?pickup_date=${encodeURIComponent(pickupDate)}`,
            `${API_BASE}/orders/filter?pickup_date=${encodeURIComponent(pickupDate)}&limit=100`,
            `${API_BASE}/orders?pickup_date=${encodeURIComponent(pickupDate)}`,
        ];

        for (const url of endpoints) {
            try {
                const res = await fetch(url, { headers: getAuthHeaders() });
                if (!res.ok) continue;
                const raw = await res.json();
                const list = extractArray(raw);
                if (list) {
                    allDayOrders = list.filter((o) => {
                        const d = extractDateOnly(o.pickup_date || o.scheduled_date || o.created_at || "");
                        return !d || d === pickupDate;
                    });
                    updateStatsCards(allDayOrders);
                    applyFilterAndRender(false);
                    renderHistoryFromCache();
                    return;
                }
            } catch {
                // Thử endpoint kế tiếp
            }
        }

        allDayOrders = [];
        updateStatsCards([]);
        if (queueList) {
            queueList.innerHTML = `<div class="empty-filter-state">Không tải được dữ liệu từ API (kiểm tra đăng nhập hoặc server backend).</div>`;
        }
    }

    function setActiveTab(tabEl) {
        tabs.forEach((t) => {
            t.classList.remove("tab-active");
            t.classList.add("tab-inactive");
        });
        if (tabEl) {
            tabEl.classList.remove("tab-inactive");
            tabEl.classList.add("tab-active");
            activeTab = tabEl.textContent.trim();
        }
    }

    tabs.forEach((tab) => {
        tab.addEventListener("click", () => {
            setActiveTab(tab);
            if (statusSelect) statusSelect.value = "";
            applyFilterAndRender(true);
        });
    });

    dateInput?.addEventListener("change", () => {
        switchView("queueView");
        fetchOrdersByDate();
    });

    statusSelect?.addEventListener("change", () => {
        const val = statusSelect.value;
        if (val) {
            tabs.forEach((t) => {
                t.classList.remove("tab-active");
                t.classList.add("tab-inactive");
            });
        } else if (tabs[0]) {
            setActiveTab(tabs[0]);
        }
        applyFilterAndRender(true);
    });

    pickupTimeSelect?.addEventListener("change", () => applyFilterAndRender(true));
    searchInput?.addEventListener("input", () => applyFilterAndRender(true));

    resetBtn?.addEventListener("click", () => {
        const prevDate = dateInput?.value || todayStr;
        if (dateInput) dateInput.value = todayStr;
        if (statusSelect) statusSelect.value = "";
        if (pickupTimeSelect) pickupTimeSelect.value = "";
        if (searchInput) searchInput.value = "";
        if (tabs[0]) setActiveTab(tabs[0]);
        clearFeedback();
        switchView("queueView");
        if (prevDate !== todayStr) {
            fetchOrdersByDate();
        } else {
            applyFilterAndRender(false);
        }
    });

    // Chạy lần đầu khi mở trang
    fetchOrdersByDate();
})();
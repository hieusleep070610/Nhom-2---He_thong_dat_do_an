(() => {
  const modal = document.getElementById("cancel-order-modal");
  const form = document.getElementById("cancel-order-form");
  if (!modal || !form) return;

  const titleEl = document.getElementById("co-title");
  const reasonSelect = document.getElementById("co-reason");
  const reasonOther = document.getElementById("co-reason-other");
  const reasonCounter = document.getElementById("co-counter");
  const reasonHint = document.getElementById("co-hint");
  const errorEl = document.getElementById("co-error");
  const stockEl = document.getElementById("co-stock");
  const closeBtn = document.getElementById("co-close");
  const closeSecondaryBtn = document.getElementById("co-close-secondary");
  const submitBtn = document.getElementById("co-submit");

  let activeOrderId = null;

  function openCancelModal(orderId, orderCode) {
    activeOrderId = orderId;
    form.reset();
    if (reasonCounter) reasonCounter.textContent = "0";
    if (errorEl) {
      errorEl.hidden = true;
      errorEl.textContent = "";
    }
    if (titleEl) titleEl.textContent = `Hủy đơn ${orderCode || `#${orderId}`}`;
    if (stockEl) stockEl.textContent = "Suất món đã giữ chỗ sẽ được hoàn lại sau khi hủy.";
    if (reasonHint) reasonHint.textContent = "Nếu chọn “Lý do khác”, vui lòng mô tả ngắn ở phần ghi chú.";

    modal.hidden = false;
    document.body.classList.add("modal-open");
    reasonSelect?.focus();
  }

  function closeCancelModal() {
    activeOrderId = null;
    modal.hidden = true;
    document.body.classList.remove("modal-open");
  }

  document.addEventListener("click", (event) => {
    const cancelBtn = event.target.closest(".btn-cancel-order");
    if (!cancelBtn) return;

    event.preventDefault();
    event.stopPropagation();
    const orderId = cancelBtn.dataset.orderId;
    const orderCode = cancelBtn.dataset.orderCode;
    if (orderId) {
      openCancelModal(orderId, orderCode);
    }
  });

  reasonSelect?.addEventListener("change", () => {
    if (reasonSelect.value === "other") reasonOther?.focus();
    if (reasonHint) reasonHint.textContent = reasonSelect.value === "other"
      ? "Vui lòng mô tả lý do khác trong phần ghi chú."
      : "Ghi chú thêm là tùy chọn.";
    if (errorEl) errorEl.hidden = true;
  });

  reasonOther?.addEventListener("input", () => {
    if (reasonCounter) reasonCounter.textContent = String(reasonOther.value.length);
    if (errorEl) errorEl.hidden = true;
  });

  closeBtn?.addEventListener("click", closeCancelModal);
  closeSecondaryBtn?.addEventListener("click", closeCancelModal);
  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeCancelModal();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!activeOrderId) return;

    const selected = (reasonSelect?.value || "").trim();
    const custom = (reasonOther?.value || "").trim();
    const reason = selected === "other" ? custom : [selected, custom].filter(Boolean).join(" — ");

    if (!reason) {
      if (errorEl) {
        errorEl.textContent = selected === "other" ? "Vui lòng ghi lý do hủy cụ thể." : "Vui lòng chọn lý do hủy đơn.";
        errorEl.hidden = false;
      }
      if (selected === "other") reasonOther?.focus();
      else reasonSelect?.focus();
      return;
    }

    if (reason.length > 150) {
      if (errorEl) {
        errorEl.textContent = "Lý do hủy tối đa 150 ký tự.";
        errorEl.hidden = false;
      }
      return;
    }

    submitBtn.disabled = true;
    try {
      const res = await api.post(`/orders/${encodeURIComponent(activeOrderId)}/cancel`, { reason });
      closeCancelModal();

      const refund = Number(res?.refunded_amount || 0);
      const msg = refund > 0
        ? `Đã hủy đơn thành công và hoàn ${formatMoney(refund)} vào ví.`
        : "Đã hủy đơn hàng thành công.";
      if (typeof showToast === "function") {
        showToast(msg, "success");
      } else {
        alert(msg);
      }

      if (typeof window.reloadCustomerOrders === "function") {
        await window.reloadCustomerOrders();
      } else {
        window.location.reload();
      }
    } catch (err) {
      if (errorEl) {
        errorEl.textContent = err?.message || "Không thể hủy đơn hàng.";
        errorEl.hidden = false;
      }
    } finally {
      submitBtn.disabled = false;
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !modal.hidden) closeCancelModal();
  });
})();

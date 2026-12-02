const $ = (id) => document.getElementById(id);

const lblBalance = $("lbl-balance");
const lblOwner = $("lbl-owner");
const lblStatus = $("lbl-status");
const messageEl = $("wallet-message");
const createPanel = $("create-panel");
const topupPanel = $("topup-panel");
const historyPanel = $("history-panel");
const amountInput = $("topup-amount");
const errorEl = $("topup-error");
const topupBtn = $("btn-topup");

const MIN_TOPUP = 10000;
const MAX_TOPUP = 5000000;
let selectedAmount = 0;

let cachedUserId = null;

// Loại giao dịch của dự án lưu dạng khóa (vd: payment_key(order_id)), nên nhận diện theo từ khóa trong chuỗi
function describeTxn(type) {
  const raw = String(type || "");
  const up = raw.toUpperCase();
  const orderNo = (raw.match(/(\d+)\s*$/) || [])[1];
  const suffix = orderNo ? ` #${orderNo}` : "";
  if (up.includes("TOPUP")) return "Nạp tiền";
  if (up.includes("REFUND")) return "Hoàn tiền đơn hàng" + suffix;
  if (up.includes("PAY")) return "Thanh toán đơn hàng" + suffix;
  return raw || "—";
}

const dong = (v) => Number(v || 0).toLocaleString("vi-VN") + "đ";
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[c]));
const notify = (msg, type) => (typeof showToast === "function" ? showToast(msg, type) : alert(msg));
const isNotFound = (err) => err && (err.status === 404 || err.statusCode === 404);

/* ===== Hiển thị ===== */
function showNoWallet() {
  lblBalance.textContent = "--";
  lblStatus.textContent = "Chưa có ví";
  messageEl.textContent = "Bạn chưa có ví Foodie. Hãy tạo ví để bắt đầu sử dụng.";
  createPanel.hidden = false;
  topupPanel.hidden = true;
  historyPanel.hidden = true;
}

function renderWallet(w) {
  const balance = w.balance ?? w.Balance ?? 0;
  const status = String(w.status ?? w.Status ?? "").toUpperCase();
  const active = status === "ACTIVE";

  lblBalance.textContent = dong(balance);
  lblStatus.textContent = active ? "Đang hoạt động" : "Đã khóa";
  messageEl.textContent = active
    ? "Ví đang hoạt động, bạn có thể dùng để thanh toán đơn hàng."
    : "Ví đang bị khóa. Vui lòng liên hệ quản trị viên.";
  createPanel.hidden = true;
  topupPanel.hidden = !active;
  historyPanel.hidden = false;
}

function renderTransactions(list) {
  const rows = Array.isArray(list) ? list : list?.items || [];
  $("txn-empty").hidden = rows.length > 0;
  $("txn-body").innerHTML = rows
    .map((t) => {
      const amount = Number(t.amount || 0);
      const when = t.created_at ? new Date(t.created_at).toLocaleString("vi-VN") : "—";
      const cls = amount >= 0 ? "wallet-amount-plus" : "wallet-amount-minus";
      return `<tr>
        <td>${esc(when)}</td>
        <td>${esc(describeTxn(t.type))}</td>
        <td class="${cls}">${amount >= 0 ? "+" : "−"}${dong(Math.abs(amount))}</td>
      </tr>`;
    })
    .join("");
}

/* ===== Tải dữ liệu ===== */
async function loadOwner() {
  try {
    const res = await api.get("/auth/me");
    const me = res?.user || res;
    cachedUserId = me?.user_id ?? me?.id ?? null;
    lblOwner.textContent = me?.full_name || me?.email || "--";
  } catch {
    lblOwner.textContent = "--";
  }
}

async function getUserId() {
  if (!cachedUserId) await loadOwner();
  return cachedUserId;
}

async function loadTransactions() {
  try {
    renderTransactions(await api.get("/wallets/mine/transactions"));
  } catch {
    renderTransactions([]);
  }
}

async function loadWallet() {
  try {
    const wallet = await api.get("/wallets/mine");
    renderWallet(wallet);
    loadTransactions();
  } catch (err) {
    if (isNotFound(err)) {
      showNoWallet();
    } else {
      messageEl.textContent = err?.message || "Không tải được thông tin ví.";
    }
  }
}

/* ===== Tạo ví ===== */
$("btn-create-wallet").addEventListener("click", async (event) => {
  const btn = event.currentTarget;
  btn.disabled = true;
  try {
    const userId = await getUserId();
    if (!userId) throw new Error("Không xác định được tài khoản. Vui lòng đăng nhập lại.");
    await api.post("/wallets/", { user_id: userId });
    notify("Đã tạo ví Foodie", "success");
    await loadWallet();
  } catch (err) {
    notify(err?.message || "Không tạo được ví.", "error");
  } finally {
    btn.disabled = false;
  }
});

/* ===== Nạp tiền ===== */
function showError(msg) {
  errorEl.textContent = msg;
  errorEl.hidden = !msg;
}

$("topup-presets").addEventListener("click", (event) => {
  const btn = event.target.closest("[data-amount]");
  if (!btn) return;
  selectedAmount = Number(btn.dataset.amount);
  amountInput.value = "";
  document.querySelectorAll("#topup-presets .ck-slot").forEach((b) => b.classList.toggle("is-selected", b === btn));
  showError("");
});

amountInput.addEventListener("input", () => {
  selectedAmount = 0;
  document.querySelectorAll("#topup-presets .ck-slot").forEach((b) => b.classList.remove("is-selected"));
  showError("");
});

topupBtn.addEventListener("click", async () => {
  const amount = selectedAmount || Number(amountInput.value);

  if (!amount) return showError("Vui lòng chọn hoặc nhập số tiền cần nạp.");
  if (amount < MIN_TOPUP || amount > MAX_TOPUP) return showError("Số tiền nạp mỗi lần từ 10.000đ đến 5.000.000đ.");
  if (amount % 1000 !== 0) return showError("Số tiền nạp phải là bội số của 1.000đ.");

  topupBtn.disabled = true;
  topupBtn.textContent = "Đang xử lý...";
  try {
    await api.post("/wallets/topup", { amount });
    notify(`Nạp ${dong(amount)} thành công`, "success");
    selectedAmount = 0;
    amountInput.value = "";
    document.querySelectorAll("#topup-presets .ck-slot").forEach((b) => b.classList.remove("is-selected"));
    showError("");
    await loadWallet();
  } catch (err) {
    showError(err?.message || "Không nạp được tiền. Vui lòng thử lại.");
  } finally {
    topupBtn.disabled = false;
    topupBtn.textContent = "Nạp tiền";
  }
});

loadOwner();
loadWallet();
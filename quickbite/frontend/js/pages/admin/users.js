let users = [];
const userRoleNames = { admin: "Admin", kitchen: "Kitchen", customer: "Customer" };
const userForm = document.getElementById("userForm");
userForm.innerHTML =
  AdminUI.formField({ label: "Họ và tên", id: "userName", name: "full_name", required: true }) +
  AdminUI.formField({ label: "Email", id: "userEmail", name: "email", type: "email", required: true }) +
  AdminUI.formField({ label: "Số điện thoại", id: "userPhone", name: "phone", type: "tel" }) +
  AdminUI.formField({ label: "Mật khẩu tạm", id: "userPassword", name: "password", type: "password", required: true }) +
  `<div class="admin-form-actions admin-form-wide">${AdminUI.button({ label: "Tạo tài khoản", variant: "primary", type: "submit" })}${AdminUI.button({ label: "Hủy", attributes: 'id="cancelUserForm"' })}</div>`;
async function userRequest(path, options = {}) {
  const token = localStorage.getItem("access_token") || sessionStorage.getItem("access_token");
  const headers = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.body ? { "Content-Type": "application/json" } : {}),
  };
  let response;
  try {
    response = await fetch(`${CONFIG.API_BASE_URL}${path}`, { ...options, headers });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(`Không thể kết nối đến backend tại ${CONFIG.API_BASE_URL}. Hãy kiểm tra FastAPI đang chạy và CORS_ORIGINS có địa chỉ frontend.`);
    }
    throw error;
  }

  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await response.json() : null;
  if (!response.ok) {
    if (response.status === 401) throw new Error("Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.");
    if (response.status === 403) throw new Error("Tài khoản hiện tại không có quyền quản trị.");
    const message = data && (data.detail || data.message);
    throw new Error(typeof message === "string" ? message : `Backend trả về lỗi HTTP ${response.status}.`);
  }
  if (!data) throw new Error("Backend không trả về dữ liệu JSON hợp lệ.");
  return data?.statusCode ? data.data : data;
}
const userEscape = (s) => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
function userStatus(text, type = "info") { const el = document.getElementById("userState"); el.textContent = text; el.className = `admin-state is-${type}`; el.hidden = false; }
function renderUsers() {
  const term = document.getElementById("userSearch").value.trim().toLocaleLowerCase("vi"); const role = document.getElementById("userRoleFilter").value; const status = document.getElementById("userStatusFilter").value; const filteredRows = users.filter((u) => (!role || Number(u.role_id) === Number(role)) && (!status || (status === "active") === Boolean(u.is_active)) && `${u.full_name} ${u.email} ${u.phone || ""}`.toLocaleLowerCase("vi").includes(term)); const rows = AdminUI.page(filteredRows, "users", renderUsers);
  const tableRows = rows.map((u) =>
    `<tr><td><strong>${userEscape(u.full_name)}</strong><small class="admin-subcell">ND-${String(u.id).padStart(3, "0")}</small></td><td>${userEscape(u.email)}</td><td>${userEscape(u.phone || "—")}</td><td><select data-user-role="${u.id}" aria-label="Vai trò của ${userEscape(u.full_name)}">${[[1,"admin"],[2,"kitchen"],[3,"customer"]].map(([id, name]) => `<option value="${id}" ${Number(u.role_id) === id ? "selected" : ""}>${userRoleNames[name]}</option>`).join("")}</select></td><td><span class="stock-badge ${u.is_active ? "is-available" : "is-empty"}">${u.is_active ? "Đang hoạt động" : "Đã khóa"}</span></td><td><div class="action-group">${AdminUI.button({ label: "Lưu vai trò", attributes: `data-save-user-role="${u.id}"` })}${AdminUI.button({ label: u.is_active ? "Khóa tài khoản" : "Mở khóa", attributes: `data-user-lock="${u.id}"` })}</div></td></tr>`
  );
  document.getElementById("userTable").innerHTML = AdminUI.table({
    headers: ["Họ và tên", "Email", "Số điện thoại", "Vai trò", "Trạng thái", "Thao tác"],
    rows: tableRows,
    bodyAttributes: 'id="userRows" data-page-body="users"',
  });
  document.getElementById("userState").hidden = rows.length > 0; if (!rows.length) userStatus(term ? "Không tìm thấy người dùng phù hợp." : "Chưa có tài khoản người dùng.", "empty");
  document.getElementById("userTotal").textContent = users.length; document.getElementById("userCustomers").textContent = users.filter((u) => u.role === "customer").length; document.getElementById("userAdmins").textContent = users.filter((u) => u.role === "admin").length; document.getElementById("userStaff").textContent = users.filter((u) => u.role === "kitchen").length; document.getElementById("userActive").textContent = users.filter((u) => u.is_active).length; document.getElementById("userInactive").textContent = users.filter((u) => !u.is_active).length;
}
async function loadUsers() { userStatus("Đang tải danh sách người dùng…"); try { users = await userRequest("/users"); renderUsers(); } catch (error) { userStatus(error.message, "error"); } }
document.getElementById("userSearch").addEventListener("input", renderUsers); document.getElementById("userRoleFilter").addEventListener("change", renderUsers); document.getElementById("userStatusFilter").addEventListener("change", renderUsers);
document.getElementById("showUserForm").addEventListener("click", () => AdminUI.openNode({ title: "Thêm người dùng", subtitle: "Tài khoản mới được tạo với vai trò Customer." }, document.getElementById("userFormPanel")));
document.getElementById("cancelUserForm").addEventListener("click", () => { document.getElementById("userForm").reset(); document.getElementById("userFormPanel").hidden = true; AdminUI.close(); });
document.getElementById("userForm").addEventListener("submit", async (event) => { event.preventDefault(); const form = event.currentTarget; const message = document.getElementById("userFormMessage"); try { await userRequest("/users", { method: "POST", body: JSON.stringify({ full_name: document.getElementById("userName").value.trim(), email: document.getElementById("userEmail").value.trim(), phone: document.getElementById("userPhone").value.trim() || null, password: document.getElementById("userPassword").value }) }); form.reset(); document.getElementById("userFormPanel").hidden = true; AdminUI.close(); await loadUsers(); } catch (error) { message.textContent = error.message; message.classList.add("is-error"); message.hidden = false; } });
document.addEventListener("click", async (event) => {
  const lockButton = event.target.closest("[data-user-lock]");
  if (lockButton) {
    const user = users.find((u) => Number(u.id) === Number(lockButton.dataset.userLock));
    if (!user) return;
    const activate = !user.is_active;
    AdminUI.open({
      title: activate ? "Mở khóa tài khoản?" : "Khóa tài khoản?",
      subtitle: `${userEscape(user.full_name)} · ND-${String(user.id).padStart(3, "0")}`,
      content: `<div class="admin-modal-note">${activate ? "Người dùng sẽ có thể đăng nhập và tiếp tục sử dụng tài khoản." : "Người dùng sẽ bị đăng xuất và không thể đăng nhập cho đến khi được mở khóa."}</div>`,
      primary: activate ? "Mở khóa tài khoản" : "Khóa tài khoản",
      danger: !activate,
      onPrimary: async () => {
        lockButton.disabled = true;
        try {
          await userRequest(`/auth/users/${user.id}/status`, { method: "PATCH", body: JSON.stringify({ is_active: activate }) });
          await loadUsers();
          AdminUI.notify(activate ? "Đã mở khóa tài khoản." : "Đã khóa tài khoản.", "success");
          return true;
        } finally { lockButton.disabled = false; }
      },
    });
    return;
  }
  const button = event.target.closest("[data-save-user-role]"); if (!button) return;
  const id = Number(button.dataset.saveUserRole); const select = document.querySelector(`[data-user-role="${id}"]`); const user = users.find((u) => Number(u.id) === id); const roleId = Number(select.value); if (!user) return; const roleName = userRoleNames[{1:"admin",2:"kitchen",3:"customer"}[roleId]];
  AdminUI.open({ title: "Phân quyền người dùng", subtitle: `${userEscape(user.full_name)} · ${userEscape(user.email)}`, content: `<label class="admin-modal-field">Vai trò hiện tại<span>${userRoleNames[user.role] || user.role || "—"}</span></label><label class="admin-modal-field">Vai trò được cấp<span>${userEscape(roleName || "Không xác định")}</span></label><div class="admin-modal-note">Thao tác sẽ gọi API phân quyền hiện có. Backend kiểm tra quyền quản trị trước khi lưu.</div>`, primary: "Lưu phân quyền", onPrimary: async () => { button.disabled = true; try { const updated = await userRequest(`/auth/users/${id}/role`, { method: "PUT", body: JSON.stringify({ role_id: roleId }) }); const target = users.find((u) => u.id === id); if (target) { target.role_id = updated.role_id; target.role = updated.role; target.roles = updated.roles; } await loadUsers(); AdminUI.notify("Đã cập nhật vai trò người dùng.", "success"); return true; } finally { button.disabled = false; } } });
});
loadUsers();

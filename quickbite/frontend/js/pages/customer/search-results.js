const params = new URLSearchParams(location.search);
const keyword = params.get("q") || "";
const menuDate = params.get("menu_date") || new Date().toISOString().slice(0, 10);
const page = Math.max(1, Number(params.get("page")) || 1);
const grid = document.getElementById("search-grid");
const summary = document.getElementById("search-summary");
const pageNav = document.getElementById("search-pagination");
const safe = value => String(value ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");

async function loadResults() {
  if (!keyword.trim()) { summary.textContent = "Nhập từ khóa để tìm món."; grid.replaceChildren(); return; }
  summary.textContent = `Đang tìm “${keyword}”…`;
  try {
    const result = await api.get(`/dishes/search?q=${encodeURIComponent(keyword)}&menu_date=${encodeURIComponent(menuDate)}&page=${page}&limit=12`);
    summary.textContent = result.total_items ? `Có ${result.total_items} món phù hợp với “${keyword}” · ngày ${menuDate}` : `Không có món phù hợp với “${keyword}” trong thực đơn ngày ${menuDate}.`;
    grid.innerHTML = (result.data || []).map(dish => `<article class="menu-card"><a href="dish.html?id=${encodeURIComponent(dish.id)}"><h3>${safe(dish.name)}</h3><p>${safe(dish.description || "Món trong thực đơn")}</p></a><div class="menu-foot"><strong>${Number(dish.price).toLocaleString("vi-VN")}đ</strong><span class="menu-remaining">${dish.remaining_quantity <= 0 ? "Hết món" : `Còn ${dish.remaining_quantity} suất`}</span><button class="menu-add" type="button" data-id="${dish.id}" ${dish.remaining_quantity <= 0 ? "disabled" : ""}>+</button></div></article>`).join("");
    grid.querySelectorAll("[data-id]").forEach(button => button.addEventListener("click", () => {
      const dish = result.data.find(item => Number(item.id) === Number(button.dataset.id));
      addToCart({dish_id:dish.id,name:dish.name,size:"medium",toppings:[],unitPrice:dish.price,image_url:dish.image_url||"",qty:1,tone:"peach"});
      showToast(`Đã thêm ${dish.name} vào giỏ hàng`);
    }));
    const pages = result.total_pages || 0;
    pageNav.innerHTML = pages > 1 ? `<button type="button" data-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>Trước</button><span>Trang ${page}/${pages}</span><button type="button" data-page="${page + 1}" ${page >= pages ? "disabled" : ""}>Sau</button>` : "";
    pageNav.querySelectorAll("[data-page]").forEach(button => button.addEventListener("click", () => {
      params.set("page", button.dataset.page);
      location.search = params.toString();
    }));
  } catch (error) {
    summary.textContent = error.message || "Không tải được kết quả tìm kiếm.";
  }
}
loadResults();

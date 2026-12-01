const TONES = ["art-peach", "art-green", "art-rose", "art-blue", "art-mint", "art-blush"];
const grid = document.getElementById("menu-grid");
const minPriceInput = document.getElementById("menu-price-min");
const maxPriceInput = document.getElementById("menu-price-max");
let dishes = [];
let loadError = false;
let selectedCategory = "";
let currentPage = 1;
let totalPages = 1;
let searchTimer;
let isSearchResults = false;
let searchRequestId = 0;
const dateInput = document.getElementById("menu-date");
dateInput.value = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
grid.innerHTML = '<p class="cart-empty" role="status">Đang tải thực đơn…</p>';

function dong(value) {
  return Number(value).toLocaleString("vi-VN") + "đ";
}

function escapeHtml(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function noImageMarkup() {
  return '<div class="no-image" role="img" aria-label="No image"><span aria-hidden="true">▧</span><small>No image</small></div>';
}

function visibleDishes() {
  const keyword = document.getElementById("menu-search").value.trim().toLowerCase();
  const minPrice = minPriceInput.value === "" ? null : Number(minPriceInput.value);
  const maxPrice = maxPriceInput.value === "" ? null : Number(maxPriceInput.value);
  const sort = document.getElementById("menu-sort").value;
  const category = selectedCategory;
  const rows = dishes.filter((dish) => {
    const matchesPrice = (minPrice === null || dish.price >= minPrice) && (maxPrice === null || dish.price <= maxPrice);
    const matchesSearch = isSearchResults || !keyword || dish.name.toLowerCase().includes(keyword) || dish.desc.toLowerCase().includes(keyword);
    return matchesPrice && matchesSearch && (!category || String(dish.category_id) === category);
  });
  if (sort === "price-asc") rows.sort((a, b) => a.price - b.price);
  if (sort === "price-desc") rows.sort((a, b) => b.price - a.price);
  if (sort === "popular") rows.sort((a, b) => Number(b.sold_count || 0) - Number(a.sold_count || 0));
  return rows;
}

function render() {
  const rows = visibleDishes();
  document.getElementById("menu-count").textContent = `Hiển thị ${rows.length} món ăn`;
  if (loadError) { grid.innerHTML = '<p class="cart-empty">Không tải được thực đơn. Vui lòng thử tải lại trang.</p>'; return; }
  if (!rows.length) {
    grid.innerHTML = '<p class="cart-empty">Không có món phù hợp bộ lọc.</p>';
    return;
  }
  grid.innerHTML = rows.map((dish, index) => `
    <article class="menu-card">
      <a href="dish.html?id=${encodeURIComponent(dish.id)}">
        <div class="art ${dish.tone}">${dish.image_url ? `<img class="dish-photo" src="${escapeHtml(dish.image_url)}" alt="${escapeHtml(dish.name)}" loading="lazy">` : noImageMarkup()}</div>
        <h3>${escapeHtml(dish.name)}</h3>
        <p>${escapeHtml(dish.desc)}</p>
        <small class="menu-sold">Đã bán ${Number(dish.sold_count || 0).toLocaleString("vi-VN")}</small>
      </a>
      <div class="menu-foot">
        <strong>${dong(dish.price)}</strong>
        <span class="menu-remaining">${dish.is_in_daily_menu === false ? "Chưa có trong thực đơn ngày này" : dish.remaining_quantity <= 0 ? "Hết món" : `Còn ${Number(dish.remaining_quantity).toLocaleString("vi-VN")} suất`}</span>
        <button type="button" class="menu-add" data-add="${index}" aria-label="Thêm ${escapeHtml(dish.name)}" ${dish.is_in_daily_menu === false || dish.remaining_quantity <= 0 ? "disabled" : ""}>+</button>
      </div>
    </article>`).join("");
  grid.querySelectorAll(".dish-photo").forEach((image) => {
    image.addEventListener("error", () => {
      const fallback = document.createElement("div");
      fallback.className = "no-image";
      fallback.setAttribute("role", "img");
      fallback.setAttribute("aria-label", "No image");
      fallback.innerHTML = '<span aria-hidden="true">▧</span><small>No image</small>';
      image.replaceWith(fallback);
    }, { once: true });
  });
  grid.querySelectorAll("[data-add]").forEach((button) => {
    button.addEventListener("click", () => {
      const dish = rows[Number(button.dataset.add)];
      addToCart({
        dish_id: dish.id,
        name: dish.name,
        size: "medium",
        toppings: [],
        unitPrice: dish.price,
        image_url: dish.image_url,
        qty: 1,
        tone: dish.tone.includes("green") || dish.tone.includes("mint") ? "green" : "peach",
      });
      showToast(`Đã thêm ${dish.name} vào giỏ hàng`);
    });
  });
  const pagination = document.getElementById("menu-pagination");
  pagination.innerHTML = totalPages > 1 ? `<button type="button" data-page="${currentPage - 1}" ${currentPage <= 1 ? "disabled" : ""}>Trước</button><span>Trang ${currentPage}/${totalPages}</span><button type="button" data-page="${currentPage + 1}" ${currentPage >= totalPages ? "disabled" : ""}>Sau</button>` : "";
  pagination.querySelectorAll("[data-page]").forEach(button => button.addEventListener("click", () => { currentPage = Number(button.dataset.page); isSearchResults ? loadSearch() : loadDishes(); }));
}

[minPriceInput, maxPriceInput].forEach((input) => input.addEventListener("input", render));
document.getElementById("menu-search").addEventListener("input", () => { currentPage = 1; clearTimeout(searchTimer); searchTimer = setTimeout(loadSearch, 250); });
document.getElementById("menu-search").addEventListener("keydown", event => {
  if (event.key !== "Enter" || !event.currentTarget.value.trim()) return;
  event.preventDefault();
  clearTimeout(searchTimer);
  currentPage = 1;
  loadSearch();
});
document.getElementById("menu-sort").addEventListener("change", render);
dateInput.addEventListener("change", () => { currentPage = 1; document.getElementById("menu-search").value.trim() ? loadSearch() : loadDishes(); });

document.getElementById("menu-clear").addEventListener("click", () => {
  minPriceInput.value = "";
  maxPriceInput.value = "";
  selectedCategory = "";
  document.querySelectorAll("[data-menu-category]").forEach((input) => { input.checked = !input.value; });
  document.getElementById("menu-search").value = "";
  document.getElementById("menu-sort").value = "popular";
  currentPage = 1; loadDishes();
});

async function loadDishes() {
  const requestId = ++searchRequestId;
  isSearchResults = false;
  totalPages = 1;
  loadError = false;
  grid.innerHTML = '<p class="cart-empty" role="status">Đang tải thực đơn…</p>';
  try {
    const result = await api.get(`/menu/daily-menu?menu_date=${encodeURIComponent(dateInput.value)}`);
    if (requestId !== searchRequestId) return;
    const rows = result?.items;
    if (!Array.isArray(rows)) throw new Error("Dữ liệu thực đơn không hợp lệ");
    dishes = rows.map((dish, index) => ({
      id: Number(dish.id),
      name: dish.name,
      desc: dish.description || "Món trong thực đơn hôm nay",
      price: Number(dish.price) || 0,
      image_url: dish.image_url || "",
      category_id: dish.category_id,
      sold_count: Number(dish.sold_count || 0),
      remaining_quantity: Number(dish.remaining_quantity || 0),
      tone: TONES[index % TONES.length],
    })).filter((dish) => Number.isInteger(dish.id) && dish.id > 0);
  } catch (error) {
    if (requestId !== searchRequestId) return;
    loadError = true;
  }
  if (requestId !== searchRequestId) return;
  render();
}

async function loadCategories() {
  try {
    const categories = await api.get("/categories/public");
    const holder = document.getElementById("menu-category-options");
    if (!holder || !Array.isArray(categories)) return;
    holder.innerHTML = `<label><input type="radio" name="menu-category" data-menu-category value="" checked> Tất cả danh mục</label>` + categories.map((category) => `<label><input type="radio" name="menu-category" data-menu-category value="${category.id}"> ${escapeHtml(category.name)}</label>`).join("");
    selectedCategory = new URLSearchParams(location.search).get("category_id") || "";
    const selectedInput = holder.querySelector(`[value="${CSS.escape(selectedCategory)}"]`);
    if (selectedInput) selectedInput.checked = true;
    if (selectedCategory && !selectedInput) selectedCategory = "";
    render();
    holder.addEventListener("change", (event) => {
      if (!event.target.matches("[data-menu-category]")) return;
      selectedCategory = event.target.value;
      render();
    });
  } catch { /* Bộ lọc giá và tìm kiếm vẫn dùng được nếu API danh mục lỗi */ }
}

async function loadSearch() {
  const query = document.getElementById("menu-search").value.trim();
  if (!query) { loadDishes(); return; }
  isSearchResults = true;
  const requestId = ++searchRequestId;
  loadError = false;
  grid.innerHTML = '<p class="cart-empty" role="status">Đang tìm món…</p>';
  try {
    const result = await api.get(`/dishes/search?q=${encodeURIComponent(query)}&page=${currentPage}&limit=12&menu_date=${encodeURIComponent(dateInput.value)}`);
    if (requestId !== searchRequestId) return;
    const searchItems = Array.isArray(result) ? result : (result?.data || result?.items || []);
    dishes = searchItems.map((dish, index) => ({id:Number(dish.id),name:dish.name,desc:dish.description||"Món trong thực đơn",price:Number(dish.price)||0,image_url:dish.image_url||"",category_id:dish.category_id,sold_count:0,remaining_quantity:Number(dish.remaining_quantity||0),is_in_daily_menu:dish.is_in_daily_menu,tone:TONES[index%TONES.length]}));
    totalPages = Array.isArray(result) ? 1 : (result?.total_pages || 1);
  } catch { if (requestId === searchRequestId) loadError = true; }
  if (requestId !== searchRequestId) return;
  render();
}

loadDishes();
loadCategories();

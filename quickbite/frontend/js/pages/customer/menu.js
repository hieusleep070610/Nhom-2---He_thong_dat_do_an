const TONES = ["art-peach", "art-green", "art-rose", "art-blue", "art-mint", "art-blush"];
const grid = document.getElementById("menu-grid");
const priceInput = document.getElementById("menu-price");
let dishes = [];
let loadError = false;
let selectedCategoryId = new URLSearchParams(window.location.search).get("category_id") || "";
let uncategorizedOnly = new URLSearchParams(window.location.search).get("uncategorized") === "1";

function dong(value) {
  return Number(value).toLocaleString("vi-VN") + "đ";
}

function escapeHtml(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function visibleDishes() {
  const keyword = document.getElementById("menu-search").value.trim().toLowerCase();
  const maxPrice = Number(priceInput.value);
  const sort = document.getElementById("menu-sort").value;
  const rows = dishes.filter((dish) => {
    const matchesPrice = dish.price >= 20000 && dish.price <= maxPrice;
    const matchesSearch = !keyword || dish.name.toLowerCase().includes(keyword) || dish.desc.toLowerCase().includes(keyword);
    const matchesCategory = uncategorizedOnly
      ? !dish.category_id
      : !selectedCategoryId || Number(dish.category_id) === Number(selectedCategoryId);
    return matchesPrice && matchesSearch && matchesCategory;
  });
  if (sort === "price-asc") rows.sort((a, b) => a.price - b.price);
  if (sort === "price-desc") rows.sort((a, b) => b.price - a.price);
  return rows;
}

function render() {
  document.getElementById("menu-price-label").textContent = `20.000đ — ${dong(priceInput.value)}`;
  const rows = visibleDishes();
  document.getElementById("menu-count").textContent = `Hiển thị ${rows.length} món ăn${selectedCategoryId || uncategorizedOnly ? " trong danh mục đã chọn" : ""}`;
  if (loadError) { grid.innerHTML = '<p class="cart-empty">Không tải được thực đơn. Vui lòng thử tải lại trang.</p>'; return; }
  if (!rows.length) {
    grid.innerHTML = '<p class="cart-empty">Không có món phù hợp bộ lọc.</p>';
    return;
  }
  grid.innerHTML = rows.map((dish, index) => `
    <article class="menu-card">
      <a href="dish.html?id=${encodeURIComponent(dish.id)}">
        <div class="art ${dish.tone}">${dish.image_url ? `<img class="dish-photo" src="${escapeHtml(optimizeDishImageUrl(dish.image_url))}" alt="${escapeHtml(dish.name)}" loading="lazy" decoding="async">` : '<div class="plate"><span><i></i><i></i><i></i></span></div>'}</div>
        <h3>${escapeHtml(dish.name)}</h3>
        <p>${escapeHtml(dish.desc)}</p>
      </a>
      <div class="menu-foot">
        <strong>${dong(dish.price)}</strong>
        <button type="button" class="menu-add" data-add="${index}" aria-label="Thêm ${escapeHtml(dish.name)}">+</button>
      </div>
    </article>`).join("");
  grid.querySelectorAll(".dish-photo").forEach((image) => {
    image.addEventListener("error", () => {
      const fallback = document.createElement("div");
      fallback.className = "plate";
      fallback.innerHTML = "<span><i></i><i></i><i></i></span>";
      image.replaceWith(fallback);
    }, { once: true });
  });
  grid.querySelectorAll("[data-add]").forEach((button) => {
    button.addEventListener("click", () => {
      const dish = rows[Number(button.dataset.add)];
      addToCart({
        dish_id: dish.id,
        name: dish.name,
        size: "Thường",
        toppings: [],
        unitPrice: dish.price,
        qty: 1,
        tone: dish.tone.includes("green") || dish.tone.includes("mint") ? "green" : "peach",
      });
      showToast(`Đã thêm ${dish.name} vào giỏ hàng`);
    });
  });
}

function renderCategoryFilters() {
  const filters = document.getElementById("menu-category-options");
  if (!filters) return;
  const categoryMap = new Map();
  dishes.forEach((dish) => {
    if (!dish.category_id || !dish.category_name) return;
    const key = String(dish.category_id);
    const current = categoryMap.get(key) || { id: key, name: dish.category_name, count: 0 };
    current.count += 1;
    categoryMap.set(key, current);
  });
  const uncategorizedCount = dishes.filter((dish) => !dish.category_id).length;
  const selected = selectedCategoryId ? `id:${selectedCategoryId}` : uncategorizedOnly ? "uncategorized" : "all";
  const buttons = [
    `<button class="menu-category-chip ${selected === "all" ? "is-active" : ""}" type="button" data-category-id="" aria-pressed="${selected === "all"}">Tất cả món <span>${dishes.length}</span></button>`,
    ...[...categoryMap.values()].map((category) => `<button class="menu-category-chip ${selected === `id:${category.id}` ? "is-active" : ""}" type="button" data-category-id="${escapeHtml(category.id)}" aria-pressed="${selected === `id:${category.id}`}">${escapeHtml(category.name)} <span>${category.count}</span></button>`),
  ];
  if (uncategorizedCount) {
    buttons.push(`<button class="menu-category-chip ${selected === "uncategorized" ? "is-active" : ""}" type="button" data-category-id="uncategorized" aria-pressed="${selected === "uncategorized"}">Chưa phân loại <span>${uncategorizedCount}</span></button>`);
  }
  filters.innerHTML = buttons.join("");
}

priceInput.addEventListener("input", render);
document.getElementById("menu-search").addEventListener("input", render);
document.getElementById("menu-sort").addEventListener("change", render);
document.getElementById("menu-category-options")?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-category-id]");
  if (!button) return;
  const value = button.dataset.categoryId;
  selectedCategoryId = value && value !== "uncategorized" ? value : "";
  uncategorizedOnly = value === "uncategorized";
  renderCategoryFilters();
  render();
});

document.getElementById("menu-clear").addEventListener("click", () => {
  priceInput.value = "100000";
  document.getElementById("menu-search").value = "";
  document.getElementById("menu-sort").value = "popular";
  selectedCategoryId = "";
  uncategorizedOnly = false;
  window.history.replaceState({}, "", window.location.pathname);
  renderCategoryFilters();
  render();
});

async function loadDishes() {
  try {
    const response = await fetch(`${CONFIG.API_BASE_URL}/menu/dishes`);
    if (!response.ok) throw new Error("Không tải được thực đơn");
    const rows = await readApiResponse(response);
    if (!Array.isArray(rows)) throw new Error("Dữ liệu thực đơn không hợp lệ");
    dishes = rows.map((dish, index) => ({
      id: Number(dish.id),
      name: dish.name,
      desc: dish.description || "Món trong thực đơn hôm nay",
      price: Number(dish.price) || 0,
      image_url: dish.image_url || "",
      category_id: dish.category_id == null ? null : Number(dish.category_id),
      category_name: dish.category_name || "",
      tone: TONES[index % TONES.length],
    })).filter((dish) => Number.isInteger(dish.id) && dish.id > 0);
    renderCategoryFilters();
  } catch (error) {
    loadError = true;
  }
  render();
}

render();
loadDishes();

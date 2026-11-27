const homeTones = ["art-peach", "art-green", "art-mint", "art-blue", "art-rose", "art-blush"];

function homeEscape(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function homeMoney(value) {
  return `${Number(value || 0).toLocaleString("vi-VN")}₫`;
}

function dishPhoto(dish, index, className = "food-photo") {
  const fallback = `<div class="dish-photo-fallback ${homeTones[index % homeTones.length]}" aria-label="Chưa có ảnh món ăn">🍽</div>`;
  if (!dish.image_url) return fallback;
  return `<img class="${className}" src="${homeEscape(optimizeDishImageUrl(dish.image_url, 720))}" alt="${homeEscape(dish.name)}" loading="lazy" decoding="async" data-photo-fallback>`;
}

function renderDishCard(dish, index) {
  return `<a class="food-card" href="pages/customer/dish.html?id=${encodeURIComponent(dish.id)}">
    <div class="food-card-photo">${dishPhoto(dish, index)}</div>
    <div class="food-card-content">
      <h3>${homeEscape(dish.name)}</h3>
      <p>${homeEscape(dish.description || dish.category_name || "Món ngon mỗi ngày")}</p>
      <strong>${homeMoney(dish.price)}</strong>
    </div>
  </a>`;
}

function bindPhotoFallbacks(root) {
  root.querySelectorAll("[data-photo-fallback]").forEach((image) => {
    image.addEventListener("error", () => {
      const fallback = document.createElement("div");
      fallback.className = `dish-photo-fallback ${homeTones[Math.floor(Math.random() * homeTones.length)]}`;
      fallback.textContent = "🍽";
      fallback.setAttribute("aria-label", "Không tải được ảnh món ăn");
      image.replaceWith(fallback);
    }, { once: true });
  });
}

function categoryHref(category) {
  const params = new URLSearchParams();
  if (category.id == null) params.set("uncategorized", "1");
  else params.set("category_id", String(category.id));
  return `pages/customer/menu.html?${params.toString()}`;
}

function renderHomeCategories(categories) {
  const root = document.getElementById("home-cats");
  if (!categories.length) {
    root.innerHTML = '<p class="home-state">Chưa có danh mục món ăn.</p>';
    return;
  }
  root.innerHTML = categories.map((category, index) => `<a class="cat-card" href="${categoryHref(category)}">
    <span class="cat-card-icon" aria-hidden="true">${["🍜", "🍚", "🥗", "🍰", "🥤", "🍲"][index % 6]}</span>
    <span class="cat-card-copy"><strong>${homeEscape(category.name)}</strong><small>${category.dishes.length} món</small></span>
    <span class="cat-card-arrow" aria-hidden="true">↗</span>
  </a>`).join("");
}

function updateCarousel(section) {
  const windowEl = section.querySelector(".home-carousel-window");
  const track = section.querySelector(".home-carousel-track");
  if (!windowEl || !track || !track.children.length) return;
  const gap = parseFloat(getComputedStyle(track).gap || 0);
  const maxVisible = Number.parseInt(getComputedStyle(windowEl).getPropertyValue("--carousel-visible"), 10) || 4;
  const visible = Math.max(1, Math.min(maxVisible, track.children.length));
  const cardWidth = (windowEl.clientWidth - gap * (maxVisible - 1)) / maxVisible;
  [...track.children].forEach((card) => { card.style.flexBasis = `${cardWidth}px`; });
  const step = cardWidth + gap;
  const maxIndex = Math.max(0, track.children.length - visible);
  const index = Math.min(Number(section.dataset.slideIndex || 0), maxIndex);
  section.dataset.slideIndex = String(index);
  track.style.transform = `translateX(${-index * step}px)`;
  const previous = section.querySelector('[data-slide="prev"]');
  const next = section.querySelector('[data-slide="next"]');
  previous.disabled = index === 0;
  next.disabled = index >= maxIndex;
  const controls = section.querySelector(".home-carousel-controls");
  controls.hidden = maxIndex === 0;
}

function renderCategorySections(categories) {
  const root = document.getElementById("home-category-sections");
  if (!categories.length) {
    root.innerHTML = '<p class="home-state">Chưa có món theo danh mục để hiển thị.</p>';
    return;
  }
  root.innerHTML = categories.map((category, sectionIndex) => {
    const featuredDishes = category.dishes.slice(0, 6);
    return `<section class="home-category-section" data-carousel-section data-slide-index="0">
      <header class="home-category-heading">
        <div><p class="home-category-eyebrow">KHÁM PHÁ THEO DANH MỤC</p><h2>${homeEscape(category.name)}</h2><span>${category.dishes.length} món ngon đang chờ bạn</span></div>
        <a class="home-view-all" href="${categoryHref(category)}">Xem tất cả <span aria-hidden="true">→</span></a>
      </header>
      <div class="home-carousel">
        <div class="home-carousel-window"><div class="home-carousel-track">
          ${featuredDishes.map((dish, dishIndex) => renderDishCard(dish, sectionIndex + dishIndex)).join("")}
        </div></div>
        <div class="home-carousel-controls" ${featuredDishes.length <= 4 ? "hidden" : ""}>
          <button class="carousel-arrow" type="button" data-slide="prev" aria-label="Hiện các món trước" disabled>←</button>
          <button class="carousel-arrow" type="button" data-slide="next" aria-label="Hiện các món tiếp theo">→</button>
        </div>
      </div>
    </section>`;
  }).join("");

  root.querySelectorAll("[data-carousel-section]").forEach((section) => {
    section.addEventListener("click", (event) => {
      const button = event.target.closest("[data-slide]");
      if (!button) return;
      section.dataset.slideIndex = String(Number(section.dataset.slideIndex || 0) + (button.dataset.slide === "next" ? 1 : -1));
      updateCarousel(section);
    });
    updateCarousel(section);
  });
  bindPhotoFallbacks(root);
}

async function loadHomeDishes() {
  const favorites = document.getElementById("home-favorites");
  const categorySections = document.getElementById("home-category-sections");
  try {
    const rows = await api.get("/menu/dishes");
    if (!Array.isArray(rows)) throw new Error("Dữ liệu món ăn không đúng định dạng.");
    const dishes = rows.filter((dish) => dish && Number(dish.id) > 0 && dish.is_available !== false)
      .map((dish) => ({
        ...dish,
        id: Number(dish.id),
        price: Number(dish.price) || 0,
        category_id: dish.category_id == null ? null : Number(dish.category_id),
        category_name: dish.category_name || "Món khác",
      }));

    const groups = new Map();
    dishes.forEach((dish) => {
      const key = dish.category_id == null ? "uncategorized" : String(dish.category_id);
      if (!groups.has(key)) groups.set(key, { id: dish.category_id, name: dish.category_name, dishes: [] });
      groups.get(key).dishes.push(dish);
    });
    const categories = [...groups.values()];

    favorites.innerHTML = dishes.length
      ? dishes.slice(0, 4).map(renderDishCard).join("")
      : '<p class="home-state">Thực đơn chưa có món đang bán.</p>';
    renderHomeCategories(categories);
    renderCategorySections(categories);
    bindPhotoFallbacks(favorites);

    const heroDish = dishes.find((dish) => dish.image_url);
    const hero = document.getElementById("home-hero-image");
    if (heroDish && hero) {
      const image = document.createElement("img");
      image.className = "home-hero-photo";
      image.src = optimizeDishImageUrl(heroDish.image_url, 1200);
      image.alt = `Món nổi bật: ${heroDish.name}`;
      image.loading = "eager";
      image.decoding = "async";
      image.addEventListener("error", () => image.remove(), { once: true });
      hero.prepend(image);
    }

    window.addEventListener("resize", () => {
      document.querySelectorAll("[data-carousel-section]").forEach(updateCarousel);
    }, { passive: true });
  } catch (error) {
    const message = homeEscape(error.message || "Không tải được thực đơn.");
    favorites.innerHTML = `<p class="home-state is-error">${message}</p>`;
    document.getElementById("home-cats").innerHTML = '<p class="home-state is-error">Không tải được danh mục món ăn.</p>';
    categorySections.innerHTML = `<p class="home-state is-error">${message}</p>`;
  }
}

loadHomeDishes();

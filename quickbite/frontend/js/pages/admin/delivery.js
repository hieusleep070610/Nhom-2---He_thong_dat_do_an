const token = localStorage.getItem("access_token") || sessionStorage.getItem("access_token");
const fields = {
  address: document.getElementById("storeAddress"),
  latitude: document.getElementById("storeLatitude"),
  longitude: document.getElementById("storeLongitude"),
};
const message = document.getElementById("storeLocationMessage");
let map;
let marker;

function setStorePoint(lat, lon) {
  fields.latitude.value = Number(lat).toFixed(7);
  fields.longitude.value = Number(lon).toFixed(7);
  const point = [Number(lat), Number(lon)];
  if (marker) marker.setLatLng(point);
  else {
    marker = L.marker(point, { draggable: true }).addTo(map);
    marker.on("dragend", (event) => {
      const p = event.target.getLatLng();
      fields.latitude.value = p.lat.toFixed(7);
      fields.longitude.value = p.lng.toFixed(7);
    });
  }
}

async function request(path, options = {}) {
  const response = await fetch(`${CONFIG.API_BASE_URL}${path}`, {
    ...options,
    headers: { ...(options.headers || {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.body ? { "Content-Type": "application/json" } : {}) },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || payload.detail || `Lỗi ${response.status}`);
  return payload?.statusCode ? payload.data : payload;
}

async function init() {
  map = L.map("store-map").setView([20.9869444, 105.765], 16);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
  map.on("click", (event) => setStorePoint(event.latlng.lat, event.latlng.lng));
  try {
    const store = await request("/delivery/store-location");
    if (store.configured) {
      fields.address.value = store.address || "";
      setStorePoint(store.latitude, store.longitude);
      map.setView([store.latitude, store.longitude], 15);
      message.textContent = "Đã tải vị trí cửa hàng. Nhấp bản đồ để đổi ghim.";
    }
  } catch (error) { message.textContent = error.message || "Không tải được vị trí cửa hàng."; }
}

document.getElementById("deliveryStoreForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await request("/delivery/store-location", { method: "PUT", body: JSON.stringify({ address: fields.address.value.trim(), latitude: Number(fields.latitude.value), longitude: Number(fields.longitude.value) }) });
    message.textContent = "Đã lưu vị trí cửa hàng.";
  } catch (error) { message.textContent = error.message || "Không lưu được vị trí cửa hàng."; }
});

init();

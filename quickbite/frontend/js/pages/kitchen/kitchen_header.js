function syncKitchenViewport() {
  const header = document.querySelector(".topbar");
  if (header) document.documentElement.style.setProperty("--kitchen-topbar-height", header.offsetHeight + "px");
}

syncKitchenViewport();
window.addEventListener("resize", syncKitchenViewport);
if ("ResizeObserver" in window) {
  const kitchenHeaderObserver = new ResizeObserver(syncKitchenViewport);
  const header = document.querySelector(".topbar");
  if (header) kitchenHeaderObserver.observe(header);
}

document.querySelectorAll("[data-kitchen-logout]").forEach((button) => {
  button.addEventListener("click", () => {
    [localStorage, sessionStorage].forEach((store) => {
      ["access_token", "refresh_token", "user", "token", "auth_token"].forEach((key) => store.removeItem(key));
    });
    window.location.replace("customer/login.html");
  });
});

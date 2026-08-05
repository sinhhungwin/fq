const THEME_KEY = "shopHelperTheme";

export function createUi() {
  const toastElement = document.querySelector("#appToast");
  const toast = bootstrap.Toast.getOrCreateInstance(toastElement, { delay: 2400 });

  function showToast(message) {
    $("#toastMessage").text(message);
    toast.show();
  }

  function applyTheme(theme) {
    const isDark = theme === "dark";
    document.documentElement.dataset.bsTheme = isDark ? "dark" : "light";
    $("#themeToggle")
      .attr("aria-label", isDark ? "Use light theme" : "Use dark theme")
      .find("i")
      .attr("class", isDark ? "bi bi-sun" : "bi bi-moon");
    localStorage.setItem(THEME_KEY, isDark ? "dark" : "light");
  }

  $("#themeToggle").on("click", () => {
    const current = document.documentElement.dataset.bsTheme;
    applyTheme(current === "dark" ? "light" : "dark");
  });

  applyTheme(localStorage.getItem(THEME_KEY) || "light");
  document.querySelectorAll('[data-bs-toggle="tooltip"]').forEach((element) => {
    bootstrap.Tooltip.getOrCreateInstance(element);
  });

  return { showToast };
}

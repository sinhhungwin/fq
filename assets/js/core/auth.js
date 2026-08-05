export function createAuth(db, ui) {
  const modalElement = document.querySelector("#authModal");
  const modal = bootstrap.Modal.getOrCreateInstance(modalElement);
  let user = null;

  function render() {
    const $button = $("#authButton");
    $button.find("i").attr("class", user ? "bi bi-box-arrow-right" : "bi bi-person");
    $button.find("span").text(user ? "Sign out" : "Admin sign in");
    $button.attr("title", user?.email || "Sign in to manage templates");
    $(document).trigger("app:auth-changed", [user]);
  }

  async function init() {
    if (!db) {
      render();
      return;
    }
    const { data } = await db.auth.getSession();
    user = data.session?.user || null;
    db.auth.onAuthStateChange((_event, session) => {
      user = session?.user || null;
      render();
    });
    render();
  }

  $("#authButton").on("click", async () => {
    if (!db) return ui.showToast("Supabase is not configured");
    if (!user) {
      modal.show();
      modalElement.addEventListener("shown.bs.modal", () => $("#emailInput").trigger("focus"), { once: true });
      return;
    }
    const { error } = await db.auth.signOut({ scope: "local" });
    ui.showToast(error ? error.message : "Signed out");
  });

  $("#authForm").on("submit", async function (event) {
    event.preventDefault();
    const $submit = $(this).find('[type="submit"]').prop("disabled", true);
    const { error } = await db.auth.signInWithPassword({
      email: $("#emailInput").val().trim(),
      password: $("#passwordInput").val(),
    });
    $submit.prop("disabled", false);
    if (error) return ui.showToast(error.message);
    this.reset();
    modal.hide();
    ui.showToast("Signed in");
  });

  return { init, getUser: () => user, open: () => modal.show() };
}

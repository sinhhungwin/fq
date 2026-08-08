import { createUi } from "./core/ui.js";
import { createAuth } from "./core/auth.js";
import { createFaqModule } from "../../modules/faq/faq.js";
import { createLensStockModule } from "../../modules/lens-stock/lens-stock.js";
import { createPrescriptionReaderModule } from "../../modules/prescription-reader/prescription-reader.js";

const modules = [
  {
    id: "faq",
    title: "FAQ Templates",
    create: createFaqModule,
  },
  {
    id: "lens-stock",
    title: "Lens Stock Checker",
    create: createLensStockModule,
  },
  {
    id: "prescription-reader",
    title: "Đọc đơn kính",
    create: createPrescriptionReaderModule,
  },
];

$(async function () {
  const ui = createUi();
  const db = createSupabaseClient();
  const auth = createAuth(db, ui);
  const context = { db, auth, ui };
  let activeModule = null;

  await auth.init();
  renderConnection(Boolean(db));

  async function openModule(moduleId) {
    const definition = modules.find((item) => item.id === moduleId) || modules[0];
    const sidebar = bootstrap.Offcanvas.getInstance(document.querySelector("#appSidebar"));
    sidebar?.hide();
    await activeModule?.unmount?.();
    $(".module-link").removeClass("active").filter(`[data-module="${definition.id}"]`).addClass("active");
    $("#pageTitle").text(definition.title);
    activeModule = definition.create(context);
    await activeModule.mount(document.querySelector("#moduleRoot"));
  }

  $(window).on("hashchange", () => openModule(location.hash.slice(1)));
  await openModule(location.hash.slice(1));
});

function createSupabaseClient() {
  const config = window.APP_CONFIG;
  const configured =
    config?.supabaseUrl?.startsWith("https://") &&
    !config.supabaseUrl.includes("YOUR_PROJECT_ID") &&
    config?.supabasePublishableKey &&
    !config.supabasePublishableKey.includes("YOUR_PUBLISHABLE");

  return configured && window.supabase?.createClient
    ? window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey)
    : null;
}

function renderConnection(connected) {
  $("#connectionIndicator").toggleClass("offline", !connected);
  $("#connectionLabel").text(connected ? "Supabase connected" : "Configuration required");
}

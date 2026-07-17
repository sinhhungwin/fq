const RECENT_KEY = "opticalFaqRecent";
const THEME_KEY = "opticalFaqTheme";
const MAX_RECENT = 5;

const state = {
  templates: [],
  query: "",
  activeTag: "",
  editMode: false,
  recentIds: [],
  user: null,
  loading: true,
};

const els = {
  search: document.querySelector("#searchInput"),
  activeFilters: document.querySelector("#activeFilters"),
  templateList: document.querySelector("#templateList"),
  recentList: document.querySelector("#recentList"),
  recentSection: document.querySelector("#recentSection"),
  resultCount: document.querySelector("#resultCount"),
  emptyState: document.querySelector("#emptyState"),
  toast: document.querySelector("#toast"),
  editToggle: document.querySelector("#editToggle"),
  editPanel: document.querySelector("#editPanel"),
  addTemplate: document.querySelector("#addTemplate"),
  templateForm: document.querySelector("#templateForm"),
  templateId: document.querySelector("#templateId"),
  titleInput: document.querySelector("#titleInput"),
  tagsInput: document.querySelector("#tagsInput"),
  contentInput: document.querySelector("#contentInput"),
  copyJson: document.querySelector("#copyJson"),
  cancelEdit: document.querySelector("#cancelEdit"),
  clearRecent: document.querySelector("#clearRecent"),
  themeToggle: document.querySelector("#themeToggle"),
  authButton: document.querySelector("#authButton"),
  authDialog: document.querySelector("#authDialog"),
  authForm: document.querySelector("#authForm"),
  emailInput: document.querySelector("#emailInput"),
  passwordInput: document.querySelector("#passwordInput"),
  cancelAuth: document.querySelector("#cancelAuth"),
};

let db;

document.addEventListener("DOMContentLoaded", init);

async function init() {
  applyTheme(localStorage.getItem(THEME_KEY) || "light");
  state.recentIds = readJson(RECENT_KEY, []);
  bindEvents();

  const config = window.APP_CONFIG;
  const isConfigured =
    config?.supabaseUrl?.startsWith("https://") &&
    !config.supabaseUrl.includes("YOUR_PROJECT_ID") &&
    config?.supabasePublishableKey &&
    !config.supabasePublishableKey.includes("YOUR_PUBLISHABLE");

  if (!isConfigured || !window.supabase?.createClient) {
    state.loading = false;
    render();
    showToast("Missing Supabase config");
    return;
  }

  db = window.supabase.createClient(
    config.supabaseUrl,
    config.supabasePublishableKey
  );

  const { data } = await db.auth.getSession();
  state.user = data.session?.user || null;
  db.auth.onAuthStateChange((_event, session) => {
    state.user = session?.user || null;
    if (!state.user) closeEditMode();
    renderAuth();
  });

  await loadTemplates();
  els.search.focus();
}

async function loadTemplates() {
  state.loading = true;
  renderResults();
  const { data, error } = await db
    .from("faq_templates")
    .select("id,title,tags,content")
    .order("id", { ascending: false });

  state.loading = false;
  if (error) {
    state.templates = [];
    showToast(`Load failed: ${error.message}`);
  } else {
    state.templates = normalizeTemplates(data || []);
  }
  render();
}

function bindEvents() {
  els.search.addEventListener("input", () => {
    state.query = els.search.value.trim().toLowerCase();
    renderResults();
  });

  document.addEventListener("keydown", (event) => {
    const isTyping = event.target.matches("input, textarea");
    if (event.key === "/" && !isTyping) {
      event.preventDefault();
      els.search.focus();
      els.search.select();
    }
    if (event.key === "Enter" && event.target === els.search) {
      const first = getFilteredTemplates()[0];
      if (first) copyTemplate(first.id);
    }
  });

  els.templateList.addEventListener("click", handleListClick);
  els.recentList.addEventListener("click", handleListClick);
  els.editToggle.addEventListener("click", toggleEditMode);
  els.addTemplate.addEventListener("click", () => {
    clearForm();
    els.titleInput.focus();
  });
  els.copyJson.addEventListener("click", copyTemplatesJson);
  els.cancelEdit.addEventListener("click", clearForm);
  els.clearRecent.addEventListener("click", () => {
    state.recentIds = [];
    saveJson(RECENT_KEY, []);
    renderRecent();
  });
  els.templateForm.addEventListener("submit", saveTemplateFromForm);
  els.themeToggle.addEventListener("click", () => {
    const next = document.documentElement.classList.contains("dark") ? "light" : "dark";
    applyTheme(next);
    localStorage.setItem(THEME_KEY, next);
  });
  els.authButton.addEventListener("click", handleAuthButton);
  els.cancelAuth.addEventListener("click", () => els.authDialog.close());
  els.authForm.addEventListener("submit", signIn);
}

async function handleAuthButton() {
  if (!db) {
    showToast("Configure Supabase first");
    return;
  }
  if (state.user) {
    const { error } = await db.auth.signOut({ scope: "local" });
    showToast(error ? error.message : "Signed out");
    return;
  }
  els.authDialog.showModal();
  els.emailInput.focus();
}

async function signIn(event) {
  event.preventDefault();
  if (!db) {
    showToast("Configure Supabase first");
    return;
  }
  const submit = els.authForm.querySelector('[type="submit"]');
  submit.disabled = true;
  const { error } = await db.auth.signInWithPassword({
    email: els.emailInput.value.trim(),
    password: els.passwordInput.value,
  });
  submit.disabled = false;
  if (error) {
    showToast(error.message);
    return;
  }
  els.authForm.reset();
  els.authDialog.close();
  showToast("Signed in");
}

function toggleEditMode() {
  if (!db) {
    showToast("Configure Supabase first");
    return;
  }
  if (!state.user) {
    els.authDialog.showModal();
    return;
  }
  state.editMode = !state.editMode;
  els.editPanel.hidden = !state.editMode;
  els.addTemplate.hidden = !state.editMode;
  els.editToggle.textContent = state.editMode ? "Done Editing" : "Edit Mode";
  if (!state.editMode) clearForm();
  renderResults();
}

function closeEditMode() {
  state.editMode = false;
  els.editPanel.hidden = true;
  els.addTemplate.hidden = true;
  els.editToggle.textContent = "Edit Mode";
  clearForm();
  renderResults();
}

function handleListClick(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const id = Number(button.closest("[data-id]")?.dataset.id);
  if (button.dataset.action === "copy") copyTemplate(id);
  if (button.dataset.action === "tag") setActiveTag(button.dataset.tag);
  if (button.dataset.action === "edit") editTemplate(id);
  if (button.dataset.action === "delete") deleteTemplate(id);
}

function render() {
  renderAuth();
  renderFilters();
  renderResults();
  renderRecent();
}

function renderAuth() {
  els.authButton.textContent = state.user ? "Sign Out" : "Admin Sign In";
  els.authButton.title = state.user?.email || "Sign in to manage templates";
}

function renderResults() {
  const results = getFilteredTemplates();
  els.resultCount.textContent = state.loading
    ? "Loading…"
    : `${results.length} template${results.length === 1 ? "" : "s"}`;
  renderTemplateList(els.templateList, results, state.editMode);
  els.emptyState.hidden = state.loading || results.length > 0;
  renderFilters();
}

function renderRecent() {
  const recent = state.recentIds
    .map((id) => state.templates.find((template) => template.id === id))
    .filter(Boolean);
  els.recentSection.hidden = recent.length === 0;
  renderTemplateList(els.recentList, recent, false);
}

function renderFilters() {
  els.activeFilters.textContent = "";
  if (!state.activeTag) return;
  const pill = document.createElement("button");
  pill.className = "filter-pill";
  pill.type = "button";
  pill.textContent = `Tag: ${state.activeTag} ×`;
  pill.addEventListener("click", () => setActiveTag(""));
  els.activeFilters.append(pill);
}

function renderTemplateList(container, templates, editable) {
  container.textContent = "";
  const fragment = document.createDocumentFragment();
  templates.forEach((template) => fragment.append(createTemplateCard(template, editable)));
  container.append(fragment);
}

function createTemplateCard(template, editable) {
  const card = document.createElement("article");
  card.className = "template-card";
  card.dataset.id = String(template.id);
  const main = document.createElement("div");
  main.className = "template-main";
  const title = document.createElement("div");
  title.className = "template-title";
  title.textContent = template.title;
  const tags = document.createElement("div");
  tags.className = "tags";
  template.tags.forEach((tagText) => {
    const tag = makeActionButton(tagText, "tag", "tag");
    tag.dataset.tag = tagText;
    tags.append(tag);
  });
  const preview = document.createElement("p");
  preview.className = "preview";
  preview.textContent = template.content;
  const actions = document.createElement("div");
  actions.className = "card-actions";
  actions.append(makeActionButton("Copy", "copy", "primary-button"));
  if (editable) {
    actions.append(makeActionButton("Edit", "edit", "secondary-button"));
    actions.append(makeActionButton("Delete", "delete", "danger-button"));
  }
  main.append(title, tags, preview);
  card.append(main, actions);
  return card;
}

function makeActionButton(label, action, className) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.dataset.action = action;
  button.textContent = label;
  return button;
}

function getFilteredTemplates() {
  if (!state.query && !state.activeTag) return state.templates;
  return state.templates.filter((template) => {
    if (state.activeTag && !template.tags.includes(state.activeTag)) return false;
    return !state.query || template.searchText.includes(state.query);
  });
}

async function saveTemplateFromForm(event) {
  event.preventDefault();
  if (!state.user) return showToast("Sign in required");
  const id = Number(els.templateId.value);
  const payload = {
    title: els.titleInput.value.trim(),
    tags: [...new Set(els.tagsInput.value.split(",").map((tag) => tag.trim().toLowerCase()).filter(Boolean))],
    content: els.contentInput.value.trim(),
  };
  const submit = els.templateForm.querySelector('[type="submit"]');
  submit.disabled = true;
  const query = id
    ? db.from("faq_templates").update(payload).eq("id", id).select().single()
    : db.from("faq_templates").insert(payload).select().single();
  const { data, error } = await query;
  submit.disabled = false;
  if (error) return showToast(error.message);

  const saved = normalizeTemplate(data);
  state.templates = id
    ? state.templates.map((item) => (item.id === id ? saved : item))
    : [saved, ...state.templates];
  clearForm();
  render();
  showToast("Saved");
}

function editTemplate(id) {
  const template = state.templates.find((item) => item.id === id);
  if (!template) return;
  els.templateId.value = template.id;
  els.titleInput.value = template.title;
  els.tagsInput.value = template.tags.join(", ");
  els.contentInput.value = template.content;
  els.titleInput.focus();
}

async function deleteTemplate(id) {
  const template = state.templates.find((item) => item.id === id);
  if (!template || !window.confirm(`Delete "${template.title}"?`)) return;
  const { error } = await db.from("faq_templates").delete().eq("id", id);
  if (error) return showToast(error.message);
  state.templates = state.templates.filter((item) => item.id !== id);
  state.recentIds = state.recentIds.filter((recentId) => recentId !== id);
  saveJson(RECENT_KEY, state.recentIds);
  clearForm();
  render();
  showToast("Deleted");
}

async function copyTemplate(id) {
  const template = state.templates.find((item) => item.id === id);
  if (!template) return;
  try {
    await copyText(template.content);
    state.recentIds = [id, ...state.recentIds.filter((recentId) => recentId !== id)].slice(0, MAX_RECENT);
    saveJson(RECENT_KEY, state.recentIds);
    renderRecent();
    showToast("Copied ✅");
  } catch (_error) {
    showToast("Copy failed");
  }
}

async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.cssText = "position:fixed;opacity:0";
  document.body.append(textarea);
  textarea.select();
  document.execCommand("copy");
  textarea.remove();
}

function setActiveTag(tag) {
  state.activeTag = tag;
  renderResults();
  els.search.focus();
}

function clearForm() {
  els.templateForm.reset();
  els.templateId.value = "";
}

async function copyTemplatesJson() {
  try {
    await copyText(`${JSON.stringify(getSerializableTemplates(), null, 2)}\n`);
    showToast("JSON copied");
  } catch (_error) {
    showToast("Copy failed");
  }
}

function getSerializableTemplates() {
  return state.templates.map(({ id, title, tags, content }) => ({ id, title, tags, content }));
}

function normalizeTemplates(templates) {
  return templates.map(normalizeTemplate).filter((template) => template.title && template.content);
}

function normalizeTemplate(template) {
  const normalized = {
    id: Number(template.id),
    title: String(template.title || "").trim(),
    tags: Array.isArray(template.tags) ? template.tags.map((tag) => String(tag).trim().toLowerCase()).filter(Boolean) : [],
    content: String(template.content || "").trim(),
  };
  normalized.searchText = [normalized.title, normalized.tags.join(" "), normalized.content].join(" ").toLowerCase();
  return normalized;
}

function applyTheme(theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  els.themeToggle.textContent = theme === "dark" ? "☀" : "◐";
}

function readJson(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch (_error) {
    return fallback;
  }
}

function saveJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

let toastTimer;
function showToast(message) {
  window.clearTimeout(toastTimer);
  els.toast.textContent = message;
  els.toast.classList.add("show");
  toastTimer = window.setTimeout(() => els.toast.classList.remove("show"), 2500);
}

const STORAGE_KEY = "opticalFaqTemplates";
const CACHE_KEY = "opticalFaqTemplateCache";
const RECENT_KEY = "opticalFaqRecent";
const THEME_KEY = "opticalFaqTheme";
const MAX_RECENT = 5;

const state = {
  templates: [],
  query: "",
  activeTag: "",
  editMode: false,
  recentIds: [],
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
};

document.addEventListener("DOMContentLoaded", init);

async function init() {
  applyTheme(localStorage.getItem(THEME_KEY) || "light");
  state.recentIds = readJson(RECENT_KEY, []);
  state.templates = await loadTemplates();
  bindEvents();
  render();
  els.search.focus();
}

async function loadTemplates() {
  const saved = readJson(STORAGE_KEY, null);
  if (Array.isArray(saved)) return normalizeTemplates(saved);

  try {
    const response = await fetch("faq.json", { cache: "no-store" });
    if (!response.ok) throw new Error("Could not load faq.json");
    const data = await response.json();
    const templates = normalizeTemplates(data);
    saveJson(CACHE_KEY, templates.map(({ id, title, tags, content }) => ({ id, title, tags, content })));
    return templates;
  } catch (error) {
    const cached = readJson(CACHE_KEY, null);
    if (Array.isArray(cached)) return normalizeTemplates(cached);
    showToast("Run with a local server to load faq.json");
    return [];
  }
}

function bindEvents() {
  els.search.addEventListener("input", () => {
    state.query = els.search.value.trim().toLowerCase();
    renderResults();
  });

  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const isTyping = target.matches("input, textarea");

    if (event.key === "/" && !isTyping) {
      event.preventDefault();
      els.search.focus();
      els.search.select();
    }

    if (event.key === "Enter" && target === els.search) {
      const first = getFilteredTemplates()[0];
      if (first) copyTemplate(first.id);
    }
  });

  els.templateList.addEventListener("click", handleListClick);
  els.recentList.addEventListener("click", handleListClick);

  els.editToggle.addEventListener("click", () => {
    state.editMode = !state.editMode;
    els.editPanel.hidden = !state.editMode;
    els.addTemplate.hidden = !state.editMode;
    els.editToggle.textContent = state.editMode ? "Done Editing" : "Edit Mode";
    if (!state.editMode) clearForm();
    renderResults();
  });

  els.addTemplate.addEventListener("click", () => {
    clearForm();
    els.titleInput.focus();
  });

  els.copyJson.addEventListener("click", copyTemplatesJson);
  els.cancelEdit.addEventListener("click", clearForm);
  els.clearRecent.addEventListener("click", () => {
    state.recentIds = [];
    saveJson(RECENT_KEY, state.recentIds);
    renderRecent();
  });

  els.templateForm.addEventListener("submit", (event) => {
    event.preventDefault();
    saveTemplateFromForm();
  });

  els.themeToggle.addEventListener("click", () => {
    const nextTheme = document.documentElement.classList.contains("dark") ? "light" : "dark";
    applyTheme(nextTheme);
    localStorage.setItem(THEME_KEY, nextTheme);
  });
}

function handleListClick(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const id = Number(button.closest("[data-id]")?.dataset.id);
  const action = button.dataset.action;

  if (action === "copy") copyTemplate(id);
  if (action === "tag") setActiveTag(button.dataset.tag);
  if (action === "edit") editTemplate(id);
  if (action === "delete") deleteTemplate(id);
}

function render() {
  renderFilters();
  renderResults();
  renderRecent();
}

function renderResults() {
  const results = getFilteredTemplates();
  els.resultCount.textContent = `${results.length} template${results.length === 1 ? "" : "s"}`;
  renderTemplateList(els.templateList, results, { editable: state.editMode });
  els.emptyState.hidden = results.length > 0;
  renderFilters();
}

function renderRecent() {
  const recent = state.recentIds
    .map((id) => state.templates.find((template) => template.id === id))
    .filter(Boolean);

  els.recentSection.hidden = recent.length === 0;
  renderTemplateList(els.recentList, recent, { editable: false });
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

function renderTemplateList(container, templates, options) {
  container.textContent = "";
  const fragment = document.createDocumentFragment();

  for (const template of templates) {
    fragment.append(createTemplateCard(template, options.editable));
  }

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
  for (const tagText of template.tags) {
    const tag = document.createElement("button");
    tag.className = "tag";
    tag.type = "button";
    tag.dataset.action = "tag";
    tag.dataset.tag = tagText;
    tag.textContent = tagText;
    tags.append(tag);
  }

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
  const query = state.query;
  const tag = state.activeTag;

  if (!query && !tag) return state.templates;

  return state.templates.filter((template) => {
    const tagMatch = !tag || template.tags.includes(tag);
    if (!tagMatch) return false;
    if (!query) return true;
    return template.searchText.includes(query);
  });
}

async function copyTemplate(id) {
  const template = state.templates.find((item) => item.id === id);
  if (!template) return;

  try {
    await copyText(template.content);
    rememberTemplate(id);
    showToast("Copied ✅");
  } catch (error) {
    showToast("Copy failed");
  }
}

async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.append(textarea);
  textarea.select();
  document.execCommand("copy");
  textarea.remove();
}

function rememberTemplate(id) {
  state.recentIds = [id, ...state.recentIds.filter((recentId) => recentId !== id)].slice(0, MAX_RECENT);
  saveJson(RECENT_KEY, state.recentIds);
  renderRecent();
}

function setActiveTag(tag) {
  state.activeTag = tag;
  renderResults();
  els.search.focus();
}

function saveTemplateFromForm() {
  const id = Number(els.templateId.value);
  const title = els.titleInput.value.trim();
  const tags = els.tagsInput.value
    .split(",")
    .map((tag) => tag.trim().toLowerCase())
    .filter(Boolean);
  const content = els.contentInput.value.trim();

  if (!title || !content) return;

  if (id) {
    state.templates = state.templates.map((template) =>
      template.id === id ? normalizeTemplate({ id, title, tags, content }) : template
    );
  } else {
    const nextId = Math.max(0, ...state.templates.map((template) => template.id)) + 1;
    state.templates = [normalizeTemplate({ id: nextId, title, tags, content }), ...state.templates];
  }

  persistTemplates();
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

function deleteTemplate(id) {
  const template = state.templates.find((item) => item.id === id);
  if (!template) return;

  const confirmed = window.confirm(`Delete "${template.title}"?`);
  if (!confirmed) return;

  state.templates = state.templates.filter((item) => item.id !== id);
  state.recentIds = state.recentIds.filter((recentId) => recentId !== id);
  persistTemplates();
  saveJson(RECENT_KEY, state.recentIds);
  clearForm();
  render();
  showToast("Deleted");
}

function clearForm() {
  els.templateForm.reset();
  els.templateId.value = "";
}

function persistTemplates() {
  saveJson(
    STORAGE_KEY,
    getSerializableTemplates()
  );
}

async function copyTemplatesJson() {
  try {
    await copyText(`${JSON.stringify(getSerializableTemplates(), null, 2)}\n`);
    showToast("JSON copied");
  } catch (error) {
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
    id: Number(template.id) || Date.now(),
    title: String(template.title || "").trim(),
    tags: Array.isArray(template.tags)
      ? template.tags.map((tag) => String(tag).trim().toLowerCase()).filter(Boolean)
      : [],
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
  } catch (error) {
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
  toastTimer = window.setTimeout(() => {
    els.toast.classList.remove("show");
  }, 1300);
}

import { readJson, writeJson } from "../../assets/js/core/storage.js";

const RECENT_KEY = "opticalFaqRecent";
const MAX_RECENT = 5;

export function createFaqModule(context) {
  const { db, auth, ui } = context;
  const state = {
    templates: [],
    recentIds: readJson(RECENT_KEY, []),
    query: "",
    activeTag: "",
    editMode: false,
    loading: true,
  };
  let $root;

  async function mount(root) {
    $root = $(root).html(getMarkup());
    bindEvents();
    renderAuthState(auth.getUser());
    await loadTemplates();
    $root.find("#faqSearch").trigger("focus");
  }

  function unmount() {
    $(document).off("app:auth-changed.faq keydown.faq");
    $root?.off(".faq").empty();
  }

  function bindEvents() {
    $root.on("input.faq", "#faqSearch", function () {
      state.query = $(this).val().trim().toLowerCase();
      renderResults();
    });
    $root.on("click.faq", "[data-action]", handleAction);
    $root.on("submit.faq", "#faqForm", saveTemplate);
    $(document).on("app:auth-changed.faq", (_event, user) => renderAuthState(user));
    $(document).on("keydown.faq", (event) => {
      const isTyping = $(event.target).is("input, textarea");
      if (event.key === "/" && !isTyping) {
        event.preventDefault();
        $root.find("#faqSearch").trigger("focus").trigger("select");
      }
      if (event.key === "Enter" && $(event.target).is("#faqSearch")) {
        const first = getFilteredTemplates()[0];
        if (first) copyTemplate(first.id);
      }
    });
  }

  async function loadTemplates() {
    state.loading = true;
    renderResults();
    if (!db) {
      state.loading = false;
      renderAll();
      ui.showToast("Supabase is not configured");
      return;
    }

    const { data, error } = await db
      .from("faq_templates")
      .select("id,title,tags,content")
      .order("id", { ascending: false });
    state.loading = false;
    if (error) {
      state.templates = [];
      ui.showToast(`Load failed: ${error.message}`);
    } else {
      state.templates = (data || []).map(normalizeTemplate).filter((item) => item.title && item.content);
    }
    renderAll();
  }

  function handleAction(event) {
    const $button = $(event.target).closest("[data-action]");
    const action = $button.data("action");
    const id = Number($button.closest("[data-id]").data("id"));
    const actions = {
      copy: () => copyTemplate(id),
      tag: () => setActiveTag(String($button.data("tag"))),
      "clear-filter": () => setActiveTag(""),
      "toggle-edit": toggleEditMode,
      add: () => {
        clearForm();
        $root.find("#faqTitle").trigger("focus");
      },
      edit: () => editTemplate(id),
      delete: () => deleteTemplate(id),
      "clear-form": clearForm,
      "clear-recent": clearRecent,
      "copy-json": copyTemplatesJson,
    };
    actions[action]?.();
  }

  function renderAll() {
    renderResults();
    renderRecent();
    renderFilter();
  }

  function renderResults() {
    const results = getFilteredTemplates();
    $root.find("#faqResultCount").text(state.loading ? "Loading..." : `${results.length} template${results.length === 1 ? "" : "s"}`);
    renderList($root.find("#faqList"), results, state.editMode);
    $root.find("#faqEmpty").prop("hidden", state.loading || results.length > 0);
    $root.find("#faqLoading").prop("hidden", !state.loading);
    renderFilter();
  }

  function renderRecent() {
    const recent = state.recentIds
      .map((id) => state.templates.find((template) => template.id === id))
      .filter(Boolean);
    $root.find("#faqRecentSection").prop("hidden", recent.length === 0);
    renderList($root.find("#faqRecentList"), recent, false);
  }

  function renderFilter() {
    const $filter = $root.find("#faqActiveFilter").empty();
    if (!state.activeTag) return;
    $("<button>", {
      type: "button",
      class: "btn filter-chip",
      "data-action": "clear-filter",
      "aria-label": `Remove ${state.activeTag} filter`,
    }).append($("<span>").text(state.activeTag), $("<i>", { class: "bi bi-x", "aria-hidden": "true" })).appendTo($filter);
  }

  function renderList($container, templates, editable) {
    $container.empty();
    templates.forEach((template) => $container.append(createCard(template, editable)));
  }

  function createCard(template, editable) {
    const $card = $("<article>", { class: "faq-card", "data-id": template.id });
    const $body = $("<div>", { class: "faq-card-body" });
    $("<h3>", { class: "faq-card-title" }).text(template.title).appendTo($body);
    const $tags = $("<div>", { class: "faq-tags" }).appendTo($body);
    template.tags.forEach((tag) => {
      $("<button>", { type: "button", class: "faq-tag", "data-action": "tag", "data-tag": tag }).text(tag).appendTo($tags);
    });
    $("<p>", { class: "faq-preview" }).text(template.content).appendTo($body);

    const $actions = $("<div>", { class: "faq-card-actions" });
    $actions.append(actionButton("copy", "Copy", "bi-copy", "btn-dark"));
    if (editable) {
      $actions.append(actionButton("edit", "Edit", "bi-pencil", "btn-light"));
      $actions.append(actionButton("delete", "Delete", "bi-trash", "btn-outline-danger", true));
    }
    return $card.append($body, $actions);
  }

  function actionButton(action, label, icon, className, iconOnly = false) {
    const $button = $("<button>", {
      type: "button",
      class: `btn ${className} ${iconOnly ? "btn-icon" : ""}`,
      "data-action": action,
      title: iconOnly ? label : undefined,
      "aria-label": iconOnly ? label : undefined,
    }).append($("<i>", { class: `bi ${icon}`, "aria-hidden": "true" }));
    if (!iconOnly) $button.append($("<span>").text(label));
    return $button;
  }

  function getFilteredTemplates() {
    if (!state.query && !state.activeTag) return state.templates;
    return state.templates.filter((template) => {
      if (state.activeTag && !template.tags.includes(state.activeTag)) return false;
      return !state.query || template.searchText.includes(state.query);
    });
  }

  function toggleEditMode() {
    if (!db) return ui.showToast("Supabase is not configured");
    if (!auth.getUser()) return auth.open();
    state.editMode = !state.editMode;
    $root.find("#faqEditor").prop("hidden", !state.editMode);
    $root.find("#faqAddButton").prop("hidden", !state.editMode);
    $root.find("#faqEditButton span").text(state.editMode ? "Done" : "Edit mode");
    $root.find("#faqEditButton i").attr("class", state.editMode ? "bi bi-check-lg" : "bi bi-pencil-square");
    if (!state.editMode) clearForm();
    renderResults();
  }

  function renderAuthState(user) {
    if (!user && state.editMode) {
      state.editMode = false;
      $root?.find("#faqEditor, #faqAddButton").prop("hidden", true);
      $root?.find("#faqEditButton span").text("Edit mode");
      renderResults();
    }
  }

  async function saveTemplate(event) {
    event.preventDefault();
    if (!auth.getUser()) return ui.showToast("Sign in required");
    const id = Number($root.find("#faqId").val());
    const payload = {
      title: $root.find("#faqTitle").val().trim(),
      tags: [...new Set($root.find("#faqTags").val().split(",").map((tag) => tag.trim().toLowerCase()).filter(Boolean))],
      content: $root.find("#faqContent").val().trim(),
    };
    const $submit = $root.find('#faqForm [type="submit"]').prop("disabled", true);
    const query = id
      ? db.from("faq_templates").update(payload).eq("id", id).select().single()
      : db.from("faq_templates").insert(payload).select().single();
    const { data, error } = await query;
    $submit.prop("disabled", false);
    if (error) return ui.showToast(error.message);
    const saved = normalizeTemplate(data);
    state.templates = id ? state.templates.map((item) => item.id === id ? saved : item) : [saved, ...state.templates];
    clearForm();
    renderAll();
    ui.showToast("Template saved");
  }

  function editTemplate(id) {
    const template = state.templates.find((item) => item.id === id);
    if (!template) return;
    $root.find("#faqId").val(template.id);
    $root.find("#faqTitle").val(template.title);
    $root.find("#faqTags").val(template.tags.join(", "));
    $root.find("#faqContent").val(template.content);
    $root.find("#faqEditorTitle").text("Edit template");
    $root.find("#faqTitle").trigger("focus");
    document.querySelector("#faqEditor").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function deleteTemplate(id) {
    const template = state.templates.find((item) => item.id === id);
    if (!template || !window.confirm(`Delete "${template.title}"?`)) return;
    const { error } = await db.from("faq_templates").delete().eq("id", id);
    if (error) return ui.showToast(error.message);
    state.templates = state.templates.filter((item) => item.id !== id);
    state.recentIds = state.recentIds.filter((recentId) => recentId !== id);
    writeJson(RECENT_KEY, state.recentIds);
    clearForm();
    renderAll();
    ui.showToast("Template deleted");
  }

  async function copyTemplate(id) {
    const template = state.templates.find((item) => item.id === id);
    if (!template) return;
    try {
      await copyText(template.content);
      state.recentIds = [id, ...state.recentIds.filter((recentId) => recentId !== id)].slice(0, MAX_RECENT);
      writeJson(RECENT_KEY, state.recentIds);
      renderRecent();
      ui.showToast("Copied to clipboard");
    } catch (_error) {
      ui.showToast("Copy failed");
    }
  }

  function setActiveTag(tag) {
    state.activeTag = tag;
    renderResults();
    $root.find("#faqSearch").trigger("focus");
  }

  function clearForm() {
    $root.find("#faqForm").trigger("reset");
    $root.find("#faqId").val("");
    $root.find("#faqEditorTitle").text("New template");
  }

  function clearRecent() {
    state.recentIds = [];
    writeJson(RECENT_KEY, []);
    renderRecent();
  }

  async function copyTemplatesJson() {
    try {
      const data = state.templates.map(({ id, title, tags, content }) => ({ id, title, tags, content }));
      await copyText(`${JSON.stringify(data, null, 2)}\n`);
      ui.showToast("JSON copied");
    } catch (_error) {
      ui.showToast("Copy failed");
    }
  }

  return { mount, unmount };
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

async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  const $textarea = $("<textarea>", { readonly: true }).val(text).css({ position: "fixed", opacity: 0 }).appendTo("body");
  $textarea[0].select();
  document.execCommand("copy");
  $textarea.remove();
}

function getMarkup() {
  return `
    <section class="faq-module" aria-labelledby="faqHeading">
      <div class="module-heading">
        <div>
          <h2 id="faqHeading">Customer reply library</h2>
          <p>Find a prepared answer and copy it into the conversation.</p>
        </div>
        <button id="faqEditButton" class="btn btn-outline-secondary" type="button" data-action="toggle-edit">
          <i class="bi bi-pencil-square" aria-hidden="true"></i><span>Edit mode</span>
        </button>
      </div>

      <div class="faq-search-wrap">
        <div class="faq-search">
          <i class="bi bi-search" aria-hidden="true"></i>
          <input id="faqSearch" type="search" placeholder="Search title, tag, or message..." autocomplete="off" spellcheck="false" aria-label="Search templates">
          <kbd>/</kbd>
        </div>
        <div id="faqActiveFilter" class="faq-active-filter"></div>
      </div>

      <section id="faqEditor" class="faq-editor" aria-labelledby="faqEditorTitle" hidden>
        <div class="section-title-row">
          <h2 id="faqEditorTitle">New template</h2>
          <button class="btn btn-sm btn-light" type="button" data-action="copy-json"><i class="bi bi-braces" aria-hidden="true"></i> Copy JSON</button>
        </div>
        <form id="faqForm">
          <input id="faqId" type="hidden">
          <div class="row g-3">
            <div class="col-md-6">
              <label class="form-label" for="faqTitle">Title</label>
              <input id="faqTitle" class="form-control" type="text" required maxlength="80" placeholder="Lens replacement">
            </div>
            <div class="col-md-6">
              <label class="form-label" for="faqTags">Tags</label>
              <input id="faqTags" class="form-control" type="text" placeholder="price, lens, quote">
            </div>
            <div class="col-12">
              <label class="form-label" for="faqContent">Message</label>
              <textarea id="faqContent" class="form-control" required rows="6" placeholder="Write the customer reply..."></textarea>
            </div>
          </div>
          <div class="editor-actions">
            <button class="btn btn-light" type="button" data-action="clear-form">Clear</button>
            <button class="btn btn-dark" type="submit"><i class="bi bi-floppy" aria-hidden="true"></i> Save template</button>
          </div>
        </form>
      </section>

      <section id="faqRecentSection" class="faq-section" aria-labelledby="faqRecentHeading" hidden>
        <div class="section-title-row">
          <h2 id="faqRecentHeading">Recently used</h2>
          <button class="btn btn-sm btn-link text-secondary text-decoration-none" type="button" data-action="clear-recent">Clear</button>
        </div>
        <div id="faqRecentList" class="faq-list"></div>
      </section>

      <section class="faq-section" aria-labelledby="faqResultCount">
        <div class="section-title-row">
          <h2 id="faqResultCount">Templates</h2>
          <button id="faqAddButton" class="btn btn-sm btn-dark" type="button" data-action="add" hidden><i class="bi bi-plus-lg" aria-hidden="true"></i> Add template</button>
        </div>
        <div id="faqLoading" class="faq-loading" role="status"><span class="spinner-border spinner-border-sm" aria-hidden="true"></span> Loading templates...</div>
        <div id="faqList" class="faq-list" aria-live="polite"></div>
        <div id="faqEmpty" class="faq-empty" hidden><i class="bi bi-search" aria-hidden="true"></i><p>No matching templates</p><span>Try another keyword or remove the active filter.</span></div>
      </section>
    </section>`;
}

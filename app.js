import {
  extractTitleFromBody,
  extractWikiLinks,
  isSafeUrl,
  parseFrontmatter,
  renderMarkdown,
  serializeToMarkdown,
  slugify,
  stripMarkdownForPreview,
} from "./markdown.js";
import { createConstellation } from "./graph.js";

/* =========================================================
   Constants & Quirky "42" Flavor
   ========================================================= */
const STORAGE_KEYS = {
  localNotes: "42_local_notes_v1",
  overrides: "42_repo_overrides_v1",
  theme: "42_theme_v1",
  streak: "42_streak_v1",
};

const SWATCHES = [
  { id: "cream", label: "Cream paper", css: "var(--sw-cream)" },
  { id: "butter", label: "Post-it butter", css: "var(--sw-butter)" },
  { id: "sage", label: "Mint tea", css: "var(--sw-sage)" },
  { id: "blush", label: "Risograph blush", css: "var(--sw-blush)" },
  { id: "sky", label: "Blueprint sky", css: "var(--sw-sky)" },
  { id: "lavender", label: "Lilac ink", css: "var(--sw-lavender)" },
  { id: "peach", label: "Apricot zine", css: "var(--sw-peach)" },
];

const STAMPS = [
  { id: "", label: "no stamp" },
  { id: "mind-blown", label: "mind-blown" },
  { id: "rabbit-hole", label: "rabbit-hole" },
  { id: "half-baked", label: "half-baked" },
  { id: "aha!", label: "aha!" },
  { id: "revisit", label: "revisit" },
  { id: "bookmarked", label: "bookmarked" },
];

const QUIPS = [
  "don't panic — just take notes",
  "the answer to life, the universe, and your browser tabs",
  "half-baked thoughts, freshly buttered",
  "curiosity killed the boredom",
  "field notes from the edge of a rabbit hole",
  "mostly harmless, slightly quirky",
];

// Fallback copy used only if opened directly via file:// where fetch() is blocked.
const OFFLINE_JEPA_FALLBACK = {
  id: "jepa",
  title: "JEPA – learning how the world works",
  tags: ["ai", "world-models", "embeddings", "deep-learning"],
  stamp: "mind-blown",
  color: "butter",
  pinned: true,
  date: "2027-01-01",
  source: "https://youtu.be/adL6_uu-MMY",
  sourceLabel: "YouTube – The AI That Can Learn Anything.",
  body: `# **JEPA – learning how the world works**

so basically, most LLMs learn by predicting the next word in a sentence. they learn language patterns by guessing what comes next and comparing it with the actual word.

but the real world isn't just text. there are physical rules, movements and interactions that aren't necessarily explained through words. for example, if you push a cup off a table, it falls because of gravity.

this is where Yann LeCun's idea of **JEPA (Joint-Embedding Predictive Architecture)** comes in. the idea is to let AI learn about the world through images, videos and other forms of data.

### **embeddings and embedding space**

an encoder takes an input, like an image, and converts it into a list of numbers called an embedding.

think of embeddings as coordinates on a map. similar things should be closer together, while completely different things should be further apart.

for example, different pictures of dogs should have similar embeddings. basically, the model learns relationships between concepts instead of just comparing pixels.

### **predicting hidden embeddings – I-JEPA**

- divide an image into patches and hide a large portion.
- the visible patches go through an encoder and become embeddings.
- a predictor uses those embeddings to predict the hidden embeddings.
- a separate target encoder processes the complete image and provides the actual embeddings.
- compare both predictions and calculate the error.

**the main thing i understood:**

traditional image reconstruction asks: *what should the missing pixels look like?*

JEPA asks: *what should the missing information represent?*`,
};

/* =========================================================
   State
   ========================================================= */
const state = {
  repoNotes: [],
  localNotes: [],
  repoOverrides: {}, // { [id]: partial overrides for repo notes }
  search: "",
  activeTag: null,
  activeStamp: null,
  view: "board", // board | index | graph
  composerColor: "cream",
  activeNoteId: null,
  dialogMode: "read", // read | edit
  quipIdx: 0,
  lastEasterEgg: "",
};

/* =========================================================
   DOM References
   ========================================================= */
const el = {
  brandBadge: document.getElementById("brandBadge"),
  brandQuip: document.getElementById("brandQuip"),
  searchInput: document.getElementById("searchInput"),
  streakCount: document.getElementById("streakCount"),
  randomNoteBtn: document.getElementById("randomNoteBtn"),
  themeToggleBtn: document.getElementById("themeToggleBtn"),
  themeIcon: document.getElementById("themeIcon"),
  pocketMenu: document.getElementById("pocketMenu"),
  exportAllJsonBtn: document.getElementById("exportAllJsonBtn"),
  importJsonInput: document.getElementById("importJsonInput"),
  towelEggBtn: document.getElementById("towelEggBtn"),
  shortcutsBtn: document.getElementById("shortcutsBtn"),
  resetLocalBtn: document.getElementById("resetLocalBtn"),
  footerTowelBtn: document.getElementById("footerTowelBtn"),

  composer: document.getElementById("composer"),
  composerCompact: document.getElementById("composerCompact"),
  composerQuickInput: document.getElementById("composerQuickInput"),
  composerOpenFullBtn: document.getElementById("composerOpenFullBtn"),
  composerForm: document.getElementById("composerForm"),
  composerTitle: document.getElementById("composerTitle"),
  composerBody: document.getElementById("composerBody"),
  composerTags: document.getElementById("composerTags"),
  composerSource: document.getElementById("composerSource"),
  composerSwatches: document.getElementById("composerSwatches"),
  composerStamp: document.getElementById("composerStamp"),
  composerPin: document.getElementById("composerPin"),
  composerCancelBtn: document.getElementById("composerCancelBtn"),

  tabBoard: document.getElementById("tabBoard"),
  tabIndex: document.getElementById("tabIndex"),
  tabGraph: document.getElementById("tabGraph"),
  noteCounter: document.getElementById("noteCounter"),
  clearFiltersBtn: document.getElementById("clearFiltersBtn"),
  tagRibbon: document.getElementById("tagRibbon"),
  stampRibbon: document.getElementById("stampRibbon"),
  statusBanner: document.getElementById("statusBanner"),

  boardView: document.getElementById("boardView"),
  pinnedSection: document.getElementById("pinnedSection"),
  pinnedGrid: document.getElementById("pinnedGrid"),
  notesSection: document.getElementById("notesSection"),
  othersHeading: document.getElementById("othersHeading"),
  notesGrid: document.getElementById("notesGrid"),
  emptyState: document.getElementById("emptyState"),
  emptyCopy: document.getElementById("emptyCopy"),
  emptyNewBtn: document.getElementById("emptyNewBtn"),

  indexView: document.getElementById("indexView"),
  indexList: document.getElementById("indexList"),

  graphView: document.getElementById("graphView"),
  graphCanvas: document.getElementById("graphCanvas"),
  graphTooltip: document.getElementById("graphTooltip"),
  graphRelayoutBtn: document.getElementById("graphRelayoutBtn"),

  noteDialog: document.getElementById("noteDialog"),
  dialogPaper: document.getElementById("dialogPaper"),
  dialogOriginBadge: document.getElementById("dialogOriginBadge"),
  dialogStampBadge: document.getElementById("dialogStampBadge"),
  modeReadBtn: document.getElementById("modeReadBtn"),
  modeEditBtn: document.getElementById("modeEditBtn"),
  dialogCloseBtn: document.getElementById("dialogCloseBtn"),
  dialogReadPane: document.getElementById("dialogReadPane"),
  dialogHeading: document.getElementById("dialogHeading"),
  dialogMetaLine: document.getElementById("dialogMetaLine"),
  dialogMarkdown: document.getElementById("dialogMarkdown"),
  dialogSource: document.getElementById("dialogSource"),
  dialogConnections: document.getElementById("dialogConnections"),
  dialogEditForm: document.getElementById("dialogEditForm"),
  editTitle: document.getElementById("editTitle"),
  editBody: document.getElementById("editBody"),
  editTags: document.getElementById("editTags"),
  editSource: document.getElementById("editSource"),
  editCancelBtn: document.getElementById("editCancelBtn"),
  dialogPinBtn: document.getElementById("dialogPinBtn"),
  dialogPinLabel: document.getElementById("dialogPinLabel"),
  dialogSwatches: document.getElementById("dialogSwatches"),
  dialogExportBtn: document.getElementById("dialogExportBtn"),
  dialogDuplicateBtn: document.getElementById("dialogDuplicateBtn"),
  dialogDeleteBtn: document.getElementById("dialogDeleteBtn"),
  dialogDeleteLabel: document.getElementById("dialogDeleteLabel"),

  shortcutsDialog: document.getElementById("shortcutsDialog"),
  toastRegion: document.getElementById("toastRegion"),
};

/* =========================================================
   Constellation Graph Controller
   ========================================================= */
const constellation = createConstellation(el.graphCanvas, el.graphTooltip, {
  onOpenNote: (id) => openNoteDialog(id, "read"),
  onFilterTag: (tag) => {
    state.activeTag = state.activeTag === tag ? null : tag;
    setView("board");
    renderAll();
    if (state.activeTag) toast(`filtered by #${state.activeTag}`);
  },
});

/* =========================================================
   Storage Helpers
   ========================================================= */
function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    toast("couldn't save locally — storage may be full");
  }
}

function saveLocalState() {
  writeJSON(STORAGE_KEYS.localNotes, state.localNotes);
  writeJSON(STORAGE_KEYS.overrides, state.repoOverrides);
}

/* =========================================================
   Data Merging & Filtering
   ========================================================= */
function getAllNotes() {
  const mergedRepo = state.repoNotes.map((base) => {
    const patch = state.repoOverrides[base.id];
    if (!patch) return base;
    return { ...base, ...patch, origin: "repo", isModified: true };
  });

  const all = [...mergedRepo, ...state.localNotes];
  return all.sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return String(b.date || "").localeCompare(String(a.date || ""));
  });
}

function getFilteredNotes() {
  const q = state.search.trim().toLowerCase();
  return getAllNotes().filter((note) => {
    if (state.activeTag && !(note.tags || []).some((t) => t.toLowerCase() === state.activeTag)) {
      return false;
    }
    if (state.activeStamp && (note.stamp || "") !== state.activeStamp) {
      return false;
    }
    if (q) {
      const hay = [
        note.title,
        note.body,
        ...(note.tags || []),
        note.stamp || "",
        note.source || "",
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    }
    return true;
  });
}

function findNoteByIdOrTitle(target) {
  const clean = String(target || "").trim().toLowerCase();
  const all = getAllNotes();
  return (
    all.find((n) => n.id.toLowerCase() === clean) ||
    all.find((n) => n.title.toLowerCase() === clean) ||
    all.find((n) => n.title.toLowerCase().includes(clean))
  );
}

/* =========================================================
   Load Repo Notes from notes/manifest.json
   ========================================================= */
async function loadRepoNotes() {
  try {
    const res = await fetch("notes/manifest.json", { cache: "no-store" });
    if (!res.ok) throw new Error(`manifest HTTP ${res.status}`);
    const manifest = await res.json();

    const loaded = await Promise.all(
      (manifest.notes || []).map(async (entry) => {
        const mdRes = await fetch(entry.file, { cache: "no-store" });
        if (!mdRes.ok) throw new Error(`note HTTP ${mdRes.status}`);
        const raw = await mdRes.text();
        const { meta, body } = parseFrontmatter(raw);
        return {
          id: entry.id || meta.id || slugify(entry.file),
          file: entry.file,
          title: entry.title || meta.title || extractTitleFromBody(body, entry.id),
          tags: normalizeTags(entry.tags || meta.tags || []),
          stamp: entry.stamp ?? meta.stamp ?? "",
          color: entry.color || meta.color || "cream",
          pinned: Boolean(entry.pinned ?? meta.pinned ?? false),
          date: entry.date || meta.date || todayISO(),
          source: entry.source || meta.source || "",
          sourceLabel: entry.sourceLabel || "",
          body,
          origin: "repo",
        };
      })
    );

    state.repoNotes = loaded;
    el.statusBanner.hidden = true;
  } catch {
    state.repoNotes = [{ ...OFFLINE_JEPA_FALLBACK, origin: "repo" }];
    el.statusBanner.hidden = false;
    el.statusBanner.textContent =
      "Heads up: opened without a local server, so showing the bundled copy of notes/jepa.md. Serve with GitHub Pages or `npx serve` to live-load all notes/*.md.";
  }
}

/* =========================================================
   Rendering
   ========================================================= */
function renderAll() {
  const all = getAllNotes();
  const filtered = getFilteredNotes();

  renderRibbons(all);
  renderCounter(filtered.length, all.length);

  if (state.view === "board") {
    renderBoard(filtered);
  } else if (state.view === "index") {
    renderIndex(filtered);
  } else if (state.view === "graph") {
    constellation.update(filtered.length ? filtered : all);
  }
}

function renderCounter(shown, total) {
  if (shown === total) {
    el.noteCounter.textContent = `${total} ${total === 1 ? "note" : "notes"}`;
  } else {
    el.noteCounter.textContent = `${shown} of ${total} notes`;
  }
  const hasFilters = Boolean(state.search.trim() || state.activeTag || state.activeStamp);
  el.clearFiltersBtn.hidden = !hasFilters;
}

function renderRibbons(allNotes) {
  // Tag counts
  const tagCounts = new Map();
  const stampCounts = new Map();
  for (const n of allNotes) {
    for (const t of n.tags || []) {
      const key = t.toLowerCase();
      tagCounts.set(key, (tagCounts.get(key) || 0) + 1);
    }
    if (n.stamp) {
      stampCounts.set(n.stamp, (stampCounts.get(n.stamp) || 0) + 1);
    }
  }

  el.tagRibbon.replaceChildren();
  const sortedTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  for (const [tag, count] of sortedTags) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip";
    btn.setAttribute("aria-pressed", String(state.activeTag === tag));
    btn.textContent = `#${tag} `;
    const c = document.createElement("span");
    c.className = "chip-count";
    c.textContent = String(count);
    btn.appendChild(c);
    btn.addEventListener("click", () => {
      state.activeTag = state.activeTag === tag ? null : tag;
      renderAll();
    });
    el.tagRibbon.appendChild(btn);
  }

  el.stampRibbon.replaceChildren();
  for (const [stamp, count] of [...stampCounts.entries()].sort()) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip chip-stamp";
    btn.setAttribute("aria-pressed", String(state.activeStamp === stamp));
    btn.textContent = `${stamp} `;
    const c = document.createElement("span");
    c.className = "chip-count";
    c.textContent = String(count);
    btn.appendChild(c);
    btn.addEventListener("click", () => {
      state.activeStamp = state.activeStamp === stamp ? null : stamp;
      renderAll();
    });
    el.stampRibbon.appendChild(btn);
  }
}

function renderBoard(notes) {
  el.pinnedGrid.replaceChildren();
  el.notesGrid.replaceChildren();

  if (!notes.length) {
    el.pinnedSection.hidden = true;
    el.notesSection.hidden = true;
    el.emptyState.hidden = false;
    el.emptyCopy.textContent = state.search.trim()
      ? `Nothing matched "${state.search.trim()}". Maybe it's a sign to start a new rabbit hole?`
      : "No notes in this view yet. Scribble your first thought above!";
    return;
  }

  el.emptyState.hidden = true;
  el.notesSection.hidden = false;

  const pinned = notes.filter((n) => n.pinned);
  const others = notes.filter((n) => !n.pinned);

  el.pinnedSection.hidden = pinned.length === 0;
  el.othersHeading.hidden = pinned.length === 0 || others.length === 0;

  pinned.forEach((note, idx) => el.pinnedGrid.appendChild(createNoteCard(note, idx)));
  others.forEach((note, idx) => el.notesGrid.appendChild(createNoteCard(note, idx + pinned.length)));
}

function createNoteCard(note, idx) {
  const card = document.createElement("article");
  card.className = "note-card";
  card.dataset.color = note.color || "cream";
  card.tabIndex = 0;

  // Deterministic subtle zine tilt
  const tilts = [-0.7, 0.55, -0.35, 0.8, -0.5, 0.3];
  const tilt = tilts[idx % tilts.length];
  card.style.setProperty("--tilt", `${tilt}deg`);

  if (note.pinned) {
    const tape = document.createElement("span");
    tape.className = "washi-tape";
    tape.style.setProperty("--tape-rot", `${(idx % 2 === 0 ? -1 : 1) * 2.5}deg`);
    tape.setAttribute("aria-hidden", "true");
    card.appendChild(tape);
  }

  const top = document.createElement("div");
  top.className = "card-top-row";

  if (note.stamp) {
    const st = document.createElement("span");
    st.className = "rubber-stamp";
    st.textContent = note.stamp;
    top.appendChild(st);
  } else {
    top.appendChild(document.createElement("span"));
  }

  const pinBtn = document.createElement("button");
  pinBtn.type = "button";
  pinBtn.className = "card-pin-btn";
  pinBtn.setAttribute("aria-pressed", String(Boolean(note.pinned)));
  pinBtn.setAttribute("aria-label", note.pinned ? "Unpin note" : "Pin note");
  pinBtn.title = note.pinned ? "Unpin from wall" : "Tape to the wall";
  pinBtn.textContent = "📌";
  pinBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    updateNoteField(note.id, { pinned: !note.pinned });
    toast(!note.pinned ? "taped to the wall 📌" : "unpinned");
  });
  top.appendChild(pinBtn);
  card.appendChild(top);

  const title = document.createElement("h3");
  title.className = "card-title";
  title.textContent = note.title;
  card.appendChild(title);

  const previewText = stripMarkdownForPreview(note.body, 230);
  if (previewText) {
    const preview = document.createElement("p");
    preview.className = "card-preview";
    preview.textContent = previewText;
    card.appendChild(preview);
  }

  if (note.tags && note.tags.length) {
    const tagsWrap = document.createElement("div");
    tagsWrap.className = "card-tags";
    for (const tag of note.tags.slice(0, 5)) {
      const span = document.createElement("span");
      span.className = "card-tag";
      span.textContent = `#${tag}`;
      tagsWrap.appendChild(span);
    }
    card.appendChild(tagsWrap);
  }

  const footer = document.createElement("div");
  footer.className = "card-footer";
  const date = document.createElement("span");
  date.textContent = note.date || "";
  const origin = document.createElement("span");
  origin.className = "card-origin";
  origin.textContent = note.origin === "local" ? "local draft" : note.isModified ? "repo (edited)" : "notes/*.md";
  footer.append(date, origin);
  card.appendChild(footer);

  card.addEventListener("click", () => openNoteDialog(note.id, "read"));
  card.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openNoteDialog(note.id, "read");
    }
  });

  return card;
}

function renderIndex(notes) {
  el.indexList.replaceChildren();
  if (!notes.length) {
    const p = document.createElement("p");
    p.className = "empty-copy";
    p.style.textAlign = "center";
    p.style.padding = "2rem";
    p.textContent = "No notes match the current filter.";
    el.indexList.appendChild(p);
    return;
  }

  for (const note of notes) {
    const row = document.createElement("div");
    row.className = "index-row";
    row.tabIndex = 0;

    const dot = document.createElement("span");
    dot.className = "index-swatch";
    dot.style.background = `var(--sw-${note.color || "cream"})`;

    const title = document.createElement("span");
    title.className = "index-title";
    title.textContent = `${note.pinned ? "📌 " : ""}${note.title}`;

    const tags = document.createElement("div");
    tags.className = "card-tags";
    for (const t of (note.tags || []).slice(0, 3)) {
      const span = document.createElement("span");
      span.className = "card-tag";
      span.textContent = `#${t}`;
      tags.appendChild(span);
    }

    const stamp = document.createElement("span");
    if (note.stamp) {
      stamp.className = "rubber-stamp";
      stamp.textContent = note.stamp;
    }

    const date = document.createElement("span");
    date.className = "index-date";
    date.textContent = note.date || "";

    row.append(dot, title, tags, stamp, date);
    row.addEventListener("click", () => openNoteDialog(note.id, "read"));
    row.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openNoteDialog(note.id, "read");
      }
    });
    el.indexList.appendChild(row);
  }
}

/* =========================================================
   Views
   ========================================================= */
function setView(view) {
  state.view = view;
  const map = {
    board: [el.tabBoard, el.boardView],
    index: [el.tabIndex, el.indexView],
    graph: [el.tabGraph, el.graphView],
  };

  for (const [key, [tab, panel]] of Object.entries(map)) {
    const active = key === view;
    tab.setAttribute("aria-selected", String(active));
    panel.hidden = !active;
  }

  if (view === "graph") {
    const filtered = getFilteredNotes();
    constellation.start(filtered.length ? filtered : getAllNotes());
  } else {
    constellation.stop();
    renderAll();
  }
}

/* =========================================================
   Note Dialog (Read / Edit)
   ========================================================= */
function openNoteDialog(noteId, mode = "read") {
  const note = getAllNotes().find((n) => n.id === noteId);
  if (!note) return;

  state.activeNoteId = note.id;
  state.dialogMode = mode;
  renderDialogContent(note);

  if (!el.noteDialog.open) {
    el.noteDialog.showModal();
  }
  bumpStreak(true);
}

function renderDialogContent(note) {
  el.dialogPaper.dataset.color = note.color || "cream";
  el.dialogOriginBadge.textContent =
    note.origin === "local" ? "local draft" : note.isModified ? "repo (edited locally)" : note.file || "notes/*.md";

  el.dialogStampBadge.textContent = note.stamp ? note.stamp : "+ stamp";
  el.dialogPinLabel.textContent = note.pinned ? "Pinned" : "Pin";
  el.dialogDeleteLabel.textContent = note.origin === "local" ? "delete" : note.isModified ? "revert" : "copy";

  renderSwatchPicker(el.dialogSwatches, note.color || "cream", (newColor) => {
    updateNoteField(note.id, { color: newColor });
    const updated = getAllNotes().find((n) => n.id === note.id);
    if (updated) renderDialogContent(updated);
  });

  const isEdit = state.dialogMode === "edit";
  el.modeReadBtn.setAttribute("aria-selected", String(!isEdit));
  el.modeEditBtn.setAttribute("aria-selected", String(isEdit));
  el.dialogReadPane.hidden = isEdit;
  el.dialogEditForm.hidden = !isEdit;

  if (!isEdit) {
    el.dialogHeading.textContent = note.title;
    el.dialogMetaLine.replaceChildren();
    if (note.date) {
      const d = document.createElement("span");
      d.textContent = note.date;
      el.dialogMetaLine.appendChild(d);
    }
    for (const tag of note.tags || []) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "card-tag";
      chip.style.border = "none";
      chip.textContent = `#${tag}`;
      chip.addEventListener("click", () => {
        state.activeTag = tag.toLowerCase();
        el.noteDialog.close();
        setView("board");
        renderAll();
      });
      el.dialogMetaLine.appendChild(chip);
    }

    el.dialogMarkdown.replaceChildren(
      renderMarkdown(note.body, {
        skipFirstH1: true,
        onWikiLink: (target) => {
          const linked = findNoteByIdOrTitle(target);
          if (linked) {
            openNoteDialog(linked.id, "read");
          } else {
            toast(`no note named "${target}" yet — create it!`);
          }
        },
      })
    );

    // Source link
    if (note.source && isSafeUrl(note.source)) {
      el.dialogSource.hidden = false;
      el.dialogSource.replaceChildren();
      const lbl = document.createElement("strong");
      lbl.textContent = "source: ";
      const a = document.createElement("a");
      a.href = note.source.replace(/\\&/g, "&");
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = note.sourceLabel || note.source;
      el.dialogSource.append(lbl, a);
    } else {
      el.dialogSource.hidden = true;
    }

    // Connected notes (wiki-links + shared tags)
    const connected = findConnectedNotes(note);
    if (connected.length) {
      el.dialogConnections.hidden = false;
      el.dialogConnections.replaceChildren();
      const heading = document.createElement("strong");
      heading.textContent = "connected thoughts:";
      const list = document.createElement("div");
      list.className = "conn-list";
      for (const item of connected) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "chip";
        b.textContent = `${item.note.title} (${item.reason})`;
        b.addEventListener("click", () => openNoteDialog(item.note.id, "read"));
        list.appendChild(b);
      }
      el.dialogConnections.append(heading, list);
    } else {
      el.dialogConnections.hidden = true;
    }
  } else {
    el.editTitle.value = note.title;
    el.editBody.value = note.body;
    el.editTags.value = (note.tags || []).join(", ");
    el.editSource.value = note.source || "";
    el.editTitle.focus();
  }
}

function findConnectedNotes(note) {
  const wikiTargets = new Set(extractWikiLinks(note.body));
  const myTags = new Set((note.tags || []).map((t) => t.toLowerCase()));
  const results = [];

  for (const other of getAllNotes()) {
    if (other.id === note.id) continue;
    const otherWiki = new Set(extractWikiLinks(other.body));
    if (wikiTargets.has(other.id.toLowerCase()) || otherWiki.has(note.id.toLowerCase())) {
      results.push({ note: other, reason: "linked" });
      continue;
    }
    const shared = (other.tags || []).filter((t) => myTags.has(t.toLowerCase()));
    if (shared.length) {
      results.push({ note: other, reason: `#${shared[0]}` });
    }
  }
  return results;
}

function updateNoteField(noteId, patch) {
  const localIdx = state.localNotes.findIndex((n) => n.id === noteId);
  if (localIdx !== -1) {
    state.localNotes[localIdx] = { ...state.localNotes[localIdx], ...patch };
  } else {
    state.repoOverrides[noteId] = { ...(state.repoOverrides[noteId] || {}), ...patch };
  }
  saveLocalState();
  renderAll();
}

function exportNoteAsMarkdown(note) {
  const md = serializeToMarkdown(note);
  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${slugify(note.id || note.title)}.md`;
  a.click();
  URL.revokeObjectURL(url);
  toast(`downloaded ${a.download}`);
}

/* =========================================================
   Composer
   ========================================================= */
function expandComposer(prefillTitle = "") {
  el.composer.dataset.expanded = "true";
  el.composerCompact.hidden = true;
  el.composerForm.hidden = false;
  if (prefillTitle) {
    el.composerTitle.value = prefillTitle;
    el.composerBody.focus();
  } else {
    el.composerTitle.focus();
  }
}

function collapseComposer() {
  el.composer.dataset.expanded = "false";
  el.composerCompact.hidden = false;
  el.composerForm.hidden = true;
  el.composerForm.reset();
  el.composerQuickInput.value = "";
  state.composerColor = "cream";
  el.composer.dataset.color = "cream";
  renderSwatchPicker(el.composerSwatches, "cream", setComposerColor);
}

function setComposerColor(colorId) {
  state.composerColor = colorId;
  el.composer.dataset.color = colorId;
  renderSwatchPicker(el.composerSwatches, colorId, setComposerColor);
}

function renderSwatchPicker(container, activeId, onPick) {
  container.replaceChildren();
  for (const sw of SWATCHES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "swatch-dot";
    btn.setAttribute("role", "radio");
    btn.setAttribute("aria-checked", String(sw.id === activeId));
    btn.setAttribute("aria-label", sw.label);
    btn.title = sw.label;
    btn.style.background = sw.css;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      onPick(sw.id);
    });
    container.appendChild(btn);
  }
}

function populateStampSelect(select) {
  select.replaceChildren();
  for (const st of STAMPS) {
    const opt = document.createElement("option");
    opt.value = st.id;
    opt.textContent = st.id ? `stamp: ${st.label}` : "no stamp";
    select.appendChild(opt);
  }
}

/* =========================================================
   Theme, Streak, Toasts & 42 Easter Eggs
   ========================================================= */
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  el.themeIcon.textContent = theme === "lamp" ? "☀️" : "🌙";
  localStorage.setItem(STORAGE_KEYS.theme, theme);
  constellation.redraw();
}

function bumpStreak(silent = false) {
  const today = todayISO();
  const saved = readJSON(STORAGE_KEYS.streak, { lastDate: null, count: 0 });
  if (saved.lastDate === today) {
    el.streakCount.textContent = String(saved.count || 1);
    return;
  }

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yISO = yesterday.toISOString().slice(0, 10);
  const nextCount = saved.lastDate === yISO ? (saved.count || 0) + 1 : 1;

  writeJSON(STORAGE_KEYS.streak, { lastDate: today, count: nextCount });
  el.streakCount.textContent = String(nextCount);
  if (!silent && nextCount > 1) {
    toast(`curiosity streak: ${nextCount} days ⚡`);
  }
}

function toast(message) {
  const node = document.createElement("div");
  node.className = "toast";
  node.textContent = message;
  el.toastRegion.appendChild(node);
  setTimeout(() => {
    node.style.opacity = "0";
    node.style.transition = "opacity 0.25s ease";
    setTimeout(() => node.remove(), 260);
  }, 2400);
}

function triggerTowelEasterEgg() {
  toast("DON'T PANIC. You have your towel. (42)");
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function normalizeTags(tags) {
  if (typeof tags === "string") tags = tags.split(",");
  return [...new Set((tags || []).map((t) => String(t).trim().replace(/^#/, "").toLowerCase()).filter(Boolean))];
}

function installDialogLightDismissFallback() {
  if ("closedBy" in HTMLDialogElement.prototype) return;
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener("pointerdown", (e) => {
      pressedOutside = outside(e, dialog);
    });
    dialog.addEventListener("pointerup", (e) => {
      if (pressedOutside && outside(e, dialog)) dialog.close();
    });
  }
}

/* =========================================================
   Event Wiring
   ========================================================= */
function wireEvents() {
  // Brand 42 badge cycles quirky quotes
  el.brandBadge.addEventListener("click", () => {
    state.quipIdx = (state.quipIdx + 1) % QUIPS.length;
    el.brandQuip.textContent = QUIPS[state.quipIdx];
    toast(state.quipIdx === 1 ? "42 is the answer." : QUIPS[state.quipIdx]);
  });

  // Search
  el.searchInput.addEventListener("input", (e) => {
    state.search = e.target.value;
    const lowered = state.search.trim().toLowerCase();
    if ((lowered === "42" || lowered === "don't panic") && state.lastEasterEgg !== lowered) {
      state.lastEasterEgg = lowered;
      triggerTowelEasterEgg();
    } else if (!lowered) {
      state.lastEasterEgg = "";
    }
    renderAll();
  });

  el.clearFiltersBtn.addEventListener("click", () => {
    state.search = "";
    state.activeTag = null;
    state.activeStamp = null;
    el.searchInput.value = "";
    renderAll();
  });

  // Theme toggle
  el.themeToggleBtn.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "lamp" ? "paper" : "lamp";
    applyTheme(next);
    toast(next === "lamp" ? "desk lamp on" : "warm paper mode");
  });

  // Random note shuffle
  el.randomNoteBtn.addEventListener("click", () => {
    const pool = getAllNotes();
    if (!pool.length) return toast("no notes to shuffle yet!");
    const pick = pool[Math.floor(Math.random() * pool.length)];
    openNoteDialog(pick.id, "read");
    toast("🎲 random rabbit hole");
  });

  // Pocket menu items
  el.towelEggBtn.addEventListener("click", () => {
    el.pocketMenu.hidePopover?.();
    triggerTowelEasterEgg();
  });
  el.footerTowelBtn.addEventListener("click", triggerTowelEasterEgg);

  el.shortcutsBtn.addEventListener("click", () => {
    el.pocketMenu.hidePopover?.();
    el.shortcutsDialog.showModal();
  });

  el.exportAllJsonBtn.addEventListener("click", () => {
    el.pocketMenu.hidePopover?.();
    const payload = {
      exportedAt: new Date().toISOString(),
      localNotes: state.localNotes,
      repoOverrides: state.repoOverrides,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `42-backup-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast("exported backup json");
  });

  el.importJsonInput.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (Array.isArray(data.localNotes)) state.localNotes = data.localNotes;
      if (data.repoOverrides && typeof data.repoOverrides === "object") {
        state.repoOverrides = data.repoOverrides;
      }
      saveLocalState();
      renderAll();
      toast("backup restored!");
    } catch {
      toast("invalid backup json");
    }
    e.target.value = "";
    el.pocketMenu.hidePopover?.();
  });

  el.resetLocalBtn.addEventListener("click", () => {
    el.pocketMenu.hidePopover?.();
    if (!confirm("Clear all locally saved notes and edits in this browser? Repo notes in notes/*.md stay untouched.")) {
      return;
    }
    state.localNotes = [];
    state.repoOverrides = {};
    saveLocalState();
    renderAll();
    toast("local edits cleared");
  });

  // Composer
  el.composerQuickInput.addEventListener("focus", () => expandComposer(el.composerQuickInput.value));
  el.composerOpenFullBtn.addEventListener("click", () => expandComposer(el.composerQuickInput.value));
  el.emptyNewBtn.addEventListener("click", () => {
    expandComposer(state.search.trim());
    el.composer.scrollIntoView({ behavior: "smooth", block: "center" });
  });
  el.composerCancelBtn.addEventListener("click", collapseComposer);

  el.composerForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = el.composerTitle.value.trim() || extractTitleFromBody(el.composerBody.value, "Untitled thought");
    const body = el.composerBody.value.trim();
    if (!title && !body) return;

    const idBase = slugify(title);
    const existingIds = new Set(getAllNotes().map((n) => n.id));
    const id = existingIds.has(idBase) ? `${idBase}-${Date.now().toString(36)}` : idBase;

    const newNote = {
      id,
      title,
      body,
      tags: normalizeTags(el.composerTags.value),
      source: el.composerSource.value.trim(),
      stamp: el.composerStamp.value,
      color: state.composerColor,
      pinned: el.composerPin.checked,
      date: todayISO(),
      origin: "local",
    };

    state.localNotes.unshift(newNote);
    saveLocalState();
    collapseComposer();
    renderAll();
    toast("note saved to your desk!");
  });

  // View tabs
  el.tabBoard.addEventListener("click", () => setView("board"));
  el.tabIndex.addEventListener("click", () => setView("index"));
  el.tabGraph.addEventListener("click", () => setView("graph"));
  el.graphRelayoutBtn.addEventListener("click", () => constellation.relayout());

  // Dialog controls
  el.dialogCloseBtn.addEventListener("click", () => el.noteDialog.close());
  el.modeReadBtn.addEventListener("click", () => {
    state.dialogMode = "read";
    const note = getAllNotes().find((n) => n.id === state.activeNoteId);
    if (note) renderDialogContent(note);
  });
  el.modeEditBtn.addEventListener("click", () => {
    state.dialogMode = "edit";
    const note = getAllNotes().find((n) => n.id === state.activeNoteId);
    if (note) renderDialogContent(note);
  });
  el.editCancelBtn.addEventListener("click", () => {
    state.dialogMode = "read";
    const note = getAllNotes().find((n) => n.id === state.activeNoteId);
    if (note) renderDialogContent(note);
  });

  el.dialogEditForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const note = getAllNotes().find((n) => n.id === state.activeNoteId);
    if (!note) return;
    updateNoteField(note.id, {
      title: el.editTitle.value.trim() || note.title,
      body: el.editBody.value,
      tags: normalizeTags(el.editTags.value),
      source: el.editSource.value.trim(),
    });
    state.dialogMode = "read";
    const updated = getAllNotes().find((n) => n.id === note.id);
    if (updated) renderDialogContent(updated);
    toast("saved changes");
  });

  el.dialogStampBadge.addEventListener("click", () => {
    const note = getAllNotes().find((n) => n.id === state.activeNoteId);
    if (!note) return;
    const idx = STAMPS.findIndex((s) => s.id === (note.stamp || ""));
    const next = STAMPS[(idx + 1) % STAMPS.length].id;
    updateNoteField(note.id, { stamp: next });
    const updated = getAllNotes().find((n) => n.id === note.id);
    if (updated) renderDialogContent(updated);
  });

  el.dialogPinBtn.addEventListener("click", () => {
    const note = getAllNotes().find((n) => n.id === state.activeNoteId);
    if (!note) return;
    updateNoteField(note.id, { pinned: !note.pinned });
    const updated = getAllNotes().find((n) => n.id === note.id);
    if (updated) renderDialogContent(updated);
    toast(updated?.pinned ? "taped to the wall 📌" : "unpinned");
  });

  el.dialogExportBtn.addEventListener("click", () => {
    const note = getAllNotes().find((n) => n.id === state.activeNoteId);
    if (note) exportNoteAsMarkdown(note);
  });

  el.dialogDuplicateBtn.addEventListener("click", () => {
    const note = getAllNotes().find((n) => n.id === state.activeNoteId);
    if (!note) return;
    const copy = {
      ...note,
      id: `${slugify(note.id)}-copy-${Date.now().toString(36).slice(-4)}`,
      title: `${note.title} (copy)`,
      date: todayISO(),
      pinned: false,
      origin: "local",
    };
    delete copy.isModified;
    delete copy.file;
    state.localNotes.unshift(copy);
    saveLocalState();
    renderAll();
    openNoteDialog(copy.id, "read");
    toast("duplicated as local draft");
  });

  el.dialogDeleteBtn.addEventListener("click", () => {
    const note = getAllNotes().find((n) => n.id === state.activeNoteId);
    if (!note) return;
    if (note.origin === "local") {
      if (!confirm(`Delete "${note.title}"?`)) return;
      state.localNotes = state.localNotes.filter((n) => n.id !== note.id);
      saveLocalState();
      el.noteDialog.close();
      renderAll();
      toast("note deleted");
    } else if (note.isModified) {
      delete state.repoOverrides[note.id];
      saveLocalState();
      const reverted = getAllNotes().find((n) => n.id === note.id);
      if (reverted) renderDialogContent(reverted);
      renderAll();
      toast("reverted to repo version");
    } else {
      el.dialogDuplicateBtn.click();
    }
  });

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || document.activeElement?.isContentEditable;
    if (e.key === "/" && !typing && !el.noteDialog.open) {
      e.preventDefault();
      el.searchInput.focus();
      return;
    }
    if (typing || el.noteDialog.open || el.shortcutsDialog.open) return;

    if (e.key === "n" || e.key === "N") {
      e.preventDefault();
      expandComposer();
    } else if (e.key === "r" || e.key === "R") {
      e.preventDefault();
      el.randomNoteBtn.click();
    } else if (e.key === "g" || e.key === "G") {
      e.preventDefault();
      setView(state.view === "graph" ? "board" : "graph");
    } else if (e.key === "b" || e.key === "B") {
      e.preventDefault();
      setView("board");
    }
  });
}

/* =========================================================
   Init
   ========================================================= */
async function init() {
  state.localNotes = readJSON(STORAGE_KEYS.localNotes, []);
  state.repoOverrides = readJSON(STORAGE_KEYS.overrides, {});

  const savedTheme = localStorage.getItem(STORAGE_KEYS.theme);
  applyTheme(savedTheme === "lamp" ? "lamp" : "paper");

  populateStampSelect(el.composerStamp);
  renderSwatchPicker(el.composerSwatches, state.composerColor, setComposerColor);
  installDialogLightDismissFallback();
  bumpStreak(false);
  wireEvents();

  await loadRepoNotes();
  renderAll();
}

init();

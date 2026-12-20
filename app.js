// ---------------------------------------------------------------------------
// All work — "What do I do first?"
// Everything below is derived from data/*.json at runtime. Nothing is hard-coded.
// ---------------------------------------------------------------------------

const STATUS_LABELS = { todo: "To do", in_progress: "In progress", client_review: "Client review", blocked: "Blocked", done: "Done" };
const PRIORITY_RANK = { urgent: 0, high: 1, normal: 2, low: 3 };
const QUICK_LABELS = { attention: "Needs attention", overdue: "Overdue", blocked: "Blocked", today: "Due today", client: "With client" };
const GROUP_PAGE = 10;   // rows shown per group before "Show more"
const FLAT_PAGE = 25;    // rows shown when the list is not grouped
const OVERLOAD_FACTOR = 5;

const $ = (id) => document.getElementById(id);
const phone = window.matchMedia("(max-width: 760px)");

const state = {
  source: [],
  items: [],
  today: "",
  people: new Map(),
  clientNames: [],
  dataState: "normal",
  // filters
  quick: "all",       // all | attention | overdue | blocked | today | client
  client: "all",
  status: "all",
  priority: "all",
  search: "",
  // view
  groupBy: "urgency", // urgency | client | owner | none
  sort: "urgent",     // urgent | due-asc | due-desc
  collapsed: new Set(["urgency:done"]),
  limits: new Map(),
};

// ---------- small helpers ----------
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
const dateFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });
function parseDay(iso) { const [y, m, d] = iso.split("-").map(Number); return { y, m, d }; }
function dayNumber(iso) { const { y, m, d } = parseDay(iso); return Date.UTC(y, m - 1, d) / 86400000; }
function formatDate(iso) { if (!iso) return "No date"; const { y, m, d } = parseDay(iso); return dateFormat.format(new Date(y, m - 1, d)); }
function plural(n, word) { return `${n} ${word}${n === 1 ? "" : "s"}`; }
function initialsOf(name) { return name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase(); }

// ---------- item rules (one place, used by every view) ----------
const isOpen = (i) => i.status !== "done";
const daysUntil = (i) => dayNumber(i.due) - dayNumber(state.today);
const isOverdue = (i) => isOpen(i) && daysUntil(i) < 0;
const isDueToday = (i) => isOpen(i) && daysUntil(i) === 0;
const isBlocked = (i) => i.status === "blocked";
const isWithClient = (i) => i.status === "client_review";
// "Needs attention" = something I can act on: late, stuck, due today or flagged urgent.
// Work waiting on a client is its own question (the "With client" view), unless it is also late.
const needsAttention = (i) => isOpen(i) && (isOverdue(i) || isBlocked(i) || isDueToday(i) || i.priority === "urgent");

const QUICK_TESTS = {
  all: () => true,
  attention: needsAttention,
  overdue: isOverdue,
  blocked: isBlocked,
  today: isDueToday,
  client: isWithClient,
};

function attentionRank(i) {
  if (!isOpen(i)) return 90;
  const late = isOverdue(i);
  if (late && isBlocked(i)) return 0;
  if (late) return 1;
  if (isBlocked(i)) return 2;
  if (isDueToday(i)) return 3;
  if (i.priority === "urgent") return 4;
  if (isWithClient(i)) return 5;
  if (i.priority === "high") return 6;
  return 7;
}
const byUrgent = (a, b) =>
  attentionRank(a) - attentionRank(b) ||
  PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
  a.due.localeCompare(b.due) || a.id.localeCompare(b.id);
// Date sorts always put finished work last so "soonest" means soonest open work.
const byDue = (dir) => (a, b) => (isOpen(b) - isOpen(a)) || dir * a.due.localeCompare(b.due) || byUrgent(a, b);
function comparator() { return state.sort === "due-asc" ? byDue(1) : state.sort === "due-desc" ? byDue(-1) : byUrgent; }

function ownerName(initials) { return state.people.get(initials)?.name || initials; }
function ownerNames(item) { return (item.owners || []).map(ownerName); }

// ---------- text for dates ----------
function dueRelative(item) {
  if (!isOpen(item)) return "";
  const d = daysUntil(item);
  if (d < 0) return `${plural(-d, "day")} late`;
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d <= 7) return `In ${d} days`;
  return "";
}
function dueClass(item) { return isOverdue(item) ? "due-late" : isDueToday(item) ? "due-today" : ""; }

// ---------- small renderers ----------
function statusPill(status) {
  return `<span class="pill status-${escapeHtml(status)}"><span class="pill-dot"></span>${escapeHtml(STATUS_LABELS[status] || status)}</span>`;
}
function priorityCell(priority) {
  if (priority === "urgent") return `<span class="pill priority-urgent">Urgent</span>`;
  if (priority === "high") return `<span class="pill priority-high">High</span>`;
  return `<span class="priority-plain">${escapeHtml(priority === "low" ? "Low" : "Normal")}</span>`;
}
function ownersHtml(item, withNames = false) {
  const owners = item.owners || [];
  if (!owners.length) return `<span class="no-owner">Unassigned</span>`;
  const avatars = owners.slice(0, 3).map((o, n) => `<span class="avatar owner-tone-${n}" title="${escapeHtml(ownerName(o))}">${escapeHtml(o)}</span>`).join("");
  const extra = owners.length > 3 ? `<span class="owner-extra">+${owners.length - 3}</span>` : "";
  const names = withNames ? `<span class="owner-names">${escapeHtml(ownerNames(item).join(", "))}</span>` : "";
  return `<span class="owner-line"><span class="owner-stack" aria-label="${escapeHtml(ownerNames(item).join(", "))}">${avatars}${extra}</span>${names}</span>`;
}
function dueHtml(item) {
  const rel = dueRelative(item);
  return `<span class="due-date">${escapeHtml(formatDate(item.due))}</span>${rel ? `<span class="due-rel">${escapeHtml(rel)}</span>` : ""}`;
}

function rowHtml(item) {
  const cls = [!isOpen(item) ? "is-done" : "", isOverdue(item) ? "is-late" : "", isBlocked(item) ? "is-blocked" : ""].join(" ");
  return `<tr class="${cls}">
    <td class="job-cell"><span class="job-id">${escapeHtml(item.id)}</span><span class="job-title">${escapeHtml(item.title)}</span></td>
    <td><span class="client-name">${escapeHtml(item.client)}</span><span class="brand-name">${escapeHtml(item.brand)} · ${escapeHtml(item.type)}</span></td>
    <td>${statusPill(item.status)}</td>
    <td>${priorityCell(item.priority)}</td>
    <td>${ownersHtml(item)}</td>
    <td class="due-cell ${dueClass(item)}">${dueHtml(item)}</td>
  </tr>`;
}
function cardHtml(item) {
  const cls = [!isOpen(item) ? "is-done" : "", isOverdue(item) ? "is-late" : "", isBlocked(item) ? "is-blocked" : ""].join(" ");
  const rel = dueRelative(item);
  return `<article class="job-card ${cls}">
    <div class="job-card-top"><span class="job-id">${escapeHtml(item.id)}</span><span class="due-inline ${dueClass(item)}">${escapeHtml(formatDate(item.due))}${rel ? ` · ${escapeHtml(rel)}` : ""}</span></div>
    <h3 class="job-title">${escapeHtml(item.title)}</h3>
    <p class="job-card-client">${escapeHtml(item.client)} · ${escapeHtml(item.brand)} · ${escapeHtml(item.type)}</p>
    <div class="job-card-tags">${statusPill(item.status)}${priorityCell(item.priority)}</div>
    <div class="job-card-owners">${ownersHtml(item, true)}</div>
  </article>`;
}

// ---------- "Do these first" queue ----------
function attentionTags(item) {
  const tags = [];
  if (isOverdue(item)) tags.push({ label: "Overdue", tone: "red" });
  if (isBlocked(item)) tags.push({ label: "Blocked", tone: "purple" });
  if (isDueToday(item)) tags.push({ label: "Due today", tone: "amber" });
  if (item.priority === "urgent") tags.push({ label: "Urgent", tone: "red" });
  return tags.slice(0, 2);
}
function dueSummary(item) {
  if (isOverdue(item)) return `${plural(-daysUntil(item), "day")} late · due ${formatDate(item.due)}`;
  if (isDueToday(item)) return "Due today";
  return `Due ${formatDate(item.due)}`;
}
function queueCard(item) {
  const tags = attentionTags(item);
  return `<article class="queue-card tone-${tags[0]?.tone || "red"}">
    <div class="tag-row">${tags.map((t) => `<span class="tag tone-${t.tone}">${t.label}</span>`).join("")}</div>
    <h3>${escapeHtml(item.title)}</h3>
    <p class="queue-client">${escapeHtml(item.client)} · ${escapeHtml(item.brand)}</p>
    <div class="queue-foot"><span class="queue-due">${escapeHtml(dueSummary(item))}</span>${ownersHtml(item)}</div>
  </article>`;
}
function renderQueue() {
  const pool = state.items.filter(needsAttention).sort(byUrgent);
  const size = phone.matches ? 3 : 6;
  const shown = pool.slice(0, size);
  const note = $("queue-note");
  const all = $("queue-all");
  if (!state.items.length) {
    $("queue-list").innerHTML = `<div class="queue-empty"><strong>No jobs yet</strong><p>Late, blocked and due-today work will be ranked here.</p></div>`;
    note.textContent = "";
    all.hidden = true;
    return;
  }
  if (!pool.length) {
    $("queue-list").innerHTML = `<div class="queue-empty"><strong>Nothing is late, blocked or due today</strong><p>You are clear. Check “With client” for work waiting on feedback.</p></div>`;
    note.textContent = "";
    all.hidden = true;
    return;
  }
  $("queue-list").innerHTML = shown.map(queueCard).join("");
  note.textContent = pool.length > shown.length
    ? `Top ${shown.length} of ${pool.length} jobs that are late, blocked, due today or urgent`
    : `${plural(pool.length, "job")} that ${pool.length === 1 ? "is" : "are"} late, blocked, due today or urgent`;
  all.hidden = pool.length <= shown.length;
  all.textContent = `See all ${pool.length}`;
}

// ---------- summary cards + sidebar counts ----------
function renderSummary() {
  const open = state.items.filter(isOpen);
  const counts = {
    overdue: open.filter(isOverdue).length,
    blocked: open.filter(isBlocked).length,
    today: open.filter(isDueToday).length,
    client: open.filter(isWithClient).length,
    attention: state.items.filter(needsAttention).length,
  };
  $("count-overdue").textContent = counts.overdue;
  $("count-blocked").textContent = counts.blocked;
  $("count-today").textContent = counts.today;
  $("count-client").textContent = counts.client;
  document.querySelectorAll(".summary-card").forEach((card) => {
    const key = card.dataset.quick;
    card.classList.toggle("is-zero", counts[key] === 0);
    card.setAttribute("aria-pressed", String(state.quick === key));
  });
  $("nav-all").textContent = state.items.length;
  $("nav-attention").textContent = counts.attention;
  $("nav-blocked").textContent = counts.blocked;
  $("nav-client").textContent = counts.client;

  const clients = new Set(state.items.map((i) => i.client)).size;
  $("subtitle").textContent = state.items.length
    ? `${plural(state.items.length, "job")} for ${plural(clients, "client")} · ${open.length} open${state.dataState === "overloaded" ? " · demo load (5× data)" : ""}`
    : "No jobs yet";
}
function renderNav() {
  const noFilters = state.quick === "all" && state.client === "all" && state.status === "all" && state.priority === "all" && !state.search;
  document.querySelectorAll("[data-view]").forEach((btn) => {
    const view = btn.dataset.view;
    const active = view === "all" ? noFilters : state.quick === view && state.client === "all" && state.status === "all" && state.priority === "all" && !state.search;
    btn.classList.toggle("active", active);
    if (active) btn.setAttribute("aria-current", "true"); else btn.removeAttribute("aria-current");
  });
  const open = new Map();
  state.items.filter(isOpen).forEach((i) => open.set(i.client, (open.get(i.client) || 0) + 1));
  $("client-links").innerHTML = state.clientNames.map((name) => {
    const active = state.client === name;
    return `<button class="nav-item client-nav${active ? " active" : ""}" type="button" data-client="${escapeHtml(name)}"${active ? ' aria-current="true"' : ""}><span class="client-dot">${escapeHtml(initialsOf(name).slice(0, 1))}</span>${escapeHtml(name)}<span class="nav-count">${open.get(name) || 0}</span></button>`;
  }).join("");
}

// ---------- filtering + grouping ----------
function getFiltered() {
  const q = state.search.trim().toLowerCase();
  const quick = QUICK_TESTS[state.quick];
  return state.items.filter((i) =>
    quick(i) &&
    (state.client === "all" || i.client === state.client) &&
    (state.status === "all" || i.status === state.status) &&
    (state.priority === "all" || i.priority === state.priority) &&
    (!q || i._hay.includes(q)));
}

const URGENCY_GROUPS = [
  { key: "overdue", label: "Overdue", hint: "Past the due date", tone: "red", match: isOverdue },
  { key: "blocked", label: "Blocked", hint: "Needs an unblock", tone: "purple", match: isBlocked },
  { key: "today", label: "Due today", hint: "Needs to move today", tone: "amber", match: isDueToday },
  { key: "client", label: "With client", hint: "Waiting for feedback", tone: "blue", match: isWithClient },
  { key: "later", label: "Due later", hint: "Not started or in progress, due after today", tone: "green", match: null },
  { key: "done", label: "Done", hint: "Completed", tone: "muted", match: (i) => !isOpen(i) },
];

function effectiveGroupBy() {
  // A single-category card (e.g. Overdue) is already one group: show it flat.
  return ["overdue", "blocked", "today", "client"].includes(state.quick) && state.groupBy === "urgency" ? "none" : state.groupBy;
}
function lateStats(items) {
  return { overdue: items.filter(isOverdue).length, blocked: items.filter(isBlocked).length };
}
function buildGroups(filtered) {
  const cmp = comparator();
  const mode = effectiveGroupBy();
  if (mode === "none") return { mode, groups: [{ key: "flat", label: "", items: [...filtered].sort(cmp) }] };

  if (mode === "urgency") {
    const buckets = new Map(URGENCY_GROUPS.map((g) => [g.key, []]));
    filtered.forEach((i) => {
      const g = URGENCY_GROUPS.find((g) => g.match && g.key !== "later" && g.match(i)) || URGENCY_GROUPS.find((g) => g.key === "later");
      buckets.get(g.key).push(i);
    });
    const groups = URGENCY_GROUPS.map((g) => {
      const items = buckets.get(g.key).sort(cmp);
      // The overdue card counts blocked-and-late jobs once, in "Overdue". Say where the rest went.
      const listedAbove = g.match && g.key !== "done" && g.key !== "overdue" ? filtered.filter(g.match).length - items.length : 0;
      const hint = listedAbove > 0 ? `${g.hint} · ${listedAbove} more listed above` : g.hint;
      return { ...g, hint, items };
    }).filter((g) => g.items.length);
    return { mode, groups };
  }

  const map = new Map();
  const add = (key, label, item) => { if (!map.has(key)) map.set(key, { key, label, items: [] }); map.get(key).items.push(item); };
  filtered.forEach((i) => {
    if (mode === "client") add(i.client, i.client, i);
    else if (!(i.owners || []).length) add("~unassigned", "Unassigned", i);
    else i.owners.forEach((o) => add(o, ownerName(o), i));
  });
  const groups = [...map.values()].map((g) => {
    const stats = lateStats(g.items);
    return { ...g, items: g.items.sort(cmp), stats, tone: stats.overdue || stats.blocked ? "red" : "muted", hint: `${g.items.filter(isOpen).length} open` };
  }).sort((a, b) => (b.stats.overdue + b.stats.blocked) - (a.stats.overdue + a.stats.blocked) || a.label.localeCompare(b.label));
  return { mode, groups };
}

// ---------- list rendering ----------
function groupHeaderInner(g, expanded) {
  const chips = g.stats ? [
    g.stats.overdue ? `<span class="mini-chip tone-red">${g.stats.overdue} overdue</span>` : "",
    g.stats.blocked ? `<span class="mini-chip tone-purple">${g.stats.blocked} blocked</span>` : "",
  ].join("") : "";
  return `<span class="chev${expanded ? " open" : ""}" aria-hidden="true"></span><span class="group-dot tone-${g.tone}"></span><span class="group-label">${escapeHtml(g.label)}</span><span class="count-badge">${g.items.length}</span><span class="group-hint">${escapeHtml(g.hint || "")}</span>${chips}`;
}
function renderGroupBlock(g, mode, asCards, columns) {
  const flat = mode === "none";
  const gk = `${mode}:${g.key}`;
  const expanded = flat || state.collapsed.has(gk) === false;
  const limit = state.limits.get(gk) ?? (flat ? FLAT_PAGE : GROUP_PAGE);
  const step = flat ? FLAT_PAGE : GROUP_PAGE;
  const visible = expanded ? g.items.slice(0, limit) : [];
  const left = g.items.length - visible.length;
  const more = expanded && left > 0
    ? `<span class="more-copy">Showing ${visible.length} of ${g.items.length}</span><button class="text-button more-btn" type="button" data-gk="${escapeHtml(gk)}" data-step="${step}">Show ${Math.min(step, left)} more</button>${left > step ? `<button class="text-button more-btn" type="button" data-gk="${escapeHtml(gk)}" data-step="all">Show all ${g.items.length}</button>` : ""}`
    : "";
  const header = flat ? "" : `<button class="group-toggle" type="button" data-toggle="${escapeHtml(gk)}" aria-expanded="${expanded}">${groupHeaderInner(g, expanded)}</button>`;
  if (asCards) {
    return `<section class="group">${header ? `<h3 class="group-head">${header}</h3>` : ""}${expanded ? `<div class="card-list">${visible.map(cardHtml).join("")}</div>` : ""}${more ? `<div class="more-row">${more}</div>` : ""}</section>`;
  }
  return `<tbody class="group">${header ? `<tr class="group-row"><th scope="colgroup" colspan="${columns}">${header}</th></tr>` : ""}${visible.map(rowHtml).join("")}${more ? `<tr class="more-tr"><td colspan="${columns}"><div class="more-row">${more}</div></td></tr>` : ""}</tbody>`;
}

function renderChips() {
  const chips = [];
  if (state.quick !== "all") chips.push(["quick", QUICK_LABELS[state.quick]]);
  if (state.client !== "all") chips.push(["client", state.client]);
  if (state.status !== "all") chips.push(["status", STATUS_LABELS[state.status]]);
  if (state.priority !== "all") chips.push(["priority", `${state.priority[0].toUpperCase()}${state.priority.slice(1)} priority`]);
  if (state.search.trim()) chips.push(["search", `“${state.search.trim()}”`]);
  $("chip-row").innerHTML = chips.length
    ? chips.map(([k, label]) => `<button class="chip" type="button" data-clear="${k}">${escapeHtml(label)} <span aria-hidden="true">×</span><span class="sr-only">Remove filter</span></button>`).join("") + `<button class="text-button" type="button" data-clear="all">Clear all</button>`
    : "";
  return chips.length;
}

function renderList() {
  const filtered = getFiltered();
  const hasFilters = renderChips() > 0;
  $("result-count").textContent = filtered.length;
  const noData = state.items.length === 0;
  $("toolbar").hidden = noData;
  const empty = filtered.length === 0;
  $("empty-state").hidden = !empty;
  $("list-footer").hidden = noData;

  if (empty) {
    $("list").innerHTML = "";
    $("empty-title").textContent = noData ? "No jobs yet" : "No jobs match these filters";
    $("empty-copy").textContent = noData
      ? "When jobs are added they appear here, with late and blocked work first."
      : "Try a different search, or remove a filter.";
    $("empty-reset").hidden = noData;
    return;
  }

  const { mode, groups } = buildGroups(filtered);
  const asCards = phone.matches;
  const columns = 6;
  const blocks = groups.map((g) => renderGroupBlock(g, mode, asCards, columns)).join("");
  $("list").innerHTML = asCards
    ? `<div class="card-groups">${blocks}</div>`
    : `<div class="table-wrap"><table class="work-table">
        <colgroup><col class="c-job"><col class="c-client"><col class="c-status"><col class="c-priority"><col class="c-owner"><col class="c-due"></colgroup>
        <thead><tr><th scope="col">Job</th><th scope="col">Client / brand</th><th scope="col">Status</th><th scope="col">Priority</th><th scope="col">Owner</th><th scope="col">Due</th></tr></thead>
        ${blocks}</table></div>`;

  $("list-footer-copy").textContent = filtered.length === state.items.length
    ? `All ${plural(filtered.length, "job")}`
    : `${filtered.length} of ${plural(state.items.length, "job")} match`;
  const sortLabel = { urgent: "most urgent first", "due-asc": "due soonest first", "due-desc": "due latest first" }[state.sort];
  const groupLabel = { urgency: "urgency", client: "client", owner: "owner", none: "" }[mode];
  $("list-footer-view").textContent = `${groupLabel ? `Grouped by ${groupLabel} · ` : ""}Sorted ${sortLabel}${mode === "owner" ? " · jobs with several owners appear under each" : ""}`;
  void hasFilters;
}

function renderAll() {
  renderSummary();
  renderNav();
  renderQueue();
  renderList();
  syncControls();
}
function syncControls() {
  $("client-filter").value = state.client;
  $("status-filter").value = state.status;
  $("priority-filter").value = state.priority;
  $("group-by").value = state.groupBy;
  $("sort-by").value = state.sort;
  if ($("search").value !== state.search) $("search").value = state.search;
  document.querySelectorAll("#data-state button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.state === state.dataState)));
}

// ---------- actions ----------
function resetPaging() { state.limits.clear(); }
function resetFilters() { Object.assign(state, { quick: "all", client: "all", status: "all", priority: "all", search: "" }); resetPaging(); }
function showList() {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  $("work-list").scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}
function applyView(view, { scroll = true } = {}) {
  resetFilters();
  state.quick = view;
  renderAll();
  closeMenu();
  if (scroll && view !== "all") showList();
}
function setDataState(next, { updateUrl = true } = {}) {
  const base = state.source;
  state.dataState = next;
  state.items = next === "empty" ? []
    : next === "overloaded" ? Array.from({ length: OVERLOAD_FACTOR }, (_, n) => base.map((i) => prepare(i, n === 0 ? i.id : `${i.id}-${n + 1}`))).flat()
    : base.map((i) => prepare(i, i.id));
  resetFilters();
  state.collapsed = new Set(["urgency:done"]);
  if (updateUrl) {
    const url = new URL(location.href);
    if (next === "normal") url.searchParams.delete("state"); else url.searchParams.set("state", next);
    history.replaceState(null, "", url);
  }
  renderAll();
}
function prepare(item, id) {
  const copy = { ...item, id };
  copy._hay = [copy.id, copy.title, copy.client, copy.brand, copy.type, STATUS_LABELS[copy.status], ...(copy.owners || []), ...(copy.owners || []).map(ownerName)].join(" ").toLowerCase();
  return copy;
}

// ---------- theme + menu ----------
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const dark = theme === "dark";
  $("theme-icon").textContent = dark ? "☀" : "☾";
  $("theme-toggle").setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
  document.querySelector('meta[name="theme-color"]').content = dark ? "#171a20" : "#f6f7f4";
}
function storedTheme() { try { return localStorage.getItem("workspace-theme"); } catch { return null; } }
function storeTheme(v) { try { localStorage.setItem("workspace-theme", v); } catch { /* private mode */ } }
function toggleMenu() {
  const open = !document.body.classList.contains("menu-open");
  document.body.classList.toggle("menu-open", open);
  $("menu-toggle").setAttribute("aria-expanded", String(open));
}
function closeMenu() { document.body.classList.remove("menu-open"); $("menu-toggle").setAttribute("aria-expanded", "false"); }

// ---------- events ----------
function setupEvents() {
  $("search").addEventListener("input", (e) => { state.search = e.target.value; resetPaging(); renderNav(); renderList(); });
  [["client-filter", "client"], ["status-filter", "status"], ["priority-filter", "priority"]].forEach(([id, key]) =>
    $(id).addEventListener("change", (e) => { state[key] = e.target.value; resetPaging(); renderAll(); }));
  $("group-by").addEventListener("change", (e) => { state.groupBy = e.target.value; resetPaging(); renderList(); });
  $("sort-by").addEventListener("change", (e) => { state.sort = e.target.value; resetPaging(); renderList(); });
  $("empty-reset").addEventListener("click", () => { resetFilters(); renderAll(); });
  $("queue-all").addEventListener("click", () => applyView("attention"));

  document.querySelectorAll(".summary-card").forEach((card) => card.addEventListener("click", () => {
    const key = card.dataset.quick;
    if (state.quick === key) { state.quick = "all"; resetPaging(); renderAll(); return; }
    applyView(key);
  }));
  document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => applyView(b.dataset.view)));
  $("client-links").addEventListener("click", (e) => {
    const b = e.target.closest("[data-client]");
    if (!b) return;
    resetFilters(); state.client = b.dataset.client; renderAll(); closeMenu(); showList();
  });
  $("data-state").addEventListener("click", (e) => { const b = e.target.closest("[data-state]"); if (b && b.dataset.state !== state.dataState) setDataState(b.dataset.state); });

  $("chip-row").addEventListener("click", (e) => {
    const b = e.target.closest("[data-clear]");
    if (!b) return;
    if (b.dataset.clear === "all") resetFilters(); else state[b.dataset.clear === "quick" ? "quick" : b.dataset.clear] = b.dataset.clear === "search" ? "" : "all";
    resetPaging(); renderAll();
  });
  $("list").addEventListener("click", (e) => {
    const toggle = e.target.closest("[data-toggle]");
    if (toggle) {
      const gk = toggle.dataset.toggle;
      state.collapsed.has(gk) ? state.collapsed.delete(gk) : state.collapsed.add(gk);
      renderList();
      focusBy("data-toggle", gk);
      return;
    }
    const more = e.target.closest(".more-btn");
    if (more) {
      const gk = more.dataset.gk;
      const current = state.limits.get(gk) ?? (gk.startsWith("none:") ? FLAT_PAGE : GROUP_PAGE);
      state.limits.set(gk, more.dataset.step === "all" ? Infinity : current + Number(more.dataset.step));
      renderList();
      focusBy("data-gk", gk);
    }
  });

  $("theme-toggle").addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(next); storeTheme(next);
  });
  $("menu-toggle").addEventListener("click", toggleMenu);
  $("mobile-scrim").addEventListener("click", closeMenu);
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); $("search").focus(); }
    if (e.key === "Escape") closeMenu();
  });
  // Table on laptop, cards on phone: render only one of them, and swap when the screen changes.
  phone.addEventListener("change", () => { renderQueue(); renderList(); });
}
function focusBy(attr, value) {
  const el = [...document.querySelectorAll(`#list [${attr}]`)].find((n) => n.getAttribute(attr) === value);
  if (el) el.focus({ preventScroll: true });
}

// ---------- boot ----------
async function main() {
  try {
    const [workRes, peopleRes] = await Promise.all([fetch("data/work-items.json"), fetch("data/people-and-clients.json")]);
    if (!workRes.ok || !peopleRes.ok) throw new Error("Could not load workspace data.");
    const work = await workRes.json();
    const people = await peopleRes.json();
    state.today = work.today;
    state.source = work.items || [];
    state.people = new Map((people.people || []).map((p) => [p.initials, p]));
    state.clientNames = (people.clients || []).map((c) => c.name);
    if (!state.clientNames.length) state.clientNames = [...new Set(state.source.map((i) => i.client))];

    $("today-label").textContent = `Today · ${new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric" }).format(new Date(`${state.today}T12:00:00`))}`;
    $("client-filter").innerHTML = `<option value="all">All clients</option>${state.clientNames.map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join("")}`;
    $("demo-count-normal").textContent = `· ${state.source.length}`;
    $("demo-count-empty").textContent = "· 0";
    $("demo-count-overloaded").textContent = `· ${state.source.length * OVERLOAD_FACTOR}`;

    applyTheme(storedTheme() || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
    setupEvents();
    const wanted = new URLSearchParams(location.search).get("state");
    setDataState(["empty", "overloaded"].includes(wanted) ? wanted : "normal", { updateUrl: false });
  } catch (error) {
    console.error(error);
    $("subtitle").textContent = "We couldn't load the workspace data.";
    $("queue-list").innerHTML = `<div class="load-error">Data could not be loaded. Start the project with <code>python3 -m http.server 8000</code> and open it from http://localhost:8000.</div>`;
    $("toolbar").hidden = true;
  }
}
main();

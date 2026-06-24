// OS End-of-Life Tracker — loads the baked data.json (fast) and can refresh
// live from the endoflife.date v1 API. Pure vanilla JS, no build step needed.

const API = "https://endoflife.date/api/v1";
const SOON_DAYS = 180; // a release is "ending soon" within this window
const DAY = 86_400_000;

const els = {
  grid: document.getElementById("grid"),
  stats: document.getElementById("stats"),
  search: document.getElementById("search"),
  filters: document.getElementById("status-filters"),
  updated: document.getElementById("updated"),
  refresh: document.getElementById("refresh"),
  theme: document.getElementById("theme-toggle"),
};

let DATA = []; // products
let statusFilter = "all";
let query = "";

/* ---------- date / status helpers ---------- */
const today = startOfDay(new Date());

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}
function parseDate(s) {
  if (!s) return null;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : t;
}
function fmt(s) {
  const t = parseDate(s);
  if (!t) return "—";
  return new Date(t).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
function relativeWord(s) {
  const t = parseDate(s);
  if (t == null) return "";
  const days = Math.round((t - today) / DAY);
  if (days < 0) return `${Math.abs(days) >= 365 ? Math.round(Math.abs(days) / 365) + "y" : Math.abs(days) + "d"} ago`;
  if (days < 365) return `in ${days}d`;
  return `in ${Math.round(days / 365)}y`;
}

// Status of a single release based on its end-of-life date.
function releaseStatus(r) {
  const eol = parseDate(r.eolFrom);
  const eoas = parseDate(r.eoasFrom);
  if (eol != null && eol <= today) return "eol";
  if (eol != null && eol - today <= SOON_DAYS * DAY) return "ending";
  if (eoas != null && eoas <= today) return "security"; // active support over, security continues
  return "supported";
}
const STATUS_META = {
  eol: { cls: "red", label: "EOL" },
  ending: { cls: "amber", label: "Ending soon" },
  security: { cls: "blue", label: "Security only" },
  supported: { cls: "green", label: "Supported" },
};

// Best (most current) release that still has the longest life, for the card header.
function headlineRelease(p) {
  const rels = p.releases || [];
  const ranked = [...rels].sort((a, b) => {
    const order = { supported: 3, security: 2, ending: 1, eol: 0 };
    const sa = order[releaseStatus(a)];
    const sb = order[releaseStatus(b)];
    if (sa !== sb) return sb - sa;
    return (parseDate(b.eolFrom) ?? 0) - (parseDate(a.eolFrom) ?? 0);
  });
  return ranked[0] || null;
}
// A product matches a status filter if ANY release has that status.
function productHasStatus(p, status) {
  if (status === "all") return true;
  return (p.releases || []).some((r) => {
    const s = releaseStatus(r);
    if (status === "supported") return s === "supported" || s === "security";
    return s === status;
  });
}

/* ---------- rendering ---------- */
function render() {
  const q = query.trim().toLowerCase();
  const visible = DATA.filter((p) => {
    if (!productHasStatus(p, statusFilter)) return false;
    if (!q) return true;
    const hay = [p.label, p.name, ...(p.aliases || []), ...(p.tags || [])].join(" ").toLowerCase();
    return hay.includes(q);
  });

  els.grid.setAttribute("aria-busy", "false");
  if (!visible.length) {
    els.grid.innerHTML = `<div class="empty">No operating systems match your filters.</div>`;
    return;
  }
  els.grid.innerHTML = visible.map(cardHTML).join("");
}

function cardHTML(p) {
  const head = headlineRelease(p);
  const st = head ? STATUS_META[releaseStatus(head)] : { cls: "", label: "—" };
  const icon = p.icon
    ? `<img src="${p.icon}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'fallback',textContent:'💿'}))" />`
    : `<span class="fallback">💿</span>`;
  const sub = head ? `Latest: ${esc(head.label)} · EOL ${fmt(head.eolFrom)}` : "No release data";

  return `
  <article class="card" data-name="${esc(p.name)}">
    <div class="card-head" role="button" tabindex="0">
      <span class="card-icon">${icon}</span>
      <span class="card-title">
        <h3>${esc(p.label)}</h3>
        <span class="sub">${sub}</span>
      </span>
      <span class="badge ${st.cls}">${st.label}</span>
      <span class="chev">▸</span>
    </div>
    <div class="card-body">
      <div class="table-scroll">
        <table class="rel-table">
          <thead>
            <tr>
              <th>Release</th><th>Released</th><th>Active support ends</th><th>Security / EOL</th><th>Extended</th><th>Status</th>
            </tr>
          </thead>
          <tbody>${(p.releases || []).map(rowHTML).join("")}</tbody>
        </table>
      </div>
      <div class="card-foot">
        <a href="${esc(p.html)}" target="_blank" rel="noopener">Details ↗</a>
        ${p.releasePolicy ? `<a href="${esc(p.releasePolicy)}" target="_blank" rel="noopener">Release policy ↗</a>` : ""}
      </div>
    </div>
  </article>`;
}

function rowHTML(r) {
  const st = STATUS_META[releaseStatus(r)];
  const lts = r.isLts ? `<span class="lts">LTS</span>` : "";
  return `<tr>
    <td class="rel-name">${esc(r.label || r.name)}${lts}</td>
    <td class="dim">${fmt(r.releaseDate)}</td>
    <td>${dateCell(r.eoasFrom)}</td>
    <td>${dateCell(r.eolFrom)}</td>
    <td class="dim">${r.eoesFrom ? fmt(r.eoesFrom) : "—"}</td>
    <td><span class="badge ${st.cls}">${st.label}</span></td>
  </tr>`;
}
function dateCell(s) {
  if (!s) return `<span class="dim">—</span>`;
  return `${fmt(s)} <span class="dim">(${relativeWord(s)})</span>`;
}

function renderStats() {
  let supported = 0, ending = 0, eol = 0;
  for (const p of DATA) {
    if (productHasStatus(p, "eol") && !productHasStatus(p, "supported") && !productHasStatus(p, "ending")) eol++;
    if (productHasStatus(p, "ending")) ending++;
    if (productHasStatus(p, "supported")) supported++;
  }
  els.stats.innerHTML = `
    <div class="stat"><div class="num">${DATA.length}</div><div class="lbl">OS flavours tracked</div></div>
    <div class="stat green"><div class="num">${supported}</div><div class="lbl">With supported releases</div></div>
    <div class="stat amber"><div class="num">${ending}</div><div class="lbl">Have releases ending soon</div></div>
    <div class="stat red"><div class="num">${eol}</div><div class="lbl">Fully end-of-life</div></div>`;
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ---------- data loading ---------- */
async function loadBaked() {
  try {
    const res = await fetch("data.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    DATA = json.products || [];
    els.updated.textContent = json.generatedAt ? new Date(json.generatedAt).toLocaleString() : "—";
    return true;
  } catch (err) {
    return false;
  }
}

async function loadLive() {
  els.refresh.disabled = true;
  els.refresh.textContent = "↻ Refreshing…";
  try {
    const cat = await (await fetch(`${API}/categories/os`)).json();
    const list = cat.result || [];
    const products = [];
    const queue = [...list];
    async function worker() {
      while (queue.length) {
        const p = queue.shift();
        try {
          const d = (await (await fetch(`${API}/products/${p.name}`)).json()).result;
          products.push({
            name: d.name,
            label: d.label || p.label || d.name,
            aliases: d.aliases || [],
            tags: (d.tags || []).filter((t) => t !== "os"),
            icon: d.links?.icon || null,
            html: d.links?.html || `https://endoflife.date/${d.name}`,
            releasePolicy: d.links?.releasePolicy || null,
            releases: (d.releases || []).map((r) => ({
              name: r.name, label: r.label || r.name, codename: r.codename || null,
              releaseDate: r.releaseDate || null, isLts: !!r.isLts,
              eoasFrom: r.eoasFrom || null, eolFrom: r.eolFrom || null, eoesFrom: r.eoesFrom || null,
              isMaintained: !!r.isMaintained,
            })),
          });
        } catch { /* skip one product */ }
      }
    }
    await Promise.all(Array.from({ length: 8 }, worker));
    DATA = products.sort((a, b) => a.label.localeCompare(b.label));
    els.updated.textContent = new Date().toLocaleString() + " (live)";
    renderStats();
    render();
  } catch (err) {
    alert("Live refresh failed: " + err.message);
  } finally {
    els.refresh.disabled = false;
    els.refresh.textContent = "↻ Refresh live";
  }
}

/* ---------- events ---------- */
els.search.addEventListener("input", (e) => { query = e.target.value; render(); });
els.filters.addEventListener("click", (e) => {
  const btn = e.target.closest(".chip");
  if (!btn) return;
  statusFilter = btn.dataset.status;
  els.filters.querySelectorAll(".chip").forEach((c) => c.classList.toggle("is-active", c === btn));
  render();
});
els.grid.addEventListener("click", (e) => {
  const head = e.target.closest(".card-head");
  if (head) head.parentElement.classList.toggle("open");
});
els.grid.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.classList.contains("card-head")) {
    e.preventDefault();
    e.target.parentElement.classList.toggle("open");
  }
});
els.refresh.addEventListener("click", loadLive);
els.theme.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("os-eol-theme", next); } catch {}
});

/* ---------- init ---------- */
(function initTheme() {
  try {
    const saved = localStorage.getItem("os-eol-theme");
    if (saved) document.documentElement.dataset.theme = saved;
  } catch {}
})();

(async function init() {
  const ok = await loadBaked();
  if (!ok) {
    els.grid.innerHTML = `<div class="loading">No baked data found — fetching live…</div>`;
    await loadLive();
    return;
  }
  renderStats();
  render();
})();

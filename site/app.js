"use strict";

const ICON = {
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z"/></svg>',
  external: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="m12 2.6 2.9 6 6.6.9-4.8 4.7 1.2 6.6-5.9-3.1-5.9 3.1 1.2-6.6L2.5 9.5l6.6-.9z"/></svg>',
};

const CATEGORY_COLORS = {
  online_video: "#60a5fa",
  video_app: "#2dd4bf",
  cloud_search: "#8ab4ff",
  magnet_search: "#fbbf24",
  subtitles: "#c084fc",
  player: "#38bdf8",
  subscription: "#f472b6",
  tvbox_config: "#7dd3fc",
  open_source: "#a5b4fc",
};

const SCORE_LABELS = {
  more: "资源量",
  speed: "速度",
  clean: "无广告",
  stable: "稳定",
  ease: "易用",
};

const RISK_LABELS = {
  copyright: "版权",
  safety: "安全",
  privacy: "隐私",
  payment: "付费",
};

const RISK_VALUES = {
  high: { label: "高", cls: "bad" },
  medium: { label: "中", cls: "warn" },
  low: { label: "低", cls: "ok" },
  unknown: { label: "未知", cls: "" },
};

const AVAILABILITY = {
  reachable: { label: "可访问", cls: "ok" },
  restricted: { label: "访问受限", cls: "warn" },
  unreachable: { label: "无法访问", cls: "bad" },
  unknown: { label: "未检测", cls: "" },
};

const VERIFICATION = {
  recommended: { label: "推荐", cls: "ok" },
  verified: { label: "已验证", cls: "ok" },
  pending: { label: "待验证", cls: "" },
  caution: { label: "谨慎使用", cls: "warn" },
  temporarily_unavailable: { label: "暂时不可用", cls: "bad" },
  removed: { label: "已移除", cls: "bad" },
  unknown: { label: "未知", cls: "" },
};

const state = {
  data: null,
  query: "",
  category: "all",
  availability: "all",
  featuredOnly: false,
  sort: "recommended",
};

const $ = (selector) => document.querySelector(selector);
const grid = $("#grid");
const detail = $("#detail");
const detailBody = $("#detail-body");
const emptyState = $("#empty");

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
  return date.toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" });
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return String(url || "").slice(0, 60);
  }
}

function availabilityOf(resource) {
  return AVAILABILITY[resource.availability?.status] || AVAILABILITY.unknown;
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $("#theme-toggle").innerHTML = theme === "light" ? ICON.moon : ICON.sun;
}

function initTheme() {
  let saved = null;
  try {
    saved = localStorage.getItem("zhuiju-theme");
  } catch {
    // 隐私模式下 localStorage 可能不可用
  }
  applyTheme(saved === "light" || saved === "dark" ? saved : "dark");
  $("#theme-toggle").addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    applyTheme(next);
    try {
      localStorage.setItem("zhuiju-theme", next);
    } catch {
      // 忽略存储失败
    }
  });
}

function renderStats(data) {
  const reachable = data.resources.filter((item) => item.availability?.status === "reachable").length;
  const items = [
    { value: data.resources.length, label: "收录资源" },
    { value: reachable, label: "当前可访问", cls: "ok" },
    { value: data.categories.length, label: "资源分类" },
    { value: formatDate(data.availability_generated_at || data.data_updated_at), label: "最近检测", small: true },
  ];
  $("#stats").innerHTML = items
    .map(
      (item) => `<div class="stat"><div class="stat-value${item.cls ? ` ${item.cls}` : ""}"${item.small ? ' style="font-size:19px"' : ""}>${escapeHtml(item.value)}</div><div class="stat-label">${item.label}</div></div>`,
    )
    .join("");
}

function renderFilters(data) {
  const categoryFilters = [{ id: "all", name: "全部", count: data.resources.length }, ...data.categories];
  $("#category-filters").innerHTML = categoryFilters
    .map(
      (cat) => `<button type="button" class="chip${state.category === cat.id ? " active" : ""}" data-category="${escapeHtml(cat.id)}">${escapeHtml(cat.name)}<span class="chip-count">${cat.count}</span></button>`,
    )
    .join("");

  const statusOptions = [
    { id: "all", label: "全部状态" },
    { id: "reachable", label: "可访问", dot: "ok" },
    { id: "restricted", label: "访问受限", dot: "warn" },
    { id: "unreachable", label: "无法访问", dot: "bad" },
    { id: "unknown", label: "未检测", dot: "" },
  ];
  $("#status-filters").innerHTML = statusOptions
    .map(
      (item) => `<button type="button" class="chip${state.availability === item.id ? " active" : ""}" data-availability="${item.id}">${item.dot ? `<span class="dot ${item.dot}"></span>` : ""}${item.label}</button>`,
    )
    .join("");
}

function filteredResources() {
  const query = state.query.trim().toLowerCase();
  const result = state.data.resources.filter((item) => {
    if (state.category !== "all" && item.category !== state.category) return false;
    if (state.featuredOnly && !item.featured) return false;
    const status = item.availability?.status || "unknown";
    if (state.availability !== "all" && status !== state.availability) return false;
    if (!query) return true;
    const haystack = [item.name, item.summary, item.url, item.link_url, item.category_name, ...(item.tags || [])]
      .join(" ")
      .toLowerCase();
    return haystack.includes(query);
  });

  result.sort((a, b) => {
    if (state.sort === "score") return b.score - a.score || a.name.localeCompare(b.name, "zh-CN");
    if (state.sort === "name") return a.name.localeCompare(b.name, "zh-CN");
    if (state.sort === "checked") {
      const timeA = a.availability?.checked_at || "";
      const timeB = b.availability?.checked_at || "";
      return timeB.localeCompare(timeA) || b.score - a.score;
    }
    return Number(b.featured) - Number(a.featured) || (a.featured_order || 99) - (b.featured_order || 99) || b.score - a.score;
  });

  return result;
}

function cardHtml(item) {
  const status = availabilityOf(item);
  const link = item.link_url || item.url;
  const risky = Object.entries(item.risks || {}).some(([key, value]) => key === "copyright" && value === "high");
  const tags = (item.tags || [])
    .slice(0, 3)
    .map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`)
    .join("");
  const color = CATEGORY_COLORS[item.category] || "#5eead4";

  return `<article class="card" data-id="${escapeHtml(item.id)}" style="--cat-color:${color}" tabindex="0" role="button" aria-label="查看 ${escapeHtml(item.name)} 详情">
    <div class="card-top">
      <span class="cat-badge">${escapeHtml(item.category_name)}</span>
      <span class="status-badge"><span class="dot ${status.cls}"></span>${status.label}</span>
    </div>
    <h3>${escapeHtml(item.name)}</h3>
    <div class="card-url">${escapeHtml(hostOf(item.url))}</div>
    <p class="card-summary">${escapeHtml(item.summary)}</p>
    <div class="card-tags">${tags}</div>
    <div class="card-foot">
      <span class="score">${ICON.star}${item.score.toFixed(1)}<span>综合评分</span></span>
      <span class="card-actions">
        ${risky ? '<span class="risk-flag">版权风险</span>' : ""}
        <a class="visit" href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer" aria-label="访问 ${escapeHtml(item.name)}">${ICON.external}</a>
      </span>
    </div>
  </article>`;
}

function render() {
  const list = filteredResources();
  grid.innerHTML = list.map(cardHtml).join("");
  emptyState.hidden = list.length > 0;
  $("#result-count").innerHTML = `找到 <strong>${list.length}</strong> 个资源`;
  $("#data-time").textContent = `数据更新 ${formatDate(state.data.data_updated_at)} · 检测 ${formatDate(state.data.availability_generated_at)}`;
}

function scoreRows(item) {
  return Object.entries(SCORE_LABELS)
    .map(([key, label]) => {
      const value = Number(item.scores?.[key]) || 0;
      return `<div class="score-row"><span class="label">${label}</span><span class="bar"><i style="width:${(value / 5) * 100}%"></i></span><span class="value">${value.toFixed(1)}</span></div>`;
    })
    .join("");
}

function infoItem(label, value, cls = "") {
  return `<div class="info-item"><span class="k">${escapeHtml(label)}</span><span class="v${cls ? ` ${cls}` : ""}">${escapeHtml(value || "—")}</span></div>`;
}

function openDetail(item) {
  const status = availabilityOf(item);
  const verification = VERIFICATION[item.verification?.status] || VERIFICATION.unknown;
  const risks = Object.entries(RISK_LABELS)
    .map(([key, label]) => {
      const meta = RISK_VALUES[item.risks?.[key]] || RISK_VALUES.unknown;
      return infoItem(`${label}风险`, meta.label, meta.cls);
    })
    .join("");
  const manualResult = item.manual_verification?.result === "available" ? "可访问" : item.manual_verification?.result === "pending_review" ? "待复核" : item.manual_verification?.result || "—";
  const github = item.github
    ? `${item.github.full_name} · ${item.github.stars ?? 0} stars · 更新于 ${formatDate(item.github.pushed_at)}`
    : "—";
  const notes = [item.verification?.notes, item.manual_verification?.notes, item.availability?.error]
    .filter(Boolean)
    .map((note) => `<p class="detail-note">${escapeHtml(note)}</p>`)
    .join("");
  const links = [
    `<a class="detail-link primary" href="${escapeHtml(item.link_url || item.url)}" target="_blank" rel="noopener noreferrer">直达资源 ${ICON.external.replace("<svg", '<svg style="width:14px;height:14px"')}</a>`,
    item.link_url ? `<a class="detail-link secondary" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">项目主页</a>` : "",
    item.github ? `<a class="detail-link secondary" href="https://github.com/${escapeHtml(item.github.full_name)}" target="_blank" rel="noopener noreferrer">GitHub 项目</a>` : "",
  ]
    .filter(Boolean)
    .join("");

  detailBody.innerHTML = `
    <span class="cat-badge" style="--cat-color:${CATEGORY_COLORS[item.category] || "#5eead4"}">${escapeHtml(item.category_name)}</span>
    <h2 id="detail-title">${escapeHtml(item.name)}</h2>
    <div class="detail-url">${escapeHtml(item.url)}</div>
    <p class="detail-summary">${escapeHtml(item.summary)}</p>
    <div class="card-tags">${(item.tags || []).map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("")}</div>

    <section class="detail-section">
      <h3>综合评分 ${item.score.toFixed(1)} / 5.0</h3>
      <div class="score-grid">${scoreRows(item)}</div>
    </section>

    <section class="detail-section">
      <h3>风险提示</h3>
      <div class="info-grid">${risks}</div>
    </section>

    <section class="detail-section">
      <h3>访问与检测</h3>
      <div class="info-grid">
        ${infoItem("当前状态", status.label, status.cls)}
        ${infoItem("验证状态", verification.label, verification.cls)}
        ${infoItem("人工复核", manualResult)}
        ${infoItem("HTTP 状态", item.availability?.http_status ? String(item.availability.http_status) : "—")}
        ${infoItem("响应速度", item.availability?.response_ms ? `${item.availability.response_ms} ms` : "—")}
        ${infoItem("检测时间", formatDate(item.availability?.checked_at || item.verification?.last_checked))}
        ${infoItem("需要登录", item.access?.requires_login ? "是" : "否")}
        ${infoItem("免费程度", { free: "免费", partly_free: "部分免费", unknown: "未知" }[item.access?.free_level] || "未知")}
        ${infoItem("支持地区", (item.access?.regions || []).join("、") || "—")}
        ${infoItem("支持平台", (item.platforms || []).join("、") || "—")}
        ${infoItem("收录时间", formatDate(item.added_at))}
        ${infoItem("开源信息", github)}
        ${infoItem("最终网址", item.availability?.final_url || "—")}
      </div>
      ${notes}
    </section>

    <div class="detail-links">${links}</div>
  `;
  if (typeof detail.showModal === "function") detail.showModal();
  else detail.setAttribute("open", "");
}

function bindEvents() {
  $("#search").addEventListener("input", (event) => {
    state.query = event.target.value;
    render();
  });

  $("#sort").addEventListener("change", (event) => {
    state.sort = event.target.value;
    render();
  });

  $("#category-filters").addEventListener("click", (event) => {
    const button = event.target.closest("[data-category]");
    if (!button) return;
    state.category = button.dataset.category;
    renderFilters(state.data);
    render();
  });

  $("#status-filters").addEventListener("click", (event) => {
    const button = event.target.closest("[data-availability]");
    if (!button) return;
    state.availability = button.dataset.availability;
    renderFilters(state.data);
    render();
  });

  $("#featured-only").addEventListener("change", (event) => {
    state.featuredOnly = event.target.checked;
    render();
  });

  $("#reset-filters").addEventListener("click", () => {
    state.query = "";
    state.category = "all";
    state.availability = "all";
    state.featuredOnly = false;
    $("#search").value = "";
    $("#featured-only").checked = false;
    renderFilters(state.data);
    render();
  });

  grid.addEventListener("click", (event) => {
    if (event.target.closest("a")) return;
    const card = event.target.closest("[data-id]");
    if (!card) return;
    const item = state.data.resources.find((resource) => resource.id === card.dataset.id);
    if (item) openDetail(item);
  });

  grid.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const card = event.target.closest("[data-id]");
    if (!card) return;
    event.preventDefault();
    const item = state.data.resources.find((resource) => resource.id === card.dataset.id);
    if (item) openDetail(item);
  });

  $("#detail-close").addEventListener("click", () => detail.close());
  detail.addEventListener("click", (event) => {
    if (event.target === detail) detail.close();
  });
}

async function init() {
  initTheme();
  $("#detail-close").innerHTML = ICON.close;
  try {
    const response = await fetch("./data.json", { cache: "no-cache" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    state.data = await response.json();
  } catch (error) {
    $("#result-count").textContent = "数据加载失败";
    emptyState.hidden = false;
    emptyState.querySelector("h2").textContent = "无法读取 data.json";
    emptyState.querySelector("p").textContent = "请通过本地 HTTP 服务或 GitHub Pages 打开页面，不要直接双击 HTML 文件。";
    console.error(error);
    return;
  }
  renderStats(state.data);
  renderFilters(state.data);
  bindEvents();
  render();
}

init();

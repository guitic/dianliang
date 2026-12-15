/* =========================================================
   点亮 · 光遇玩家交友社区 — 前端交互脚本
   约定：
   - 不使用任何内联事件处理器；所有交互走 data-action 事件委托。
   - 所有服务端数据插入 HTML 前一律经过 esc()，不拼接 JS 字符串。
   - 不依赖任何构建工具，直接由 /static/app.js 提供。
   ========================================================= */
(() => {
  "use strict";

  /* ==================== 常量 ==================== */
  const TAGS = ["固玩", "监护", "崽崽", "跑图搭子", "互心互火", "弹琴", "拍照", "萌新求带", "带萌新", "献祭搭子"];
  const COLORS = ["#2e6f73", "#d96f4e", "#e8a33d", "#5b5f97", "#8a7ca8", "#3f7d5c", "#b3402e", "#33586e"];
  const VIEWS = [
    { id: "plaza", name: "广场" },
    { id: "match", name: "随机遇见" },
    { id: "community", name: "社区" },
    { id: "notifications", name: "通知" },
    { id: "messages", name: "私信" },
  ];
  const EXTRA_VIEWS = ["me", "admin"];
  const TITLES = {
    plaza: "点亮 · 光遇玩家交友社区",
    match: "随机遇见 · 点亮",
    community: "社区动态 · 点亮",
    messages: "私信 · 点亮",
    notifications: "通知 · 点亮",
    admin: "管理后台 · 点亮",
    me: "我的 · 点亮",
  };
  const DRAFT_KEY = "dianliang:draft";
  const THEME_KEY = "dianliang:theme";
  const CHAT_POLL_MS = 6000;
  const NOTIF_WORDS = { like: "赞了你的动态", comment: "评论了你的动态", follow: "关注了你" };

  const NAV_ICONS = {
    plaza: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3 2.8-4.5 5.5-4.5S13.9 16 14.5 19"/><circle cx="17" cy="9" r="2.6"/><path d="M16.5 14.6c2.2.2 3.6 1.6 4 4.4"/></svg>',
    match: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c1.6 1.9 2.4 3.3 2.4 4.6a2.4 2.4 0 1 1-4.8 0C9.6 6.3 10.4 4.9 12 3Z"/><path d="M9 13.5h6V21H9z"/></svg>',
    community: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H9l-5 4.5Z"/></svg>',
    notifications: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 3h-15Z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/></svg>',
    messages: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m4 7 8 6 8-6"/></svg>',
  };
  const ICONS = {
    heart: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.3S4.8 15.7 4.8 10.6A4.1 4.1 0 0 1 12 8a4.1 4.1 0 0 1 7.2 2.6c0 5.1-7.2 9.7-7.2 9.7Z"/></svg>',
    comment: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 5.5A1.5 1.5 0 0 1 6 4h12a1.5 1.5 0 0 1 1.5 1.5v8.6A1.5 1.5 0 0 1 18 15.6H9.2L4.5 19.6Z"/></svg>',
    mail: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="m4.5 7.5 7.5 5.6 7.5-5.6"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14.5 5.5-6.5 6.5 6.5 6.5"/></svg>',
    eye: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c6 0 9.5 6 9.5 6a16 16 0 0 1-3.2 3.9M6.4 6.7A15.6 15.6 0 0 0 2.5 12S6 18 12 18c1.4 0 2.7-.3 3.9-.8"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
    candle: '<svg viewBox="0 0 64 64" width="54" height="54" fill="none" aria-hidden="true"><path d="M32 8c4 6 6 9.5 6 13.5a6 6 0 1 1-12 0C26 17.5 28 14 32 8Z" fill="#e8a33d"/><rect x="22" y="30" width="20" height="24" rx="6" fill="#2e6f73"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.2 8.2 0 0 1 9.5 4a8.4 8.4 0 1 0 10.5 10.5Z"/></svg>',
    auto: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="8.2"/><path d="M12 3.8a8.2 8.2 0 0 1 0 16.4Z" fill="currentColor" stroke="none"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.6"/><path d="M5 20c.7-3.4 3.4-5 7-5s6.3 1.6 7 5"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 3h-15Z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/></svg>',
  };
  const NOTIF_ICONS = { like: ICONS.heart, comment: ICONS.comment, follow: ICONS.user };

  /* ==================== 状态 ==================== */
  const state = {
    me: null,
    unread: 0,
    notifUnread: 0,
    curView: "plaza",
    // 广场
    filterTag: "",
    filterQ: "",
    cardOffset: 0,
    cardsLoading: false,
    cardsSeq: 0,
    // 社区
    postQ: "",
    postBefore: 0,
    postsLoading: false,
    postsSeq: 0,
    draft: { content: "", image: "" },
    // 随机遇见
    matchedIds: [],
    matchedUsers: [],
    matching: false,
    // 私信
    chatWith: null,
    chatWithName: "",
    chatPoll: null,
    // 资料表单
    pickedTags: new Set(),
    pickedColor: COLORS[0],
    pickedAvatarImage: "",
    // 登录 / 注册
    authMode: "login",
    authUsername: "",
    captchaToken: "",
    // 新用户引导
    onboardingDismissed: false,
  };

  /* ==================== 基础工具 ==================== */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const ESC_MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ESC_MAP[ch]);

  const pad2 = (n) => String(n).padStart(2, "0");
  const fmtDateTime = (ts) => {
    const d = new Date(Number(ts) * 1000);
    if (Number.isNaN(d.getTime())) return "";
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  };
  const fmtClock = (ts) => {
    const d = new Date(Number(ts) * 1000);
    return Number.isNaN(d.getTime()) ? "" : `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  };
  function timeAgo(ts) {
    const diff = Math.max(0, Math.floor(Date.now() / 1000 - Number(ts)));
    if (diff < 60) return "刚刚";
    if (diff < 3600) return Math.floor(diff / 60) + " 分钟前";
    if (diff < 86400) return Math.floor(diff / 3600) + " 小时前";
    if (diff < 86400 * 30) return Math.floor(diff / 86400) + " 天前";
    return fmtDateTime(ts).slice(0, 10);
  }

  const safeColor = (c) => (/^#[0-9a-fA-F]{6}$/.test(String(c || "")) ? c : COLORS[0]);
  const safeImage = (src) => (typeof src === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(src) ? src : "");

  function debounce(fn, wait) {
    let timer = null;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), wait);
    };
  }

  /* ==================== 轻提示 ==================== */
  let toastTimer = null;
  function toast(message, type = "ok") {
    const el = $("#toast");
    if (!el) return;
    el.textContent = message;
    el.className = "toast on " + (type === "err" ? "toast-err" : "toast-ok");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("on"), 2800);
  }

  /* 表单报错统一：红字出现在出错的输入框下面，框边变红 */
  function clearFieldErrors(form) {
    form.querySelectorAll(".field-error").forEach((el) => el.remove());
    form.querySelectorAll("input, textarea").forEach((el) => {
      el.removeAttribute("aria-invalid");
      el.removeAttribute("aria-describedby");
    });
  }
  function fieldError(form, input, msg) {
    clearFieldErrors(form);
    if (!input) { toast(msg, "err"); return; }
    const err = document.createElement("p");
    err.className = "field-error";
    err.setAttribute("role", "alert");
    err.id = input.id + "-error";
    err.textContent = msg;
    const wrap = input.closest ? input.closest(".pw-field, .captcha-row") : null;
    (wrap || input).after(err);
    if (input.setAttribute) {
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", err.id);
    }
    if (input.focus) input.focus({ preventScroll: true });
    input.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  /* ==================== 主题（跟随系统 / 晨光 / 夜航） ==================== */
  const THEME_COLOR = { light: "#f6f1e7", dark: "#111a20" };
  const THEME_PREFS = ["system", "light", "dark"];
  const THEME_NAMES = { system: "跟随系统", light: "晨光", dark: "夜航" };
  const systemDark = () => !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  let themePref = "system";

  function readThemePref() {
    let saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch { /* 隐私模式忽略 */ }
    return THEME_PREFS.includes(saved) ? saved : "system";
  }
  const resolvedTheme = (pref = themePref) => (pref === "dark" || (pref === "system" && systemDark()) ? "dark" : "light");

  function paintTheme(theme) {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", THEME_COLOR[theme]);
    syncThemeButton();
  }

  function applyTheme(pref, persist = true) {
    themePref = THEME_PREFS.includes(pref) ? pref : "system";
    paintTheme(resolvedTheme());
    if (persist) {
      try { localStorage.setItem(THEME_KEY, themePref); } catch { /* 隐私模式忽略 */ }
    }
  }

  function syncThemeButton() {
    const btn = $("#themeBtn");
    if (!btn) return;
    const resolved = resolvedTheme();
    btn.innerHTML = themePref === "system" ? ICONS.auto : (resolved === "dark" ? ICONS.moon : ICONS.sun);
    const label = `外观主题：${THEME_NAMES[themePref]}`;
    btn.setAttribute("aria-label", label);
    btn.setAttribute("title", label + "（点击选择）");
    btn.setAttribute("aria-haspopup", "true");
    if (!btn.hasAttribute("aria-expanded")) btn.setAttribute("aria-expanded", "false");
  }

  function themeMenuHtml() {
    return `<div class="theme-menu" id="themeMenu" role="group" aria-label="选择外观主题">
      ${THEME_PREFS.map((p) => {
        const on = themePref === p;
        const icon = p === "system" ? ICONS.auto : (p === "dark" ? ICONS.moon : ICONS.sun);
        const sub = p === "system" ? `<small>随设备外观自动切换</small>` : "";
        return `<button type="button" class="theme-opt ${on ? "on" : ""}" data-action="set-theme" data-pref="${p}" aria-pressed="${on}">
          <span class="theme-opt-icon" aria-hidden="true">${icon}</span>
          <span class="theme-opt-text"><b>${THEME_NAMES[p]}</b>${sub}</span>
          ${on ? `<span class="theme-check" aria-hidden="true">${ICONS.check}</span>` : ""}
        </button>`;
      }).join("")}
    </div>`;
  }

  function closeThemeMenu(refocus = false) {
    const menu = $("#themeMenu");
    if (!menu) return;
    menu.remove();
    const btn = $("#themeBtn");
    if (btn) {
      btn.setAttribute("aria-expanded", "false");
      if (refocus) btn.focus({ preventScroll: true });
    }
  }

  function toggleThemeMenu() {
    const btn = $("#themeBtn");
    const host = $("#topActions");
    if (!btn || !host) return;
    if ($("#themeMenu")) {
      closeThemeMenu(true);
      return;
    }
    btn.setAttribute("aria-expanded", "true");
    host.insertAdjacentHTML("beforeend", themeMenuHtml());
    const current = host.querySelector("#themeMenu .theme-opt.on") || host.querySelector("#themeMenu .theme-opt");
    if (current) current.focus({ preventScroll: true });
  }

  function setThemePref(pref) {
    if (!THEME_PREFS.includes(pref)) return;
    applyTheme(pref);
    closeThemeMenu(true);
    toast(`外观主题：${THEME_NAMES[pref]}`);
  }

  function initTheme() {
    themePref = readThemePref();
    paintTheme(resolvedTheme());
    if (window.matchMedia) {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      const onChange = () => { if (themePref === "system") paintTheme(resolvedTheme()); };
      if (mq.addEventListener) mq.addEventListener("change", onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
  }

  /* ==================== API 层 ==================== */
  class ApiError extends Error {
    constructor(message, status) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  }
  const STATUS_TEXT = {
    400: "请求有误，检查一下再试",
    401: "请先登录",
    403: "没有权限进行这个操作",
    404: "内容不存在或已被删除",
    429: "操作太频繁，歇一会儿再试",
    500: "服务器开小差了，稍后再试",
  };
  async function api(path, opts = {}) {
    let res;
    try {
      res = await fetch(path, { credentials: "same-origin", headers: { "Content-Type": "application/json" }, ...opts });
    } catch {
      throw new ApiError("网络开小差了，检查网络后再试一次", 0);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && state.me) handleSessionExpired();
      const msg = (data && typeof data.error === "string" && data.error) || STATUS_TEXT[res.status] || "出错了，再试一次";
      throw new ApiError(msg, res.status);
    }
    return data;
  }
  const post = (path, body) => api(path, { method: "POST", body: JSON.stringify(body || {}) });

  function handleSessionExpired() {
    state.me = null;
    state.unread = 0;
    state.notifUnread = 0;
    state.chatWith = null;
    stopChatPoll();
    closeAllModals();
    renderNav();
    renderTopActions();
    ensureComposer(true);
    toast("登录已过期，请重新登录", "err");
    if (state.curView === "me") renderMe();
    else if (state.curView === "messages" || state.curView === "notifications") show("me");
  }

  /* ==================== 弹窗栈（焦点管理 / ESC / 滚动锁定） ==================== */
  const modalStack = [];

  function pushModal({ html, className = "", labelledBy = "", dismissible = true, onClose = null }) {
    const layer = document.createElement("div");
    layer.className = "modal-layer";
    layer.innerHTML =
      '<div class="modal-backdrop" data-modal-backdrop></div>' +
      `<div class="modal ${className}" role="dialog" aria-modal="true"` +
      (labelledBy ? ` aria-labelledby="${labelledBy}"` : "") +
      ` tabindex="-1">${html}</div>`;
    const dialog = layer.querySelector(".modal");
    const entry = { layer, dialog, dismissible, onClose, prevFocus: document.activeElement };
    modalStack.push(entry);
    $("#modalRoot").appendChild(layer);
    document.body.classList.add("modal-open");
    requestAnimationFrame(() => layer.classList.add("in"));
    const target = dialog.querySelector("[autofocus]") ||
      dialog.querySelector('input:not([type="hidden"]):not([type="file"]), textarea, select, button:not([disabled])') || dialog;
    if (target && typeof target.focus === "function") target.focus({ preventScroll: true });
    return entry;
  }

  function popModal(entry) {
    const target = entry || modalStack[modalStack.length - 1];
    if (!target) return;
    const idx = modalStack.indexOf(target);
    if (idx === -1) return;
    modalStack.splice(idx, 1);
    target.layer.remove();
    if (!modalStack.length) document.body.classList.remove("modal-open");
    if (target.prevFocus && document.contains(target.prevFocus) && typeof target.prevFocus.focus === "function") {
      target.prevFocus.focus({ preventScroll: true });
    }
    if (typeof target.onClose === "function") target.onClose();
  }

  function closeAllModals() {
    while (modalStack.length) popModal(modalStack[modalStack.length - 1]);
  }

  function closeTopModal() {
    const top = modalStack[modalStack.length - 1];
    if (top && top.dismissible) popModal(top);
  }

  const modalLayerOf = (node) => {
    const layer = node.closest(".modal-layer");
    return layer ? modalStack.find((m) => m.layer === layer) || null : null;
  };

  function trapFocus(event) {
    const top = modalStack[modalStack.length - 1];
    if (!top) return;
    const focusables = $$('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', top.dialog)
      .filter((el) => el.offsetParent !== null);
    if (!focusables.length) {
      event.preventDefault();
      top.dialog.focus();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === top.dialog)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function confirmDialog({ title, message, confirmText = "确定", cancelText = "取消", danger = false }) {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        popModal(entry);
        resolve(value);
      };
      const entry = pushModal({
        className: "modal-confirm",
        labelledBy: "confirmTitle",
        html: `<div class="modal-pad">
          <h2 id="confirmTitle" class="modal-title">${esc(title)}</h2>
          <p class="modal-text">${esc(message)}</p>
          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" data-confirm="no">${esc(cancelText)}</button>
            <button type="button" class="btn ${danger ? "btn-danger" : "btn-primary"}" data-confirm="yes">${esc(confirmText)}</button>
          </div>
        </div>`,
        onClose: () => {
          if (!settled) {
            settled = true;
            resolve(false);
          }
        },
      });
      const no = entry.dialog.querySelector('[data-confirm="no"]');
      const yes = entry.dialog.querySelector('[data-confirm="yes"]');
      no.addEventListener("click", () => finish(false));
      yes.addEventListener("click", () => finish(true));
      no.focus({ preventScroll: true });
    });
  }

  /* ==================== 通用渲染片段 ==================== */
  function avatarHtml(user, cls = "") {
    const img = safeImage(user.avatar_image);
    if (img) return `<span class="avatar ${cls}"><img src="${esc(img)}" alt="" loading="lazy"></span>`;
    const initial = esc((String(user.nickname || "?").trim().charAt(0)) || "?");
    return `<span class="avatar ${cls}" style="background:${safeColor(user.avatar_color)}" aria-hidden="true">${initial}</span>`;
  }

  function metaLine(user) {
    const parts = [`${Number(user.wings) || 0} 翼`];
    if (user.online_time) parts.push(esc(user.online_time));
    return parts.join(" · ");
  }

  function tagHtml(user) {
    const tags = Array.isArray(user.tags) ? user.tags : [];
    if (!tags.length) return "";
    return `<div class="tags">${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>`;
  }

  function emptyState(title, text = "", cta = null) {
    let btn = "";
    if (cta) {
      const attrs = [`data-action="${esc(cta.action)}"`];
      if (cta.id) attrs.push(`data-id="${esc(cta.id)}"`);
      if (cta.view) attrs.push(`data-view="${esc(cta.view)}"`);
      btn = `<button type="button" class="btn btn-primary" ${attrs.join(" ")}>${esc(cta.label)}</button>`;
    }
    return `<div class="empty">
      <div class="empty-art" aria-hidden="true">${ICONS.candle}</div>
      <div class="big">${esc(title)}</div>
      ${text ? `<p>${esc(text)}</p>` : ""}${btn}
    </div>`;
  }

  const skeletonCards = (n = 6) => Array.from({ length: n }, () => `
    <div class="card skeleton-card" aria-hidden="true">
      <div class="sk-row"><div class="sk sk-avatar"></div>
        <div class="sk-lines"><div class="sk sk-line w60"></div><div class="sk sk-line w40"></div></div></div>
      <div class="sk sk-line w80"></div><div class="sk sk-line"></div><div class="sk sk-block"></div>
    </div>`).join("");

  const skeletonPosts = (n = 3) => Array.from({ length: n }, () => `
    <div class="post skeleton-post" aria-hidden="true">
      <div class="sk-row"><div class="sk sk-avatar"></div>
        <div class="sk-lines"><div class="sk sk-line w40"></div><div class="sk sk-line w60"></div></div></div>
      <div class="sk sk-line w80"></div><div class="sk sk-line"></div><div class="sk sk-block tall"></div>
    </div>`).join("");

  const skeletonList = (n = 4) => Array.from({ length: n }, () => `
    <div class="post skeleton-post" aria-hidden="true" style="display:flex;gap:12px;align-items:center">
      <div class="sk sk-avatar"></div>
      <div class="sk-lines"><div class="sk sk-line w60"></div><div class="sk sk-line w40"></div></div>
    </div>`).join("");

  function setBusy(btn, busy, busyText) {
    if (!btn) return;
    if (busy) {
      if (btn.dataset.label === undefined) btn.dataset.label = btn.textContent;
      btn.disabled = true;
      btn.classList.add("is-loading");
      if (busyText) btn.textContent = busyText;
    } else {
      btn.disabled = false;
      btn.classList.remove("is-loading");
      if (btn.dataset.label !== undefined) {
        btn.textContent = btn.dataset.label;
        delete btn.dataset.label;
      }
    }
  }

  async function withBusy(btn, fn) {
    if (btn && btn.dataset.busy === "1") return undefined;
    if (btn) {
      btn.dataset.busy = "1";
      btn.setAttribute("aria-busy", "true");
    }
    try {
      return await fn();
    } finally {
      if (btn) {
        delete btn.dataset.busy;
        btn.removeAttribute("aria-busy");
      }
    }
  }

  function needLogin() {
    toast("先登录一下，再继续操作", "err");
    if (state.curView !== "me") show("me");
    else {
      const input = $("#a-username");
      if (input) input.focus();
    }
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch { /* 降级到 execCommand */ }
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }

  async function copyCode(btn) {
    const code = btn && btn.dataset ? (btn.dataset.code || "") : "";
    const ok = await copyText(String(code));
    toast(ok ? "好友码已复制，去游戏里加吧" : "复制失败，长按手动复制：" + code, ok ? "ok" : "err");
    if (!ok || !btn || !btn.querySelector) return;
    const label = btn.querySelector(".copy-label");
    if (!label) return;
    if (btn.dataset.label === undefined) btn.dataset.label = label.textContent;
    label.textContent = "已复制";
    btn.classList.add("copied");
    clearTimeout(btn._copyTimer);
    btn._copyTimer = setTimeout(() => {
      label.textContent = btn.dataset.label || "复制好友码";
      delete btn.dataset.label;
      btn.classList.remove("copied");
    }, 1600);
  }

  function resizeImage(file, max, cb) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fffdf7";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      try {
        cb(canvas.toDataURL("image/jpeg", 0.82));
      } catch {
        toast("图片处理失败，换一张试试", "err");
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      toast("图片读不了，换一张试试", "err");
    };
    img.src = url;
  }

  /* ==================== 导航 ==================== */
  const isKnownView = (view) => VIEWS.some((v) => v.id === view) || EXTRA_VIEWS.includes(view);

  function badgeHtml(view) {
    if (view === "messages" && state.unread) {
      const n = state.unread > 99 ? "99+" : String(state.unread);
      return `<span class="badge" aria-label="${state.unread} 条未读私信">${n}</span>`;
    }
    if (view === "notifications" && state.notifUnread) {
      const n = state.notifUnread > 99 ? "99+" : String(state.notifUnread);
      return `<span class="badge" aria-label="${state.notifUnread} 条未读通知">${n}</span>`;
    }
    return "";
  }

  function renderNav() {
    const top = $("#topNav");
    const bottom = $("#bottomNav");
    if (!top || !bottom) return;
    top.innerHTML = VIEWS.map((v) =>
      `<button type="button" class="nav-item ${state.curView === v.id ? "on" : ""}" data-action="nav" data-view="${v.id}"${state.curView === v.id ? ' aria-current="page"' : ""}>${esc(v.name)}${badgeHtml(v.id)}</button>`
    ).join("");
    bottom.innerHTML = VIEWS.map((v) =>
      `<button type="button" class="bnav-item ${state.curView === v.id ? "on" : ""}" data-action="nav" data-view="${v.id}"${state.curView === v.id ? ' aria-current="page"' : ""}>${NAV_ICONS[v.id]}<span>${esc(v.name)}</span>${badgeHtml(v.id)}</button>`
    ).join("");
  }

  function renderTopActions() {
    const box = $("#topActions");
    if (!box) return;
    const themeBtn = '<button type="button" class="icon-btn" id="themeBtn" data-action="toggle-theme"></button>';
    if (state.me) {
      box.innerHTML = `${themeBtn}<button type="button" class="avatar-btn ${state.curView === "me" ? "on" : ""}" data-action="nav" data-view="me" aria-label="我的主页" title="我的">${avatarHtml(state.me, "sm")}</button>`;
    } else {
      box.innerHTML = `${themeBtn}<button type="button" class="btn btn-primary btn-small" data-action="nav" data-view="me">登录 / 注册</button>`;
    }
    syncThemeButton();
  }

  function show(view, { scroll = true, updateHash = true } = {}) {
    if (!isKnownView(view)) view = "plaza";
    const changed = state.curView !== view;
    if (changed) {
      closeCardMenus();
      if (state.curView === "messages") {
        stopChatPoll();
        state.chatWith = null;
      }
    }
    state.curView = view;
    // 切视图时顺手刷新未读数，让红点不必等下一次轮询
    if (state.me && view !== "notifications") refreshMe();
    $$(".view").forEach((el) => el.classList.toggle("on", el.dataset.view === view));
    const hero = $("#hero");
    if (hero) hero.hidden = view !== "plaza";
    renderNav();
    renderTopActions();
    document.title = TITLES[view] || TITLES.plaza;
    if (updateHash && location.hash !== "#" + view) history.pushState(null, "", "#" + view);
    if (scroll) window.scrollTo({ top: 0, behavior: "smooth" });

    switch (view) {
      case "plaza": loadCards(); break;
      case "community": loadPosts(); break;
      case "messages": loadConversations(); break;
      case "notifications": loadNotifications(); break;
      case "admin": renderAdmin(); break;
      case "me": renderMe(); break;
      default: break;
    }
  }

  function scrollToPlaza() {
    show("plaza", { scroll: false });
    const section = $("#view-plaza");
    if (section) section.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ==================== 广场 ==================== */
  function renderFilterChips() {
    const box = $("#tagChips");
    if (!box) return;
    const label = state.filterTag || "全部";
    box.innerHTML = `<button type="button" class="chip chip-filter ${state.filterTag ? "on" : ""}" data-action="open-tag-filter" aria-haspopup="dialog">标签：${esc(label)}<span class="chip-caret" aria-hidden="true">▾</span></button>`;
  }

  function syncFilterChips() {
    renderFilterChips();
  }

  function openTagFilter() {
    const all = [{ tag: "", label: "全部" }].concat(TAGS.map((t) => ({ tag: t, label: t })));
    const entry = pushModal({
      className: "modal-form modal-tags",
      labelledBy: "tagFilterTitle",
      html: `<button type="button" class="modal-x" data-action="modal-close" aria-label="关闭">${ICONS.close}</button>
      <div class="modal-pad">
        <h2 id="tagFilterTitle" class="modal-title">选择标签</h2>
        <div class="tag-pick tag-pick-modal" role="group" aria-label="按标签筛选">
          ${all.map(({ tag, label }) => {
            const on = state.filterTag === tag;
            return `<button type="button" class="chip ${on ? "on" : ""}" data-action="filter-tag" data-tag="${esc(tag)}" aria-pressed="${on}">${esc(label)}</button>`;
          }).join("")}
        </div>
      </div>`,
    });
    entry.kind = "tag-filter";
  }

  function cardHtml(user, extra = "") {
    const isMe = !!user.is_me;
    const id = Number(user.id);
    const menu = isMe ? "" : `
      <button type="button" class="card-menu-btn" data-action="toggle-menu" data-id="${id}" aria-label="更多操作" aria-haspopup="menu" aria-expanded="false">···</button>
      <div class="card-menu" role="menu" hidden>
        <button type="button" role="menuitem" data-action="open-profile" data-id="${id}">看主页</button>
        <button type="button" role="menuitem" class="danger" data-action="report-user" data-id="${id}">举报</button>
      </div>`;
    const followBtn = isMe ? "" : `<button type="button" class="btn ${user.is_following ? "btn-ghost" : "btn-primary"} btn-small" data-action="follow" data-id="${id}" aria-pressed="${!!user.is_following}">${user.is_following ? "已关注" : "关注"}</button>`;
    const dmBtn = isMe ? "" : `<button type="button" class="btn btn-ghost btn-small" data-action="open-chat" data-id="${id}" data-name="${esc(user.nickname)}">私信</button>`;
    const code = user.friend_code
      ? `<div class="code-row"><code title="${esc(user.friend_code)}">${esc(user.friend_code)}</code>
          <button type="button" class="btn btn-amber btn-small copy-btn" data-action="copy-code" data-code="${esc(user.friend_code)}"><span class="copy-label">复制好友码</span></button></div>`
      : "";
    const openAttrs = isMe
      ? 'class="card card-static"'
      : `class="card" data-action="open-profile" data-id="${id}"`;
    return `<article ${openAttrs}>
      ${menu}
      <div class="card-top">
        <button type="button" class="author-btn" data-action="open-profile" data-id="${id}" aria-label="查看 ${esc(user.nickname)} 的主页"${isMe ? ' tabindex="-1"' : ""}>${avatarHtml(user)}</button>
        <div class="card-id">
          <h3 class="card-name"><button type="button" class="author-name" data-action="open-profile" data-id="${id}"${isMe ? ' tabindex="-1"' : ""}>${esc(user.nickname)}</button>${isMe ? ' <span class="hint">（我）</span>' : ""}</h3>
          <div class="card-meta">${metaLine(user)}</div>
        </div>
      </div>
      ${tagHtml(user)}
      <p class="intro">${esc(user.intro) || "这位旅人还没写介绍。"}</p>
      ${code}
      <div class="card-actions">${followBtn}${dmBtn}${extra}</div>
    </article>`;
  }

  function toggleCardMenu(btn) {
    const card = btn.closest(".card");
    const menu = card && card.querySelector(".card-menu");
    if (!menu) return;
    const willOpen = menu.hidden;
    closeCardMenus();
    if (willOpen) {
      menu.hidden = false;
      btn.setAttribute("aria-expanded", "true");
    }
  }

  function closeCardMenus() {
    $$(".card-menu").forEach((menu) => {
      if (menu.hidden) return;
      menu.hidden = true;
      const card = menu.closest(".card");
      const btn = card && card.querySelector(".card-menu-btn");
      if (btn) btn.setAttribute("aria-expanded", "false");
    });
  }

  async function loadCards(more = false) {
    if (more && state.cardsLoading) return;
    const seq = ++state.cardsSeq;
    state.cardsLoading = true;
    const grid = $("#cardGrid");
    const moreBox = $("#cardMore");
    if (!grid) return;
    if (!more) {
      state.cardOffset = 0;
      grid.setAttribute("aria-busy", "true");
      grid.innerHTML = skeletonCards(6);
      moreBox.innerHTML = "";
    } else {
      moreBox.innerHTML = '<button type="button" class="btn btn-ghost load-more" disabled><span class="spinner" aria-hidden="true"></span>加载中…</button>';
    }
    const params = new URLSearchParams({ tag: state.filterTag, q: state.filterQ, offset: String(state.cardOffset) });
    try {
      const { cards, has_more } = await api("/api/cards?" + params.toString());
      if (seq !== state.cardsSeq) return;
      const list = Array.isArray(cards) ? cards : [];
      const html = list.map((u) => cardHtml(u)).join("");
      if (more) {
        grid.insertAdjacentHTML("beforeend", html);
      } else if (list.length) {
        grid.innerHTML = html;
      } else {
        const hasFilter = state.filterTag || state.filterQ;
        const q = state.filterQ.trim();
        grid.innerHTML = emptyState(
          hasFilter ? (q ? `没有找到“${q}”` : "没有符合条件的旅人") : "这里还很安静",
          hasFilter ? "换个标签或关键词看看，或者清除筛选看看全部旅人。" : "注册成为第一个发卡的人吧。",
          hasFilter ? { label: "清除筛选", action: "clear-filters" } : { label: "去发交友卡", action: "nav", view: "me" }
        );
      }
      state.cardOffset += list.length;
      moreBox.innerHTML = has_more
        ? '<button type="button" class="btn btn-ghost load-more" data-action="load-more-cards">加载更多旅人</button>'
        : "";
    } catch (e) {
      if (seq !== state.cardsSeq) return;
      if (more) moreBox.innerHTML = "";
      else grid.innerHTML = emptyState("加载失败", e.message, { label: "重新加载", action: "retry-cards" });
      toast(e.message, "err");
    } finally {
      if (seq === state.cardsSeq) {
        state.cardsLoading = false;
        grid.removeAttribute("aria-busy");
      }
    }
  }

  function clearFilters() {
    state.filterTag = "";
    state.filterQ = "";
    const input = $("#cardSearch");
    if (input) input.value = "";
    const clearBtn = $("#cardSearchClear");
    if (clearBtn) clearBtn.hidden = true;
    syncFilterChips();
    loadCards();
  }

  const debouncedLoadCards = debounce(() => loadCards(), 320);
  const debouncedLoadPosts = debounce(() => loadPosts(), 320);

  /* ==================== 随机遇见 ==================== */
  function matchHistoryHtml() {
    if (!state.matchedUsers.length) return "";
    return `<div class="match-history">
      <span class="hint">今晚遇见过的旅人</span>
      <div class="history-row">${state.matchedUsers.map((u) =>
        `<button type="button" class="history-chip" data-action="open-profile" data-id="${Number(u.id)}">${avatarHtml(u, "xs")}<span>${esc(u.nickname)}</span></button>`
      ).join("")}</div>
    </div>`;
  }

  function setMatchCaption(text) {
    const el = $("#matchCaption");
    if (el) el.textContent = text;
  }

  async function doMatch() {
    if (!state.me) return needLogin();
    if (state.matching) return;
    state.matching = true;
    const btn = $("#matchBtn");
    const result = $("#matchResult");
    const label = btn ? btn.querySelector(".candle-label") : null;
    const prevLabel = label ? label.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.classList.add("small", "is-loading");
      btn.setAttribute("aria-busy", "true");
    }
    if (label) label.textContent = "点亮中…";
    try {
      const { user, message, pool } = await api("/api/match?exclude=" + state.matchedIds.join(","));
      if (!result) return;
      if (!user) {
        state.matchedIds = [];
        result.innerHTML = emptyState("蜡烛的光里暂时没人", message || "晚点再来点亮蜡烛吧", { label: "重新点亮", action: "match" });
        setMatchCaption("今晚的旅人都遇见过了，明天再来吧");
      } else {
        state.matchedIds.push(user.id);
        state.matchedUsers.push(user);
        result.innerHTML = `<div class="match-result">${cardHtml(user, '<button type="button" class="btn btn-amber btn-small" data-action="match">再遇一个</button>')}</div>`;
        const rest = Number(pool);
        setMatchCaption(Number.isFinite(rest) && rest > 0 ? `光里还有 ${rest} 位旅人，继续点亮看看` : "这一圈都遇见过了，明天再来吧");
      }
      const history = $("#matchHistory");
      if (history) history.innerHTML = matchHistoryHtml();
    } catch (e) {
      toast(e.message, "err");
    } finally {
      state.matching = false;
      if (btn) {
        btn.disabled = false;
        btn.classList.remove("is-loading");
        btn.removeAttribute("aria-busy");
      }
      if (label) label.textContent = prevLabel || "点亮蜡烛";
    }
  }

  /* ==================== 社区动态 ==================== */
  function loadDraft() {
    try {
      state.draft.content = localStorage.getItem(DRAFT_KEY) || "";
    } catch {
      state.draft.content = "";
    }
  }

  const saveDraft = debounce(() => {
    try {
      if (state.draft.content) localStorage.setItem(DRAFT_KEY, state.draft.content);
      else localStorage.removeItem(DRAFT_KEY);
    } catch { /* 隐私模式等场景忽略 */ }
  }, 400);

  function autoGrow(el) {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(Math.max(el.scrollHeight, 48), 220) + "px";
  }

  function postImagePreviewHtml() {
    const img = safeImage(state.draft.image);
    if (!img) return "";
    return `<div class="img-preview"><img src="${esc(img)}" alt="待发布图片预览">
      <button type="button" class="img-remove" data-action="remove-post-image" aria-label="移除图片">移除</button></div>`;
  }

  function ensureComposer(force = false) {
    const box = $("#composer");
    if (!box) return;
    const key = state.me ? "u" + state.me.id : "guest";
    if (!force && box.dataset.key === key) return;
    box.dataset.key = key;
    if (!state.me) {
      box.innerHTML = '<div class="safety">登录后就能发动态、评论和私信。<button type="button" class="btn btn-primary btn-small" data-action="nav" data-view="me">去登录</button></div>';
      return;
    }
    const hasContent = state.draft.content.length > 0 || !!state.draft.image;
    box.innerHTML = `
      <form class="composer ${hasContent ? "open" : ""}" id="composerForm" data-form="post">
        <label class="sr-only" for="postInput">写动态</label>
        <textarea id="postInput" maxlength="500" rows="1" placeholder="写点什么…比如今晚几点跑图、缺几个搭子" enterkeyhint="enter">${esc(state.draft.content)}</textarea>
        <div id="postImgPreview">${postImagePreviewHtml()}</div>
        <div class="composer-row">
          <span class="hint composer-hint">不要留手机号，只留游戏好友码</span>
          <span class="counter" id="postCounter">${state.draft.content.length}/500</span>
          <label class="btn btn-ghost btn-small attach-btn">加图片
            <input type="file" id="postImageInput" accept="image/*" hidden>
          </label>
          <button type="submit" class="btn btn-primary btn-small" id="postSubmit">发动态</button>
        </div>
      </form>`;
    const input = $("#postInput");
    autoGrow(input);
  }

  function updateComposerState(el) {
    const form = el.closest(".composer");
    if (form) form.classList.toggle("open", el.value.length > 0 || !!state.draft.image);
    const counter = $("#postCounter");
    if (counter) counter.textContent = `${el.value.length}/500`;
    autoGrow(el);
    saveDraft();
  }

  function pickPostImage(input) {
    const file = input.files && input.files[0];
    input.value = "";
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      toast("只能选图片文件", "err");
      return;
    }
    resizeImage(file, 900, (data) => {
      state.draft.image = data;
      const preview = $("#postImgPreview");
      if (preview) preview.innerHTML = postImagePreviewHtml();
      const form = $("#composerForm");
      if (form) form.classList.add("open");
    });
  }

  function removePostImage() {
    state.draft.image = "";
    const preview = $("#postImgPreview");
    if (preview) preview.innerHTML = "";
    const form = $("#composerForm");
    const input = $("#postInput");
    if (form) form.classList.toggle("open", !!(input && input.value.length > 0));
  }

  async function sendPost(form) {
    const input = form.querySelector("#postInput");
    const btn = form.querySelector("#postSubmit");
    const content = input.value.trim();
    if (!content && !state.draft.image) {
      toast("写点什么再发", "err");
      input.focus();
      return;
    }
    if (btn.disabled) return;
    setBusy(btn, true, "发布中…");
    try {
      await post("/api/posts", { content, image: state.draft.image });
      state.draft = { content: "", image: "" };
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      ensureComposer(true);
      toast("动态已发布");
      await loadPosts();
      loadStats();
    } catch (e) {
      toast(e.message, "err");
      setBusy(btn, false);
    }
  }

  function postHtml(p) {
    const author = p.author || {};
    const img = safeImage(p.image);
    const liked = !!p.liked;
    const authorId = Number(author.id);
    const postId = Number(p.id);
    return `<article class="post" data-post-id="${postId}">
      <header class="post-head">
        <button type="button" class="author-btn" data-action="open-profile" data-id="${authorId}" aria-label="查看 ${esc(author.nickname)} 的主页">${avatarHtml(author, "sm")}</button>
        <div class="post-who">
          <button type="button" class="author-name" data-action="open-profile" data-id="${authorId}">${esc(author.nickname)}</button>
          <div class="post-time" title="${esc(fmtDateTime(p.created_at))}">${metaLine(author)} · ${timeAgo(p.created_at)}</div>
        </div>
        ${p.is_mine ? `<button type="button" class="act act-danger post-del" data-action="delete-post" data-id="${postId}">删除</button>` : ""}
      </header>
      ${p.content ? `<p class="post-body">${esc(p.content)}</p>` : ""}
      ${img ? `<button type="button" class="post-img-btn" data-action="zoom-image" aria-label="查看大图"><img class="post-img" src="${esc(img)}" alt="动态配图" loading="lazy"></button>` : ""}
      <div class="post-actions">
        <button type="button" class="act ${liked ? "liked" : ""}" data-action="like" data-id="${postId}" aria-pressed="${liked}" aria-label="点赞">
          <span class="act-icon" aria-hidden="true">${ICONS.heart}</span><span class="act-num">${Number(p.likes) || 0}</span></button>
        <button type="button" class="act" data-action="toggle-comments" data-id="${postId}" aria-expanded="false">
          <span class="act-icon" aria-hidden="true">${ICONS.comment}</span>评论 <span class="act-num" data-comment-count>${Number(p.comments) || 0}</span></button>
        ${author.is_me ? "" : `<button type="button" class="act" data-action="open-chat" data-id="${authorId}" data-name="${esc(author.nickname)}">
          <span class="act-icon" aria-hidden="true">${ICONS.mail}</span>私信作者</button>`}
      </div>
      <div class="comments" hidden></div>
    </article>`;
  }

  async function loadPosts(more = false) {
    ensureComposer();
    if (more && state.postsLoading) return;
    const seq = ++state.postsSeq;
    state.postsLoading = true;
    const list = $("#postList");
    const moreBox = $("#postMore");
    if (!list) return;
    if (!more) {
      state.postBefore = 0;
      list.setAttribute("aria-busy", "true");
      list.innerHTML = skeletonPosts(3);
      moreBox.innerHTML = "";
    } else {
      moreBox.innerHTML = '<button type="button" class="btn btn-ghost load-more" disabled><span class="spinner" aria-hidden="true"></span>加载中…</button>';
    }
    try {
      const params = new URLSearchParams({ q: state.postQ });
      if (state.postBefore) params.set("before", String(state.postBefore));
      const { posts, has_more } = await api("/api/posts?" + params.toString());
      if (seq !== state.postsSeq) return;
      const rows = Array.isArray(posts) ? posts : [];
      const html = rows.map(postHtml).join("");
      if (more) {
        list.insertAdjacentHTML("beforeend", html);
      } else if (rows.length) {
        list.innerHTML = html;
      } else {
        const q = state.postQ.trim();
        list.innerHTML = q
          ? emptyState(`没找到“${q}”相关的动态`, "换个关键词试试，或者清空搜索看全部动态。", { label: "清空搜索", action: "clear-post-search" })
          : emptyState("还没有动态", "发第一条吧，今晚的云野一定很热闹。");
      }
      if (rows.length) state.postBefore = rows[rows.length - 1].id;
      moreBox.innerHTML = has_more
        ? '<button type="button" class="btn btn-ghost load-more" data-action="load-more-posts">加载更早的动态</button>'
        : "";
    } catch (e) {
      if (seq !== state.postsSeq) return;
      if (more) moreBox.innerHTML = "";
      else list.innerHTML = emptyState("动态加载失败", e.message, { label: "重新加载", action: "retry-posts" });
      toast(e.message, "err");
    } finally {
      if (seq === state.postsSeq) {
        state.postsLoading = false;
        list.removeAttribute("aria-busy");
      }
    }
  }

  function syncPostLikes(id, liked, likes) {
    $$(`[data-action="like"][data-id="${id}"]`).forEach((btn) => {
      btn.classList.toggle("liked", !!liked);
      btn.setAttribute("aria-pressed", String(!!liked));
      const num = btn.querySelector(".act-num");
      if (num) num.textContent = String(likes);
      if (liked) {
        btn.classList.remove("pop");
        void btn.offsetWidth;
        btn.classList.add("pop");
      }
    });
  }

  function syncPostComments(id, count) {
    $$(`.post[data-post-id="${id}"]`).forEach((post) => {
      const el = post.querySelector("[data-comment-count]");
      if (el) el.textContent = String(count);
    });
  }

  async function toggleLike(btn) {
    if (!state.me) return needLogin();
    const id = btn.dataset.id;
    await withBusy(btn, async () => {
      try {
        const r = await post(`/api/posts/${id}/like`);
        syncPostLikes(id, r.liked, r.likes);
      } catch (e) {
        toast(e.message, "err");
      }
    });
  }

  async function toggleComments(btn) {
    const post = btn.closest(".post");
    const box = post && post.querySelector(".comments");
    if (!box) return;
    const opening = box.hidden;
    btn.setAttribute("aria-expanded", String(opening));
    if (!opening) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    if (box.dataset.loaded === "1") return;
    await loadComments(post, btn.dataset.id);
  }

  async function loadComments(post, id) {
    const box = post.querySelector(".comments");
    if (!box) return;
    box.innerHTML = '<p class="hint">加载评论中…</p>';
    try {
      const { comments } = await api(`/api/posts/${id}/comments`);
      const rows = Array.isArray(comments) ? comments : [];
      const list = rows.length
        ? rows.map((c) => `<div class="comment">${avatarHtml(c.author, "sm")}
            <div class="comment-main">
              <div class="comment-head">
                <button type="button" class="author-name" data-action="open-profile" data-id="${Number(c.author.id)}">${esc(c.author.nickname)}</button>
                <span class="hint" title="${esc(fmtDateTime(c.created_at))}">${timeAgo(c.created_at)}</span>
              </div>
              <div class="comment-text">${esc(c.content)}</div>
            </div></div>`).join("")
        : '<p class="hint">还没有评论，来抢沙发。</p>';
      const form = state.me
        ? `<form class="comment-form" data-form="comment" data-id="${id}">
            <input maxlength="300" placeholder="写评论…" aria-label="写评论" autocomplete="off" enterkeyhint="send">
            <button type="submit" class="btn btn-primary btn-small">发送</button>
          </form>`
        : '<p class="hint">登录后可以评论。<button type="button" class="link-btn" data-action="nav" data-view="me">去登录</button></p>';
      box.innerHTML = list + form;
      box.dataset.loaded = "1";
      syncPostComments(id, rows.length);
    } catch (e) {
      box.innerHTML = `<p class="hint">评论加载失败。<button type="button" class="link-btn" data-action="retry-comments" data-id="${id}">重试</button></p>`;
      toast(e.message, "err");
    }
  }

  async function sendComment(form) {
    const input = form.querySelector("input");
    const btn = form.querySelector('button[type="submit"]');
    const content = input.value.trim();
    if (!content) {
      input.focus();
      return;
    }
    if (btn.disabled) return;
    setBusy(btn, true, "发送中");
    try {
      const id = form.dataset.id;
      await post(`/api/posts/${id}/comments`, { content });
      $$(`.post[data-post-id="${id}"]`).forEach((post) => {
        const box = post.querySelector(".comments");
        if (box && !box.hidden) {
          box.dataset.loaded = "";
          loadComments(post, id);
        } else {
          const el = post.querySelector("[data-comment-count]");
          if (el) el.textContent = String((parseInt(el.textContent, 10) || 0) + 1);
        }
      });
    } catch (e) {
      toast(e.message, "err");
      setBusy(btn, false);
    }
  }

  async function deletePost(btn) {
    const id = btn.dataset.id;
    const ok = await confirmDialog({
      title: "删除动态",
      message: "删掉这条动态？删除后无法恢复。",
      confirmText: "删除",
      danger: true,
    });
    if (!ok) return;
    await withBusy(btn, async () => {
      try {
        await api(`/api/posts/${id}`, { method: "DELETE" });
        toast("动态已删除");
        $$(`.post[data-post-id="${id}"]`).forEach((p) => p.remove());
        const feed = $("#postList");
        if (feed && !feed.querySelector(".post")) {
          feed.innerHTML = emptyState("还没有动态", "发第一条吧，今晚的云野一定很热闹。");
        }
        const top = modalStack[modalStack.length - 1];
        if (top && top.kind === "post") popModal(top);
        else if (top && top.kind === "profile" && top.profileId) refreshProfileModal(top);
        if (state.curView === "me") loadMyPosts();
        loadStats();
      } catch (e) {
        toast(e.message, "err");
      }
    });
  }

  /* ==================== 通知 ==================== */
  async function loadNotifications() {
    const box = $("#notifList");
    if (!box) return;
    if (!state.me) {
      box.innerHTML = emptyState("登录后看通知", "有人点赞、评论或关注你时，会在这里提醒你。", { label: "去登录", action: "go-login" });
      return;
    }
    box.setAttribute("aria-busy", "true");
    box.innerHTML = skeletonList(4);
    try {
      const { notifications } = await api("/api/notifications");
      state.notifUnread = 0;
      renderNav();
      const rows = Array.isArray(notifications) ? notifications : [];
      box.innerHTML = rows.length
        ? rows.map((n) => {
          const pid = Number(n.post_id) || 0;
          const opensPost = (n.kind === "like" || n.kind === "comment") && pid;
          const actionAttrs = opensPost
            ? `data-action="open-post" data-id="${pid}"`
            : `data-action="open-profile" data-id="${Number(n.actor.id)}"`;
          return `<button type="button" class="notif-item ${n.read ? "" : "unread"}" ${actionAttrs}>
            <span class="avatar-wrap">${avatarHtml(n.actor, "sm")}<span class="notif-kind ${esc(n.kind)}">${NOTIF_ICONS[n.kind] || ICONS.bell}</span></span>
            <span class="notif-main">
              <span class="notif-text"><b>${esc(n.actor.nickname)}</b> ${NOTIF_WORDS[n.kind] || "和你互动了"}</span>
              <span class="hint">${timeAgo(n.created_at)}${opensPost ? " · 点开看动态" : ""}</span>
            </span>
            ${n.read ? "" : '<span class="dot" aria-label="未读"></span>'}
          </button>`;
        }).join("")
        : emptyState("还没有通知", "有人点赞、评论或关注你时会出现在这里。");
    } catch (e) {
      box.innerHTML = emptyState("通知加载失败", e.message, { label: "重新加载", action: "retry-notifications" });
      toast(e.message, "err");
    } finally {
      box.removeAttribute("aria-busy");
    }
  }

  /* ==================== 私信 ==================== */
  function stopChatPoll() {
    if (state.chatPoll) {
      clearInterval(state.chatPoll);
      state.chatPoll = null;
    }
  }

  function startChatPoll() {
    stopChatPoll();
    state.chatPoll = setInterval(() => {
      if (state.curView !== "messages" || !state.chatWith) return;
      refreshChatMessages(false);
    }, CHAT_POLL_MS);
  }

  function scrollChatToBottom() {
    const body = $("#chatBody");
    if (body) body.scrollTop = body.scrollHeight;
  }

  async function loadConversations() {
    const area = $("#msgArea");
    if (!area) return;
    const msgView = $("#view-messages");
    if (msgView) msgView.classList.toggle("chat-open", !!state.chatWith);
    if (!state.me) {
      area.innerHTML = emptyState("登录后看私信", "登录后就能和搭子们聊天了。", { label: "去登录", action: "go-login" });
      return;
    }
    try {
      const { conversations } = await api("/api/conversations");
      const rows = Array.isArray(conversations) ? conversations : [];
      if (!rows.length && !state.chatWith) {
        area.innerHTML = emptyState("还没有私信", "去广场找个搭子，点「私信」聊聊吧。聊好了，就去游戏里牵手。", { label: "去广场找搭子", action: "nav", view: "plaza" });
        return;
      }
      area.innerHTML = `<div class="msg-layout ${state.chatWith ? "chat-open" : ""}">
        <div class="conv-list" aria-label="会话列表">${rows.length ? rows.map((c) => {
          const uid = Number(c.user.id);
          const active = state.chatWith === uid;
          return `<button type="button" class="conv ${active ? "on" : ""}" data-action="open-chat" data-id="${uid}" data-name="${esc(c.user.nickname)}"${active ? ' aria-current="true"' : ""}>
            ${avatarHtml(c.user, "sm")}
            <span class="conv-main">
              <span class="conv-top"><b>${esc(c.user.nickname)}</b>${c.unread && !active ? `<span class="tag">${Number(c.unread) || 0} 条新</span>` : ""}</span>
              <span class="last">${esc(c.last)}</span>
            </span>
          </button>`;
        }).join("") : '<p class="hint conv-empty">还没有其他会话</p>'}</div>
        <div class="chat-pane" id="chatPane"></div>
      </div>`;
      if (state.chatWith) renderChat();
      else renderChatPlaceholder();
    } catch (e) {
      area.innerHTML = emptyState("私信加载失败", e.message, { label: "重新加载", action: "retry-conversations" });
      toast(e.message, "err");
    }
  }

  function renderChatPlaceholder() {
    const pane = $("#chatPane");
    if (!pane) return;
    delete pane.dataset.for;
    pane.innerHTML = '<div class="chat-placeholder"><div class="empty"><div class="big">选一个对话</div><p>或者去广场认识新朋友。</p></div></div>';
  }

  function openChat(id, name) {
    if (!state.me) return needLogin();
    const uid = Number(id);
    if (!uid) return;
    state.chatWith = uid;
    state.chatWithName = name || "旅人";
    popTransientModals();
    closeCardMenus();
    show("messages");
  }

  function backToConvs() {
    state.chatWith = null;
    state.chatWithName = "";
    stopChatPoll();
    loadConversations();
  }

  async function renderChat() {
    const pane = $("#chatPane");
    const id = state.chatWith;
    if (!pane || !id) return;
    if (pane.dataset.for !== String(id)) {
      pane.innerHTML = `<div class="chat-head">
          <button type="button" class="chat-back" data-action="back-convs" aria-label="返回对话列表">${ICONS.back}</button>
          <span class="chat-title"><b>${esc(state.chatWithName)}</b><span class="hint">聊好了，就去游戏里牵手吧</span></span>
          <button type="button" class="act chat-profile" data-action="open-profile" data-id="${id}">看主页</button>
        </div>
        <div class="chat-body" id="chatBody" aria-live="polite" aria-label="聊天记录"><p class="hint chat-tip">加载中…</p></div>
        <form class="chat-form" data-form="chat" data-id="${id}">
          <label class="sr-only" for="chatInput">发私信</label>
          <input id="chatInput" maxlength="500" placeholder="发私信…" autocomplete="off" enterkeyhint="send">
          <button type="submit" class="btn btn-primary btn-small">发送</button>
        </form>`;
      pane.dataset.for = String(id);
    } else {
      const title = pane.querySelector(".chat-title b");
      if (title) title.textContent = state.chatWithName;
    }
    await refreshChatMessages(true);
    startChatPoll();
  }

  async function refreshChatMessages(scrollBottom = false) {
    const id = state.chatWith;
    if (!id) return;
    const body = $("#chatBody");
    if (!body) return;
    try {
      const { messages } = await api(`/api/messages/${id}`);
      if (state.chatWith !== id) return;
      const rows = Array.isArray(messages) ? messages : [];
      const sig = rows.length ? `${rows.length}:${rows[rows.length - 1].id}` : "0";
      if (body.dataset.sig === sig) {
        if (scrollBottom) scrollChatToBottom();
        return;
      }
      const nearBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 90;
      body.dataset.sig = sig;
      body.innerHTML = rows.length
        ? rows.map((m) => `<div class="bubble ${m.mine ? "mine" : "theirs"}" title="${esc(fmtDateTime(m.created_at))}">
            <span class="bubble-text">${esc(m.content)}</span>
            <time class="bubble-time">${fmtClock(m.created_at)}</time>
          </div>`).join("")
        : '<p class="hint chat-tip">打个招呼吧，比如「今晚一起跑图吗？」</p>';
      if (scrollBottom || nearBottom) scrollChatToBottom();
      refreshMe({ silent: true });
    } catch (e) {
      if (scrollBottom) {
        body.innerHTML = '<p class="hint chat-tip">消息加载失败。<button type="button" class="link-btn" data-action="retry-chat">重试</button></p>';
      }
    }
  }

  async function sendChat(form) {
    const input = form.querySelector("input");
    const btn = form.querySelector('button[type="submit"]');
    const content = input.value.trim();
    if (!content) {
      input.focus();
      return;
    }
    if (btn.disabled) return;
    setBusy(btn, true, "发送中");
    try {
      await post(`/api/messages/${state.chatWith}`, { content });
      input.value = "";
      const last = $(`.conv[data-id="${state.chatWith}"] .last`);
      if (last) last.textContent = content;
      await refreshChatMessages(true);
    } catch (e) {
      toast(e.message, "err");
    } finally {
      setBusy(btn, false);
      input.focus();
    }
  }

  /* ==================== 主页弹窗 ==================== */
  const profileSkeletonHtml = () => `<div class="modal-pad" aria-busy="true">
    <div class="sk-row"><div class="sk sk-avatar lg"></div>
      <div class="sk-lines"><div class="sk sk-line w60"></div><div class="sk sk-line w40"></div></div></div>
    <div class="sk sk-line w80"></div><div class="sk sk-line"></div><div class="sk sk-block tall"></div>
  </div>`;

  function profileHtml(user, posts) {
    const isMe = !!user.is_me;
    const uid = Number(user.id);
    const rows = Array.isArray(posts) ? posts : [];
    return `<button type="button" class="modal-x" data-action="modal-close" aria-label="关闭">${ICONS.close}</button>
    <div class="modal-pad">
      <div class="profile-head">
        ${avatarHtml(user, "lg")}
        <div class="profile-id">
          <h2 id="profileTitle" class="profile-name">${esc(user.nickname)}</h2>
          <div class="card-meta">${metaLine(user)}</div>
          <div class="profile-stats">
            <button type="button" class="stat-link" data-action="open-follows" data-id="${uid}" data-tab="followers"><b>${Number(user.followers) || 0}</b> 人关注</button>
            <span class="stat-sep" aria-hidden="true">·</span>
            <button type="button" class="stat-link" data-action="open-follows" data-id="${uid}" data-tab="following">关注了 <b>${Number(user.following_count) || 0}</b> 人</button>
          </div>
        </div>
      </div>
      ${tagHtml(user)}
      <p class="intro profile-intro">${esc(user.intro) || "这位旅人还没写介绍。"}</p>
      ${user.friend_code ? `<div class="code-row"><code title="${esc(user.friend_code)}">${esc(user.friend_code)}</code>
        <button type="button" class="btn btn-amber btn-small copy-btn" data-action="copy-code" data-code="${esc(user.friend_code)}"><span class="copy-label">复制好友码</span></button></div>` : ""}
      ${isMe ? "" : `<div class="card-actions profile-actions">
        <button type="button" class="btn ${user.is_following ? "btn-ghost" : "btn-primary"} btn-small" data-action="follow" data-id="${uid}" aria-pressed="${!!user.is_following}">${user.is_following ? "已关注" : "关注"}</button>
        <button type="button" class="btn btn-ghost btn-small" data-action="open-chat" data-id="${uid}" data-name="${esc(user.nickname)}">私信</button>
        <button type="button" class="btn btn-ghost btn-small" data-action="block" data-id="${uid}" aria-pressed="${!!user.is_blocked}">${user.is_blocked ? "解除拉黑" : "拉黑"}</button>
        <button type="button" class="act act-danger" data-action="report-user" data-id="${uid}">举报</button>
      </div>`}
      <h3 class="profile-posts-title">Ta 的动态</h3>
      <div class="profile-posts">${rows.length ? rows.map(postHtml).join("") : '<p class="hint">还没有发过动态。</p>'}</div>
    </div>`;
  }

  const TRANSIENT_MODAL_KINDS = ["profile", "post", "follows"];
  function popTransientModals() {
    while (modalStack.length && TRANSIENT_MODAL_KINDS.includes(modalStack[modalStack.length - 1].kind)) {
      popModal(modalStack[modalStack.length - 1]);
    }
  }

  async function openProfile(id) {
    const uid = Number(id);
    if (!uid) return;
    closeCardMenus();
    popTransientModals();
    const entry = pushModal({ className: "modal-profile", labelledBy: "profileTitle", html: profileSkeletonHtml(), dismissible: true });
    entry.kind = "profile";
    entry.profileId = uid;
    try {
      const { user, posts } = await api(`/api/users/${uid}`);
      if (!modalStack.includes(entry)) return;
      entry.dialog.innerHTML = profileHtml(user, posts);
      if (!entry.dialog.contains(document.activeElement)) entry.dialog.focus({ preventScroll: true });
    } catch (e) {
      if (!modalStack.includes(entry)) return;
      entry.dialog.innerHTML = `<button type="button" class="modal-x" data-action="modal-close" aria-label="关闭">${ICONS.close}</button>
        <div class="modal-pad">${emptyState("主页加载失败", e.message)}</div>`;
    }
  }

  async function openPost(id) {
    const pid = Number(id);
    if (!pid) return;
    closeCardMenus();
    popTransientModals();
    const entry = pushModal({
      className: "modal-post",
      labelledBy: "postModalTitle",
      html: `<button type="button" class="modal-x" data-action="modal-close" aria-label="关闭">${ICONS.close}</button>
        <div class="modal-pad">
          <h2 id="postModalTitle" class="sr-only">动态详情</h2>
          <div class="post-detail"><p class="hint">加载中…</p></div>
        </div>`,
      dismissible: true,
    });
    entry.kind = "post";
    try {
      const { post } = await api(`/api/posts/${pid}`);
      if (!modalStack.includes(entry)) return;
      const box = entry.dialog.querySelector(".post-detail");
      box.innerHTML = postHtml(post);
      const postEl = box.querySelector(".post");
      const comments = postEl && postEl.querySelector(".comments");
      if (comments) {
        comments.hidden = false;
        const btn = postEl.querySelector('[data-action="toggle-comments"]');
        if (btn) btn.setAttribute("aria-expanded", "true");
        await loadComments(postEl, pid);
      }
    } catch (e) {
      if (!modalStack.includes(entry)) return;
      const box = entry.dialog.querySelector(".post-detail");
      if (box) box.innerHTML = emptyState("动态加载失败", e.message);
    }
  }

  function zoomImage(btn) {
    const img = btn && btn.querySelector("img");
    if (!img) return;
    pushModal({
      className: "modal-lightbox",
      labelledBy: "lightboxTitle",
      html: `<button type="button" class="modal-x" data-action="modal-close" aria-label="关闭">${ICONS.close}</button>
        <h2 id="lightboxTitle" class="sr-only">查看图片</h2>
        <img class="lightbox-img" src="${esc(img.src)}" alt="${esc(img.alt || "动态配图")}">`,
      dismissible: true,
    });
  }

  async function openFollows(id, tab = "followers") {
    const uid = Number(id);
    if (!uid) return;
    closeCardMenus();
    // 叠在主页弹窗之上：关掉列表后回到主页
    const entry = pushModal({
      className: "modal-follows",
      labelledBy: "followsTitle",
      html: `<button type="button" class="modal-x" data-action="modal-close" aria-label="关闭">${ICONS.close}</button>
        <div class="modal-pad">
          <h2 id="followsTitle" class="modal-title">${tab === "followers" ? "关注 Ta 的人" : "Ta 关注的人"}</h2>
          <p class="hint">加载中…</p>
        </div>`,
      dismissible: true,
    });
    entry.kind = "follows";
    entry.followsId = uid;
    try {
      const data = await api(`/api/users/${uid}/follows`);
      if (!modalStack.includes(entry)) return;
      entry.followsData = {
        followers: Array.isArray(data.followers) ? data.followers : [],
        following: Array.isArray(data.following) ? data.following : [],
      };
      renderFollows(entry, tab);
    } catch (e) {
      if (!modalStack.includes(entry)) return;
      const pad = entry.dialog.querySelector(".modal-pad");
      if (pad) pad.innerHTML = `<button type="button" class="modal-x" data-action="modal-close" aria-label="关闭">${ICONS.close}</button>${emptyState("列表加载失败", e.message)}`;
    }
  }

  function renderFollows(entry, tab) {
    if (!entry || !entry.followsData) return;
    const active = tab === "following" ? "following" : "followers";
    const data = entry.followsData;
    const rows = data[active] || [];
    const title = active === "followers" ? "关注 Ta 的人" : "Ta 关注的人";
    const list = rows.length
      ? rows.map((u) => `<button type="button" class="user-row" data-action="open-profile" data-id="${Number(u.id)}">
          ${avatarHtml(u, "sm")}
          <span class="user-row-main"><b>${esc(u.nickname)}</b><span class="hint">${metaLine(u)}</span></span>
          ${u.is_me ? '<span class="tag">我</span>' : ""}
        </button>`).join("")
      : `<p class="hint follows-empty">${active === "followers" ? "还没有人关注 Ta。" : "Ta 还没有关注任何人。"}</p>`;
    const pad = entry.dialog.querySelector(".modal-pad");
    if (!pad) return;
    pad.innerHTML = `<button type="button" class="modal-x" data-action="modal-close" aria-label="关闭">${ICONS.close}</button>
      <h2 id="followsTitle" class="modal-title">${title}</h2>
      <div class="auth-tabs follows-tabs" role="group" aria-label="切换关注列表">
        <button type="button" class="auth-tab ${active === "followers" ? "on" : ""}" data-action="follows-tab" data-tab="followers" aria-pressed="${active === "followers"}">关注 Ta 的人 ${data.followers.length}</button>
        <button type="button" class="auth-tab ${active === "following" ? "on" : ""}" data-action="follows-tab" data-tab="following" aria-pressed="${active === "following"}">Ta 关注的人 ${data.following.length}</button>
      </div>
      <div class="user-list">${list}</div>`;
    const activeTab = pad.querySelector(".auth-tab.on");
    if (activeTab) activeTab.focus({ preventScroll: true });
  }

  async function refreshProfileModal(entry) {
    if (!entry || !entry.profileId) return;
    try {
      const { user, posts } = await api(`/api/users/${entry.profileId}`);
      if (!modalStack.includes(entry)) return;
      entry.dialog.innerHTML = profileHtml(user, posts);
      if (!entry.dialog.contains(document.activeElement)) entry.dialog.focus({ preventScroll: true });
    } catch (e) {
      toast(e.message, "err");
    }
  }

  async function toggleFollow(btn) {
    if (!state.me) return needLogin();
    const id = btn.dataset.id;
    await withBusy(btn, async () => {
      try {
        const r = await post(`/api/follow/${id}`);
        $$(`[data-action="follow"][data-id="${id}"]`).forEach((b) => {
          b.textContent = r.following ? "已关注" : "关注";
          b.className = `btn ${r.following ? "btn-ghost" : "btn-primary"} btn-small`;
          b.setAttribute("aria-pressed", String(!!r.following));
        });
        toast(r.following ? "关注成功" : "已取消关注");
      } catch (e) {
        toast(e.message, "err");
      }
    });
  }

  async function toggleBlock(btn) {
    if (!state.me) return needLogin();
    const id = btn.dataset.id;
    await withBusy(btn, async () => {
      try {
        const r = await post(`/api/block/${id}`);
        btn.textContent = r.blocked ? "解除拉黑" : "拉黑";
        btn.setAttribute("aria-pressed", String(!!r.blocked));
        toast(r.blocked ? "已拉黑，对方将无法私信你" : "已解除拉黑");
      } catch (e) {
        toast(e.message, "err");
      }
    });
  }

  async function reportUser(btn) {
    if (!state.me) return needLogin();
    const id = Number(btn.dataset.id);
    closeCardMenus();
    const ok = await confirmDialog({
      title: "举报这位旅人",
      message: "确定举报？管理员会查看并处理。",
      confirmText: "举报",
    });
    if (!ok) return;
    try {
      await post("/api/report", { target_type: "user", target_id: id, reason: "用户举报" });
      toast("已举报，谢谢你维护社区");
    } catch (e) {
      toast(e.message, "err");
    }
  }

  /* ==================== 我的 / 登录注册 ==================== */
  function renderMe() {
    const area = $("#meArea");
    if (!area) return;
    if (state.me) {
      const m = state.me;
      area.innerHTML = `
        <div class="me-wrap">
          <div class="section-head"><h2>我的主页</h2><span>别人看到的你 · ${Number(m.followers) || 0} 人关注你 · 你关注了 ${Number(m.following_count) || 0} 人</span></div>
          <div class="me-preview">${cardHtml(m)}</div>
          <div class="me-actions">
            <button type="button" class="btn btn-primary" data-action="edit-profile">编辑交友卡</button>
            <button type="button" class="btn btn-ghost" data-action="change-password">修改密码</button>
            <button type="button" class="btn btn-ghost" data-action="logout">退出登录</button>
            <button type="button" class="btn btn-ghost btn-danger-ghost" data-action="delete-account">注销账号</button>
          </div>
          <div class="section-head me-posts-head"><h2>我的动态</h2></div>
          <div id="myPosts"><p class="hint">加载中…</p></div>
        </div>`;
      loadMyPosts();
      return;
    }
    renderAuth();
  }

  async function loadMyPosts() {
    if (!state.me) return;
    const box = $("#myPosts");
    if (!box) return;
    try {
      const { posts } = await api(`/api/users/${state.me.id}`);
      const target = $("#myPosts");
      if (!target) return;
      const rows = Array.isArray(posts) ? posts : [];
      target.innerHTML = rows.length
        ? rows.map(postHtml).join("")
        : emptyState("还没有发过动态", "去社区喊一声今晚跑图组队吧。", { label: "去发动态", action: "nav", view: "community" });
    } catch (e) {
      const target = $("#myPosts");
      if (target) target.innerHTML = '<p class="hint">动态加载失败。<button type="button" class="link-btn" data-action="retry-my-posts">重试</button></p>';
    }
  }

  function renderAuth() {
    const area = $("#meArea");
    if (!area) return;
    const isLogin = state.authMode === "login";
    area.innerHTML = `<div class="panel auth-panel">
      <div class="auth-head">
        <h2>${isLogin ? "欢迎回来，旅人" : "点亮你的蜡烛"}</h2>
        <p class="hint">${isLogin ? "登录后找搭子、发动态、私信聊天。" : "先注册账号，进来之后再慢慢完善你的交友卡。"}</p>
      </div>
      <div class="auth-tabs" role="group" aria-label="登录或注册">
        <button type="button" class="auth-tab ${isLogin ? "on" : ""}" aria-pressed="${isLogin}" data-action="auth-mode" data-mode="login">登录</button>
        <button type="button" class="auth-tab ${!isLogin ? "on" : ""}" aria-pressed="${!isLogin}" data-action="auth-mode" data-mode="register">注册</button>
      </div>
      <form id="authForm" data-form="auth" novalidate>
        <label for="a-username">用户名</label>
        <input id="a-username" name="username" autocomplete="username" maxlength="20" value="${esc(state.authUsername)}"
          placeholder="${isLogin ? "输入用户名" : "3-20 位字母、数字或下划线"}" required>
        <label for="a-password">密码</label>
        <div class="pw-field">
          <input id="a-password" name="password" type="password" autocomplete="${isLogin ? "current-password" : "new-password"}"
            placeholder="${isLogin ? "输入密码" : "至少 6 位"}" required>
          <button type="button" class="pw-toggle" data-action="toggle-password" aria-label="显示密码" aria-pressed="false">${ICONS.eye}</button>
        </div>
        ${isLogin ? "" : `<label for="a-captcha">验证码</label>
        <div class="captcha-row">
          <input id="a-captcha" name="captcha" autocomplete="off" maxlength="6" placeholder="输入图片里的字符" required>
          <button type="button" class="captcha-btn" data-action="refresh-captcha" aria-label="看不清，换一张验证码"><img id="captchaImg" alt="验证码，点一下换一张"></button>
        </div>`}
        <button type="submit" class="btn btn-primary btn-block btn-submit" id="authSubmit">${isLogin ? "登录" : "注册"}</button>
      </form>
      <p class="hint auth-switch">${isLogin ? "还没有账号？" : "已经有账号？"}
        <button type="button" class="link-btn" data-action="auth-mode" data-mode="${isLogin ? "register" : "login"}">${isLogin ? "去注册" : "去登录"}</button></p>
      <div class="safety">安全提醒：这里只需要用户名和密码，不要用游戏账号密码，也不要在资料里留手机号和微信。</div>
    </div>`;
    if (!isLogin) loadCaptcha();
  }

  function switchAuthMode(mode) {
    if (mode !== "login" && mode !== "register") return;
    const input = $("#a-username");
    if (input) state.authUsername = input.value;
    state.authMode = mode;
    renderAuth();
    const next = $("#a-username");
    if (next) next.focus({ preventScroll: true });
  }

  function togglePassword(btn) {
    const field = btn.closest(".pw-field");
    const input = field && field.querySelector("input");
    if (!input) return;
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.innerHTML = show ? ICONS.eyeOff : ICONS.eye;
    btn.setAttribute("aria-label", show ? "隐藏密码" : "显示密码");
    btn.setAttribute("aria-pressed", String(show));
  }

  async function loadCaptcha() {
    const img = $("#captchaImg");
    if (!img) return;
    try {
      const r = await api("/api/captcha");
      state.captchaToken = r.captcha_token;
      img.src = r.captcha_image;
    } catch (e) {
      toast(e.message, "err");
    }
  }

  async function doAuth(form) {
    const usernameInput = form.querySelector("#a-username");
    const passwordInput = form.querySelector("#a-password");
    const captchaInput = form.querySelector("#a-captcha");
    const btn = form.querySelector("#authSubmit");
    const username = usernameInput.value.trim();
    const password = passwordInput.value;
    const showError = (msg, focusEl) => fieldError(form, focusEl, msg);
    clearFieldErrors(form);
    if (!username) return showError("请输入用户名", usernameInput);
    if (!password) return showError("请输入密码", passwordInput);
    if (state.authMode === "register" && password.length < 6) return showError("密码至少 6 位", passwordInput);
    if (state.authMode === "register" && !(captchaInput && captchaInput.value.trim())) return showError("请输入验证码", captchaInput);
    if (btn.disabled) return;
    const mode = state.authMode;
    setBusy(btn, true, mode === "register" ? "注册中…" : "登录中…");
    try {
      const body = mode === "register"
        ? { username, password, captcha_token: state.captchaToken, captcha_code: captchaInput.value.trim() }
        : { username, password };
      const { user } = await post(`/api/${mode}`, body);
      state.me = user;
      state.authUsername = "";
      state.authMode = "login";
      renderTopActions();
      ensureComposer(true);
      toast(mode === "register" ? "注册成功，欢迎来到点亮" : "登录成功");
      show("plaza");
      loadStats();
      refreshMe({ silent: true });
      if (user && (!user.profile_complete || !user.friend_code)) openOnboarding();
    } catch (e) {
      const target = /验证码/.test(e.message) ? captchaInput
        : /密码/.test(e.message) ? passwordInput : usernameInput;
      showError(e.message, target);
      if (mode === "register") loadCaptcha();
      setBusy(btn, false);
    }
  }

  /* ---------- 交友卡表单 ---------- */
  function profileFormHtml(user, mode) {
    const isOnboarding = mode === "onboarding";
    state.pickedTags = new Set(Array.isArray(user.tags) ? user.tags : []);
    state.pickedColor = safeColor(user.avatar_color);
    state.pickedAvatarImage = safeImage(user.avatar_image);
    const nick = String(user.nickname || "");
    const initial = esc(nick.trim().charAt(0) || "?");
    const preview = state.pickedAvatarImage
      ? `<span class="avatar"><img src="${esc(state.pickedAvatarImage)}" alt=""></span>`
      : `<span class="avatar" style="background:${state.pickedColor}" aria-hidden="true">${initial}</span>`;
    return `${isOnboarding ? "" : `<button type="button" class="modal-x" data-action="modal-close" aria-label="关闭">${ICONS.close}</button>`}
    <div class="modal-pad">
      <h2 id="profileFormTitle" class="modal-title">${isOnboarding ? "完善一下你的交友卡" : "编辑交友卡"}</h2>
      <p class="hint">${isOnboarding
        ? "填好之后，别的旅人才能在广场和随机遇见里找到你，随时能改。好友码和标签必填，填好卡才会推到广场。"
        : "改完记得保存，广场和随机遇见里都会更新。好友码和标签必填，填好卡才会推到广场。"}</p>
      <form data-form="profile" data-mode="${mode}" novalidate>
        <div class="two">
          <div><label for="f-nickname">游戏昵称</label>
            <input id="f-nickname" maxlength="20" value="${esc(nick)}" placeholder="比如：云野的风" required></div>
          <div><label for="f-wings">几翼（0-15）</label>
            <input id="f-wings" type="number" inputmode="numeric" min="0" max="15" value="${Number(user.wings) || 0}"></div>
        </div>
        <label for="f-online">常在线时段</label>
        <input id="f-online" maxlength="30" value="${esc(user.online_time || "")}" placeholder="比如：晚上 8 点后">
        <label id="f-tags-label">想找什么（最多选 4 个）</label>
        <div class="tag-pick" role="group" aria-labelledby="f-tags-label">
          ${TAGS.map((t) => {
            const on = state.pickedTags.has(t);
            return `<button type="button" class="chip ${on ? "on" : ""}" data-action="pick-tag" data-tag="${esc(t)}" aria-pressed="${on}">${esc(t)}</button>`;
          }).join("")}
        </div>
        <label for="f-intro">一句话介绍</label>
        <textarea id="f-intro" maxlength="200" rows="3" placeholder="你的玩法、性格、想找什么样的搭子…">${esc(user.intro || "")}</textarea>
        <label for="f-code">游戏好友码</label>
        <input id="f-code" maxlength="14" value="${esc(user.friend_code || "")}" placeholder="必填" autocapitalize="characters" spellcheck="false">
        <label>头像</label>
        <div class="avatar-edit">
          <span id="avatarPreview">${preview}</span>
          <label class="btn btn-ghost btn-small attach-btn">上传头像
            <input type="file" id="avatarInput" accept="image/*" hidden></label>
          <button type="button" class="act" data-action="remove-avatar">移除头像</button>
        </div>
        <label id="f-color-label">头像颜色</label>
        <div class="color-pick" role="group" aria-labelledby="f-color-label">
          ${COLORS.map((c) => {
            const on = state.pickedColor === c;
            return `<button type="button" class="color-dot ${on ? "on" : ""}" style="background:${c}" data-action="pick-color" data-color="${c}" aria-label="选择头像颜色 ${c}" aria-pressed="${on}"></button>`;
          }).join("")}
        </div>
        <button type="submit" class="btn btn-primary btn-block btn-submit">${isOnboarding ? "保存，去广场看看" : "保存交友卡"}</button>
        ${isOnboarding ? "" : `<button type="button" class="btn btn-ghost btn-block" data-action="modal-close">取消</button>`}
      </form>
    </div>`;
  }

  function needsOnboarding() {
    return !!state.me && (!state.me.profile_complete || !state.me.friend_code);
  }

  function openOnboarding() {
    if (!needsOnboarding()) return;
    if (modalStack.some((m) => m.kind === "onboarding" || m.kind === "edit-profile")) return;
    const entry = pushModal({
      className: "modal-form",
      labelledBy: "profileFormTitle",
      html: profileFormHtml(
        { ...state.me, nickname: state.me.profile_complete ? state.me.nickname : "" },
        "onboarding"
      ),
      dismissible: false,
    });
    entry.kind = "onboarding";
  }

  function openEditProfile() {
    if (!state.me) return needLogin();
    const top = modalStack[modalStack.length - 1];
    if (top && (top.kind === "onboarding" || top.kind === "edit-profile")) popModal(top);
    const entry = pushModal({
      className: "modal-form",
      labelledBy: "profileFormTitle",
      html: profileFormHtml(state.me, "edit"),
      dismissible: true,
    });
    entry.kind = "edit-profile";
  }

  function updateAvatarPreview() {
    const box = $("#avatarPreview");
    if (!box) return;
    if (state.pickedAvatarImage) {
      box.innerHTML = `<span class="avatar"><img src="${esc(state.pickedAvatarImage)}" alt=""></span>`;
      return;
    }
    const nickInput = $("#f-nickname");
    const initial = esc(((nickInput && nickInput.value.trim()) || "").charAt(0) || "?");
    box.innerHTML = `<span class="avatar" style="background:${state.pickedColor}" aria-hidden="true">${initial}</span>`;
  }

  function pickTag(btn) {
    const tag = btn.dataset.tag;
    if (state.pickedTags.has(tag)) {
      state.pickedTags.delete(tag);
    } else if (state.pickedTags.size >= 4) {
      toast("最多选 4 个", "err");
      return;
    } else {
      state.pickedTags.add(tag);
    }
    const form = btn.closest("form");
    if (form && state.pickedTags.size) clearFieldErrors(form);
    const on = state.pickedTags.has(tag);
    btn.classList.toggle("on", on);
    btn.setAttribute("aria-pressed", String(on));
  }

  function pickColor(btn) {
    state.pickedColor = safeColor(btn.dataset.color);
    const group = btn.closest(".color-pick");
    if (group) {
      $$(".color-dot", group).forEach((dot) => {
        const on = dot.dataset.color === state.pickedColor;
        dot.classList.toggle("on", on);
        dot.setAttribute("aria-pressed", String(on));
      });
    }
    updateAvatarPreview();
  }

  function pickAvatar(input) {
    const file = input.files && input.files[0];
    input.value = "";
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      toast("只能选图片文件", "err");
      return;
    }
    resizeImage(file, 256, (data) => {
      state.pickedAvatarImage = data;
      updateAvatarPreview();
    });
  }

  function collectProfile(form) {
    return {
      nickname: form.querySelector("#f-nickname").value,
      wings: form.querySelector("#f-wings").value,
      online_time: form.querySelector("#f-online").value,
      tags: Array.from(state.pickedTags),
      intro: form.querySelector("#f-intro").value,
      friend_code: form.querySelector("#f-code").value.trim().toUpperCase(),
      avatar_color: state.pickedColor,
      avatar_image: state.pickedAvatarImage,
    };
  }

  async function saveProfile(form) {
    const mode = form.dataset.mode;
    const btn = form.querySelector('button[type="submit"]');
    const nickInput = form.querySelector("#f-nickname");
    clearFieldErrors(form);
    const payload = collectProfile(form);
    let code = payload.friend_code.replace(/\s/g, "");
    if (/^[A-Z0-9]{12}$/.test(code)) code = code.slice(0, 4) + "-" + code.slice(4, 8) + "-" + code.slice(8);
    payload.friend_code = code;
    if (!payload.nickname.trim()) {
      fieldError(form, nickInput, "昵称不能为空");
      return;
    }
    if (!payload.tags.length) {
      fieldError(form, form.querySelector(".tag-pick"), "请选择标签");
      return;
    }
    if (!code) {
      fieldError(form, form.querySelector("#f-code"), "好友码不能为空");
      return;
    }
    if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) {
      fieldError(form, form.querySelector("#f-code"), "好友码格式错误");
      return;
    }
    if (btn.disabled) return;
    setBusy(btn, true, "保存中…");
    try {
      const { user } = await post("/api/me", payload);
      state.me = user;
      renderTopActions();
      state.onboardingDismissed = true;
      const entry = modalStack[modalStack.length - 1];
      if (entry && (entry.kind === "onboarding" || entry.kind === "edit-profile")) popModal(entry);
      toast(mode === "onboarding" ? "交友卡已保存，你的卡已经上广场了" : "交友卡已保存");
      if (mode === "onboarding") {
        show("plaza");
        loadStats();
      } else {
        renderMe();
      }
      refreshMe({ silent: true });
    } catch (e) {
      const target = /标签/.test(e.message) ? form.querySelector(".tag-pick")
        : /好友码/.test(e.message) ? form.querySelector("#f-code")
        : /昵称/.test(e.message) ? nickInput
        : /介绍/.test(e.message) ? form.querySelector("#f-intro")
        : /在线时段/.test(e.message) ? form.querySelector("#f-online") : null;
      fieldError(form, target, e.message);
      setBusy(btn, false);
    }
  }

  /* ---------- 修改密码 / 注销 / 退出 ---------- */
  function openPasswordModal() {
    const entry = pushModal({
      className: "modal-form",
      labelledBy: "pwTitle",
      html: `<button type="button" class="modal-x" data-action="modal-close" aria-label="关闭">${ICONS.close}</button>
      <div class="modal-pad">
        <h2 id="pwTitle" class="modal-title">修改密码</h2>
        <p class="hint">改完之后，其他设备会被退出登录。</p>
        <form data-form="password" novalidate>
          <label for="pw-old">原密码</label>
          <input id="pw-old" type="password" autocomplete="current-password" required>
          <label for="pw-new">新密码（至少 6 位）</label>
          <input id="pw-new" type="password" autocomplete="new-password" required>
          <label for="pw-new2">再输一遍新密码</label>
          <input id="pw-new2" type="password" autocomplete="new-password" required>
          <button type="submit" class="btn btn-primary btn-block btn-submit">确认修改</button>
          <button type="button" class="btn btn-ghost btn-block" data-action="modal-close">取消</button>
        </form>
      </div>`,
    });
    entry.kind = "password";
  }

  async function doChangePassword(form) {
    const btn = form.querySelector('button[type="submit"]');
    const oldInput = form.querySelector("#pw-old");
    const newInput = form.querySelector("#pw-new");
    const new2Input = form.querySelector("#pw-new2");
    const showError = (msg, el) => fieldError(form, el, msg);
    clearFieldErrors(form);
    if (!oldInput.value) return showError("请输入原密码", oldInput);
    if (newInput.value.length < 6) return showError("新密码至少 6 位", newInput);
    if (newInput.value !== new2Input.value) return showError("两次输入的新密码不一样", new2Input);
    if (btn.disabled) return;
    setBusy(btn, true, "提交中…");
    try {
      await post("/api/change-password", { old_password: oldInput.value, new_password: newInput.value });
      const entry = modalStack[modalStack.length - 1];
      if (entry && entry.kind === "password") popModal(entry);
      toast("密码已修改，其他设备已退出登录");
    } catch (e) {
      showError(e.message, /新密码/.test(e.message) ? newInput : oldInput);
      setBusy(btn, false);
    }
  }

  function openDeleteModal() {
    const entry = pushModal({
      className: "modal-form",
      labelledBy: "delTitle",
      html: `<button type="button" class="modal-x" data-action="modal-close" aria-label="关闭">${ICONS.close}</button>
      <div class="modal-pad">
        <h2 id="delTitle" class="modal-title">注销账号</h2>
        <p class="hint">注销后，你的交友卡、动态、评论和私信都会被删除，找不回来。输入密码确认。</p>
        <form data-form="delete-account" novalidate>
          <label for="del-pw">密码</label>
          <input id="del-pw" type="password" autocomplete="current-password" required>
          <button type="submit" class="btn btn-danger btn-block btn-submit">确认注销，删除一切</button>
          <button type="button" class="btn btn-ghost btn-block" data-action="modal-close">取消</button>
        </form>
      </div>`,
    });
    entry.kind = "delete-account";
  }

  async function doDeleteAccount(form) {
    const btn = form.querySelector('button[type="submit"]');
    const input = form.querySelector("#del-pw");
    clearFieldErrors(form);
    if (!input.value) {
      fieldError(form, input, "请输入密码");
      return;
    }
    if (btn.disabled) return;
    setBusy(btn, true, "注销中…");
    try {
      await post("/api/delete-account", { password: input.value });
      closeAllModals();
      state.me = null;
      state.unread = 0;
      state.notifUnread = 0;
      state.chatWith = null;
      state.onboardingDismissed = false;
      stopChatPoll();
      ensureComposer(true);
      toast("账号已注销，有缘再见");
      show("plaza");
      loadStats();
    } catch (e) {
      fieldError(form, input, e.message);
      setBusy(btn, false);
    }
  }

  async function logout() {
    try {
      await post("/api/logout");
    } catch { /* 网络异常也继续清理本地状态 */ }
    state.me = null;
    state.unread = 0;
    state.notifUnread = 0;
    state.chatWith = null;
    state.onboardingDismissed = false;
    stopChatPoll();
    closeAllModals();
    ensureComposer(true);
    toast("已退出登录");
    show("plaza");
  }

  /* ==================== 管理后台 ==================== */
  const adminToken = () => sessionStorage.getItem("adminToken") || "";

  async function adminApi(path, body) {
    let res;
    try {
      res = await fetch(path, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", "X-Admin-Token": adminToken() },
        body: JSON.stringify(body || {}),
      });
    } catch {
      throw new ApiError("网络开小差了，检查网络后再试一次", 0);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiError((data && typeof data.error === "string" && data.error) || "出错了，再试一次", res.status);
    }
    return data;
  }

  function renderAdmin() {
    const area = $("#adminArea");
    if (!area) return;
    area.innerHTML = `
      <div class="section-head"><h2>管理后台</h2><span>处理举报、动态和用户</span></div>
      <div class="panel admin-login">
        <form data-form="admin-token">
          <label for="adminTokenInput">管理员口令（站长账号登录后可不填）</label>
          <div class="admin-token-row">
            <input id="adminTokenInput" type="password" autocomplete="off" value="${esc(adminToken())}" placeholder="服务器上的 admin token">
            <button type="submit" class="btn btn-primary">进入后台</button>
          </div>
        </form>
      </div>
      <div id="adminBody" class="admin-body"></div>`;
    if (adminToken() || state.me) loadAdmin();
  }

  function saveAdminToken(form) {
    const input = form.querySelector("#adminTokenInput");
    sessionStorage.setItem("adminToken", input.value.trim());
    loadAdmin();
  }

  async function loadAdmin() {
    const box = $("#adminBody");
    if (!box) return;
    box.innerHTML = '<p class="hint">加载中…</p>';
    try {
      const d = await adminApi("/api/admin/overview");
      const target = $("#adminBody");
      if (!target) return;
      const totals = d.totals || {};
      const reports = Array.isArray(d.reports) ? d.reports : [];
      const posts = Array.isArray(d.posts) ? d.posts : [];
      const users = Array.isArray(d.users) ? d.users : [];
      const daily = Array.isArray(d.daily) ? d.daily : [];
      target.innerHTML = `
        <div class="stat-cards">
          <div class="stat-card"><span>用户</span><b>${Number(totals.users) || 0}</b></div>
          <div class="stat-card"><span>动态</span><b>${Number(totals.posts) || 0}</b></div>
          <div class="stat-card"><span>举报</span><b>${Number(totals.reports) || 0}</b></div>
        </div>
        <section class="admin-sec"><h3>近 7 天</h3>
          ${daily.length ? `<div class="daily-list">${daily.map((x) => `<span class="daily-item"><b>${esc(x.day)}</b> 访问 ${Number(x.views) || 0} · 注册 ${Number(x.registers) || 0}</span>`).join("")}</div>` : '<p class="hint">暂无数据</p>'}
        </section>
        <section class="admin-sec"><h3>举报（${reports.length}）</h3>
          ${reports.map((r) => `<div class="admin-row">
            <span class="admin-row-main"><b>#${Number(r.id) || 0}</b> ${esc(r.target_type)} ${Number(r.target_id) || 0} ${esc(r.reason || "（无说明）")}</span>
            <span class="hint">${timeAgo(r.created_at)}</span>
            <button type="button" class="act" data-action="admin-act" data-path="/api/admin/dismiss-report" data-key="report_id" data-id="${Number(r.id) || 0}">忽略</button>
          </div>`).join("") || '<p class="hint">没有举报</p>'}
        </section>
        <section class="admin-sec"><h3>最近动态</h3>
          ${posts.map((p) => `<div class="admin-row">
            <span class="admin-row-main"><b>${esc(p.nickname)}</b> ${esc(String(p.content || "").slice(0, 60))}</span>
            <button type="button" class="act act-danger" data-action="admin-act" data-path="/api/admin/delete-post" data-key="post_id" data-id="${Number(p.id) || 0}" data-confirm="删掉这条动态？">删帖</button>
          </div>`).join("") || '<p class="hint">暂无动态</p>'}
        </section>
        <section class="admin-sec"><h3>最近用户</h3>
          ${users.map((u) => `<div class="admin-row">
            <span class="admin-row-main"><b>${esc(u.nickname)}</b> <span class="hint">@${esc(u.username)}</span>${u.banned ? ' <span class="badge-danger">已封禁</span>' : ""}</span>
            ${u.banned
              ? `<button type="button" class="act" data-action="admin-act" data-path="/api/admin/unban-user" data-key="user_id" data-id="${Number(u.id) || 0}">解封</button>`
              : `<button type="button" class="act act-danger" data-action="admin-act" data-path="/api/admin/ban-user" data-key="user_id" data-id="${Number(u.id) || 0}" data-confirm="封禁这个账号？">封号</button>`}
          </div>`).join("")}
        </section>`;
    } catch (e) {
      const target = $("#adminBody");
      if (target) target.innerHTML = emptyState("后台加载失败", e.message);
    }
  }

  async function adminAct(btn) {
    const confirmText = btn.dataset.confirm;
    if (confirmText) {
      const ok = await confirmDialog({ title: "确认操作", message: confirmText, confirmText: "确定", danger: true });
      if (!ok) return;
    }
    await withBusy(btn, async () => {
      try {
        const body = {};
        body[btn.dataset.key] = Number(btn.dataset.id);
        await adminApi(btn.dataset.path, body);
        toast("已处理");
        loadAdmin();
      } catch (e) {
        toast(e.message, "err");
      }
    });
  }

  /* ==================== 启动数据 ==================== */
  async function refreshMe() {
    try {
      const r = await api("/api/me");
      const prevId = state.me ? state.me.id : null;
      state.me = r.user || null;
      state.unread = Number(r.unread) || 0;
      state.notifUnread = Number(r.notif_unread) || 0;
      renderNav();
      renderTopActions();
      if (prevId !== (state.me && state.me.id)) ensureComposer(true);
      if (needsOnboarding() && !modalStack.length) {
        openOnboarding();
      }
    } catch { /* 网络抖动时保持现状，等下一次轮询 */ }
  }

  async function loadStats() {
    try {
      const s = await api("/api/stats");
      const users = $("#statUsers");
      const posts = $("#statPosts");
      if (users) users.textContent = String(Number(s.users) || 0);
      if (posts) posts.textContent = String(Number(s.posts) || 0);
    } catch { /* 统计数字加载失败不影响主流程 */ }
  }

  /* ==================== 事件委托 ==================== */
  function focusMain() {
    const main = $("#main");
    if (main) main.focus({ preventScroll: true });
  }

  const actions = {
    nav: (el) => { show(el.dataset.view); focusMain(); },
    "toggle-theme": () => toggleThemeMenu(),
    "set-theme": (el) => setThemePref(el.dataset.pref),
    "scroll-plaza": () => scrollToPlaza(),
    "go-login": () => show("me"),
    "clear-post-search": () => {
      state.postQ = "";
      const input = $("#postSearch");
      if (input) {
        input.value = "";
        input.focus();
      }
      loadPosts();
    },
    "open-tag-filter": () => openTagFilter(),
    "filter-tag": (el) => {
      state.filterTag = el.dataset.tag || "";
      const top = modalStack[modalStack.length - 1];
      if (top && top.kind === "tag-filter") popModal(top);
      syncFilterChips();
      loadCards();
    },
    "clear-card-search": () => {
      const input = $("#cardSearch");
      if (input) {
        input.value = "";
        input.focus();
      }
      state.filterQ = "";
      const clearBtn = $("#cardSearchClear");
      if (clearBtn) clearBtn.hidden = true;
      loadCards();
    },
    "clear-filters": () => clearFilters(),
    "load-more-cards": () => loadCards(true),
    "retry-cards": () => loadCards(),
    "load-more-posts": () => loadPosts(true),
    "retry-posts": () => loadPosts(),
    "retry-notifications": () => loadNotifications(),
    "retry-conversations": () => loadConversations(),
    "retry-my-posts": () => loadMyPosts(),
    "retry-chat": () => {
      const body = $("#chatBody");
      if (body) delete body.dataset.sig;
      refreshChatMessages(true);
    },
    "retry-comments": (el) => {
      const post = el.closest(".post");
      if (!post) return;
      const box = post.querySelector(".comments");
      if (box) delete box.dataset.loaded;
      loadComments(post, el.dataset.id);
    },
    match: () => doMatch(),
    "toggle-menu": (el) => toggleCardMenu(el),
    "open-profile": (el) => openProfile(el.dataset.id),
    "open-chat": (el) => openChat(el.dataset.id, el.dataset.name),
    "back-convs": () => backToConvs(),
    follow: (el) => toggleFollow(el),
    block: (el) => toggleBlock(el),
    "report-user": (el) => reportUser(el),
    "copy-code": (el) => copyCode(el),
    "open-post": (el) => openPost(el.dataset.id),
    "zoom-image": (el) => zoomImage(el),
    "open-follows": (el) => openFollows(el.dataset.id, el.dataset.tab),
    "follows-tab": (el) => {
      const entry = modalLayerOf(el);
      if (entry) renderFollows(entry, el.dataset.tab);
    },
    like: (el) => toggleLike(el),
    "toggle-comments": (el) => toggleComments(el),
    "delete-post": (el) => deletePost(el),
    "remove-post-image": () => removePostImage(),
    "auth-mode": (el) => switchAuthMode(el.dataset.mode),
    "toggle-password": (el) => togglePassword(el),
    "refresh-captcha": () => loadCaptcha(),
    "edit-profile": () => openEditProfile(),
    "change-password": () => openPasswordModal(),
    logout: () => logout(),
    "delete-account": () => openDeleteModal(),
    "pick-tag": (el) => pickTag(el),
    "pick-color": (el) => pickColor(el),
    "remove-avatar": () => {
      state.pickedAvatarImage = "";
      updateAvatarPreview();
    },
    "modal-close": (el) => {
      const entry = modalLayerOf(el);
      if (entry && entry.dismissible) popModal(entry);
    },
    "admin-act": (el) => adminAct(el),
  };

  document.addEventListener("click", (event) => {
    const backdrop = event.target.closest("[data-modal-backdrop]");
    if (backdrop) {
      const entry = modalLayerOf(backdrop);
      if (entry && entry.dismissible) popModal(entry);
      return;
    }
    const el = event.target.closest("[data-action]");
    if (!el) {
      closeCardMenus();
      closeThemeMenu();
      return;
    }
    const action = el.dataset.action;
    if (action !== "toggle-menu") closeCardMenus();
    if (action !== "toggle-theme" && action !== "set-theme") closeThemeMenu();
    if (el.disabled || el.dataset.busy === "1") return;
    const fn = actions[action];
    if (fn) fn(el, event);
  });

  document.addEventListener("submit", (event) => {
    const form = event.target.closest("form[data-form]");
    if (!form) return;
    event.preventDefault();
    switch (form.dataset.form) {
      case "auth": doAuth(form); break;
      case "post": sendPost(form); break;
      case "comment": sendComment(form); break;
      case "chat": sendChat(form); break;
      case "profile": saveProfile(form); break;
      case "password": doChangePassword(form); break;
      case "delete-account": doDeleteAccount(form); break;
      case "admin-token": saveAdminToken(form); break;
      default: break;
    }
  });

  document.addEventListener("input", (event) => {
    const el = event.target;
    switch (el.id) {
      case "cardSearch": {
        state.filterQ = el.value;
        const clearBtn = $("#cardSearchClear");
        if (clearBtn) clearBtn.hidden = !el.value;
        debouncedLoadCards();
        break;
      }
      case "postSearch":
        state.postQ = el.value;
        debouncedLoadPosts();
        break;
      case "postInput":
        state.draft.content = el.value;
        updateComposerState(el);
        break;
      case "a-username":
        state.authUsername = el.value;
        break;
      case "f-nickname":
        updateAvatarPreview();
        break;
      default: break;
    }
  });

  document.addEventListener("focusin", (event) => {
    if (event.target.id === "postInput") {
      const form = event.target.closest(".composer");
      if (form) form.classList.add("open");
    }
  });

  document.addEventListener("change", (event) => {
    if (event.target.id === "postImageInput") pickPostImage(event.target);
    if (event.target.id === "avatarInput") pickAvatar(event.target);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (modalStack.length) {
        event.preventDefault();
        closeTopModal();
      } else {
        closeCardMenus();
        closeThemeMenu(true);
      }
      return;
    }
    if (event.key === "Tab" && modalStack.length) {
      trapFocus(event);
      return;
    }
    if ((event.key === "Enter" || event.key === " ") && event.target.matches('[data-action][role="button"]')) {
      event.preventDefault();
      event.target.click();
    }
  });

  window.addEventListener("popstate", () => {
    const view = location.hash.replace(/^#/, "");
    if (isKnownView(view)) show(view, { updateHash: false, scroll: false });
  });

  /* ==================== 初始化 ==================== */
  async function init() {
    initTheme();
    renderFilterChips();
    loadDraft();
    renderNav();
    renderTopActions();
    await refreshMe();
    const hashView = location.hash.replace(/^#/, "");
    const initial = isKnownView(hashView) ? hashView : "plaza";
    show(initial, { scroll: false, updateHash: false });
    history.replaceState(null, "", "#" + initial);
    loadStats();
    setInterval(() => refreshMe(), 30000);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) refreshMe();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();

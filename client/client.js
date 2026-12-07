/**
 * dsh-advanced-module-plugin-switcher v0.1 — a quick plugin switcher above the composer (hand-written client).
 *
 * A line above the message box reads "N plugins enabled"; clicking it opens a small popup listing the
 * installed plugins with a switch each. It uses the shipped plugin manager (`remote.pluginManager`), the same
 * calls the Plugins page makes, so a switch here is exactly a switch there.
 *
 * Wire format: window.__ModuleLoader__.load({ id, factory(require) }).
 */
window.__ModuleLoader__.load({ id: "dsh-advanced-module-plugin-switcher", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;

const React = require("react");
const h = React.createElement;
let ReactDOM = null;
try { ReactDOM = require("react-dom"); } catch (e) { /* the line then sits in the dock instead */ }

const NAME = "dsh-advanced-module-plugin-switcher";
const STORAGE_KEY = "dsh-advanced-module-plugin-switcher";
const DEFAULTS = { enabled: true, above: true, hideOfficial: false };
function loadCfg() {
  try { const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null"); if (raw && typeof raw === "object") return { ...DEFAULTS, ...raw }; } catch (e) { /* defaults */ }
  return { ...DEFAULTS };
}
let cfg = loadCfg();
const cfgListeners = new Set();
function saveCfg(next) {
  cfg = { ...cfg, ...next };
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg)); } catch (e) { /* blocked */ }
  cfgListeners.forEach((fn) => fn(cfg));
}
const useCfg = () => { const [c, set] = React.useState(cfg); React.useEffect(() => { cfgListeners.add(set); return () => { cfgListeners.delete(set); }; }, []); return c; };

const T = {
  ja: { count: (n) => n + "個のプラグインが有効", none: "有効なプラグインなし", title: "プラグイン", search: "検索", none2: "該当なし", restart: "再起動すると反映されます", failed: "切り替えに失敗しました", ro: "切り替えできません", err: "読み込みエラー", all: "すべて", on: "有効", off: "無効", open: "プラグインページを開く", loading: "読み込み中…", official: "DSH 公式", local: "ローカル", npm: "npm", by: "提供元", nodesc: "説明なし" },
  en: { count: (n) => n + (n === 1 ? " plugin enabled" : " plugins enabled"), none: "No plugins enabled", title: "Plugins", search: "Search", none2: "No matches", restart: "Takes effect after a restart", failed: "Could not switch it", ro: "Cannot be switched", err: "Failed to load", all: "All", on: "On", off: "Off", open: "Open the Plugins page", loading: "Loading…", official: "DSH official", local: "Local", npm: "npm", by: "Source", nodesc: "No description" },
};
const lang = () => ((document.documentElement.lang || navigator.language || "ja").toLowerCase().startsWith("ja") ? "ja" : "en");

// ---- the plugin store ----------------------------------------------------------------------------

let pm = null; // ctx.remote.pluginManager
const store = { bundles: null, error: false, busy: new Set(), notes: {}, want: {}, listeners: new Set() };
const emit = () => store.listeners.forEach((fn) => fn({}));

function textOf(v) {
  if (!v) return "";
  if (typeof v === "string") return v;
  if (typeof v === "object") { const l = lang(); return textOf(v[l] || v.en || v[Object.keys(v)[0]]); }
  return "";
}
function shortName(n) { return String(n).replace(/^@deepseek-ai\/dsh-/, "").replace(/^@[^/]+\//, "").replace(/^dsh-advanced-module-/, "").replace(/^dsh-/, "").replace(/-/g, " "); }
function labelOf(b) {
  const m = b.meta || {};
  const title = textOf(m.title);
  return title && title !== b.name ? title : shortName(b.name);
}
function originOf(b, t) {
  if (b.official) return t.official;
  const m = /^@([^/]+)\//.exec(b.name);
  const src = b.source || "";
  if (/^(link:|file:|[A-Za-z]:[\/]|\/|\.)/.test(src)) return t.local;
  if (m) return "@" + m[1];
  return src ? t.npm : t.local;
}
function describe(b) { const m = b.meta || {}; return textOf(m.description) || textOf(b.description) || ""; }
function listed(b) { return b.enabled || b.installed || b.listedByDefault !== false; }

let loading = null;
async function refresh() {
  if (!pm) return;
  if (loading) return loading;
  loading = (async () => {
    try {
      const r = await pm.listBundles();
      if (r && r.ok) {
        store.bundles = r.value; store.error = false;
        // A switch the Host is still applying reads as its old state for a moment: keep what was asked until it agrees.
        const now = Date.now();
        for (const name of Object.keys(store.want)) {
          const w = store.want[name], b = store.bundles.find((x) => x.name === name);
          if (!b || b.enabled === w.on || now > w.until) delete store.want[name]; else b.enabled = w.on;
        }
      } else store.error = true;
    } catch (e) { store.error = true; }
    loading = null; emit();
  })();
  return loading;
}

async function setEnabled(name, on) {
  if (!pm || store.busy.has(name)) return;
  store.busy.add(name);
  const b = store.bundles && store.bundles.find((x) => x.name === name);
  const was = b ? b.enabled : !on;
  if (b) b.enabled = on; // optimistic
  delete store.notes[name];
  store.want[name] = { on, until: Date.now() + 15000 };
  emit();
  try {
    const r = await pm.setBundleEnabled(name, on);
    if (!r || !r.ok) { if (b) b.enabled = was; delete store.want[name]; store.notes[name] = "failed"; }
    else if (r.value && r.value.application === "restart-required") store.notes[name] = "restart";
  } catch (e) { if (b) b.enabled = was; delete store.want[name]; store.notes[name] = "failed"; }
  store.busy.delete(name);
  emit();
  [500, 2000, 5000].forEach((ms) => setTimeout(refresh, ms));
}

function useStore() {
  const [, set] = React.useState(0);
  React.useEffect(() => { const f = () => set((n) => n + 1); store.listeners.add(f); return () => { store.listeners.delete(f); }; }, []);
  return store;
}

// ---- styles --------------------------------------------------------------------------------------

function styleOnce() {
  if (document.getElementById("dsh-plugin-switcher-style")) return;
  const s = document.createElement("style");
  s.id = "dsh-plugin-switcher-style";
  s.textContent = [
    ".dsh-psw-host{display:flex;justify-content:flex-start;padding:0 6px 4px}",
    ".dsh-psw-wrap{position:relative;display:inline-block}",
    ".dsh-psw-btn{all:unset;box-sizing:border-box;cursor:pointer;font-size:12px;line-height:1.5;opacity:.7;padding:1px 6px;border-radius:6px;display:inline-flex;align-items:center;gap:4px}",
    ".dsh-psw-btn:hover,.dsh-psw-btn[aria-expanded=true]{opacity:1;background:rgba(127,127,127,.16)}",
    ".dsh-psw-btn{background:var(--dsh-psw-bg,rgba(127,127,127,.08));-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}",
    ".dsh-psw-btn:focus-visible{outline:2px solid #5a8cff}",
    ".dsh-psw-pop{position:absolute;left:0;bottom:calc(100% + 6px);z-index:60;width:380px;max-width:calc(100vw - 24px);max-height:min(420px,60vh);display:flex;flex-direction:column;border-radius:10px;border:1px solid rgba(127,127,127,.35);background:var(--dsh-popover-bg,Canvas);color:CanvasText;box-shadow:0 8px 28px rgba(0,0,0,.35);font:13px/1.4 system-ui,sans-serif;overflow:hidden}",
    ".dsh-psw-head{display:flex;gap:6px;align-items:center;padding:8px 10px 6px}",
    ".dsh-psw-head input{flex:1;min-width:0;box-sizing:border-box;font:inherit;padding:4px 8px;border-radius:6px;border:1px solid rgba(127,127,127,.4);background:transparent;color:inherit}",
    ".dsh-psw-head button{all:unset;cursor:pointer;font-size:11px;opacity:.65;padding:2px 6px;border-radius:5px}",
    ".dsh-psw-head button:hover{opacity:1;background:rgba(127,127,127,.18)}",
    ".dsh-psw-list{overflow:auto;padding:2px 4px 6px}",
    ".dsh-psw-row{display:flex;align-items:center;gap:8px;padding:5px 6px;border-radius:7px}",
    ".dsh-psw-row:hover{background:rgba(127,127,127,.12)}",
    ".dsh-psw-name{flex:1;min-width:0}",
    ".dsh-psw-name b{display:block;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".dsh-psw-name small{display:block;font-size:11px;opacity:.6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".dsh-psw-desc{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:11.5px;line-height:1.35;opacity:.75;margin:1px 0 2px}",
    ".dsh-psw-row{align-items:flex-start}.dsh-psw-sw{margin-top:3px}",
    ".dsh-psw-name small.warn{color:#e2a23f;opacity:1}",
    ".dsh-psw-name small.bad{color:#d9534f;opacity:1}",
    ".dsh-psw-sw{all:unset;cursor:pointer;position:relative;flex:none;width:30px;height:18px;border-radius:9px;background:rgba(127,127,127,.45);transition:background .15s}",
    ".dsh-psw-sw::after{content:'';position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;transition:transform .15s}",
    ".dsh-psw-sw[aria-checked=true]{background:#3b82f6}",
    ".dsh-psw-sw[aria-checked=true]::after{transform:translateX(12px)}",
    ".dsh-psw-sw[disabled]{opacity:.45;cursor:default}",
    ".dsh-psw-sw:focus-visible{outline:2px solid #5a8cff;outline-offset:2px}",
    ".dsh-psw-empty{padding:14px;text-align:center;opacity:.6}",
    // Narrow screens: the popup is pinned to the viewport (it cannot hang off the line's left edge), switches get a finger-sized hit area.
    "@media (max-width:720px){.dsh-psw-pop{position:fixed;left:8px;right:8px;width:auto;max-width:none;max-height:min(70vh,calc(100vh - 160px))}}",
    "@media (pointer:coarse){.dsh-psw-btn{padding:6px 10px;font-size:13px}.dsh-psw-head input{padding:8px 10px;font-size:16px}.dsh-psw-head button{padding:8px 12px;font-size:14px}.dsh-psw-row{padding:8px 6px}.dsh-psw-sw{width:44px;height:26px;border-radius:13px}.dsh-psw-sw::after{width:20px;height:20px;top:3px;left:3px}.dsh-psw-sw[aria-checked=true]::after{transform:translateX(18px)}}",
  ].join("\n");
  document.head.appendChild(s);
}

// ---- the line and its popup ----------------------------------------------------------------------

function Popup(props) {
  const t = T[lang()];
  const st = useStore();
  const c = useCfg();
  const [q, setQ] = React.useState("");
  const input = React.useRef(null);
  React.useEffect(() => { if (input.current) input.current.focus(); refresh(); }, []);
  const all = (st.bundles || []).filter(listed).filter((b) => !(c.hideOfficial && b.official));
  const ql = q.trim().toLowerCase();
  const rows = all.filter((b) => !ql || (labelOf(b) + " " + b.name + " " + describe(b)).toLowerCase().includes(ql))
    .sort((a, b) => (b.enabled - a.enabled) || labelOf(a).localeCompare(labelOf(b)));
  const pop = React.useRef(null);
  // Fixed positioning on a phone: sit just above the line, measured from the viewport bottom.
  React.useLayoutEffect(() => {
    const el = pop.current;
    const anchor = el && el.parentElement && el.parentElement.querySelector(".dsh-psw-btn");
    if (!el || !anchor) return undefined;
    const place = () => {
      if (getComputedStyle(el).position === "fixed") el.style.bottom = Math.max(8, window.innerHeight - anchor.getBoundingClientRect().top + 6) + "px";
      else el.style.bottom = "";
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, []);
  return h("div", { ref: pop, className: "dsh-psw-pop", role: "dialog", "aria-label": t.title, onKeyDown: (e) => { if (e.key === "Escape") { e.stopPropagation(); props.close(); } } },
    h("div", { className: "dsh-psw-head" },
      h("input", { ref: input, value: q, placeholder: t.search, onChange: (e) => setQ(e.target.value) }),
      h("button", { type: "button", title: t.open, onClick: () => { props.close(); openPluginsPage(); } }, "⚙")),
    h("div", { className: "dsh-psw-list" },
      !st.bundles ? h("div", { className: "dsh-psw-empty" }, st.error ? t.err : t.loading)
        : rows.length === 0 ? h("div", { className: "dsh-psw-empty" }, t.none2)
          : rows.map((b) => {
            const note = st.notes[b.name];
            const ro = !!b.readOnlyReason;
            const warn = note === "failed" ? h("small", { className: "bad" }, t.failed)
              : note === "restart" ? h("small", { className: "warn" }, t.restart)
                : b.error ? h("small", { className: "bad" }, t.err)
                  : ro ? h("small", { className: "warn" }, t.ro) : null;
            const desc = describe(b);
            const meta = [b.version ? "v" + b.version : "", originOf(b, t)].filter(Boolean).join(" · ");
            return h("div", { className: "dsh-psw-row", key: b.name },
              h("div", { className: "dsh-psw-name", title: [labelOf(b), b.name, t.by + ": " + originOf(b, t), desc].filter(Boolean).join(" / ") },
                h("b", null, labelOf(b)),
                h("span", { className: "dsh-psw-desc" }, desc || t.nodesc),
                h("small", null, meta),
                warn),
              h("button", { type: "button", role: "switch", className: "dsh-psw-sw", "aria-checked": b.enabled ? "true" : "false", "aria-label": labelOf(b), disabled: ro || st.busy.has(b.name), onClick: () => setEnabled(b.name, !b.enabled) }));
          })));
}

function openPluginsPage() {
  const btn = [...document.querySelectorAll("nav button, [role=navigation] button, button")].find((e) => /^(プラグイン|Plugins)$/.test((e.textContent || "").trim()) && e.closest("nav, aside, [class*=sidebar]"));
  if (btn) btn.click();
}

function Switcher() {
  const t = T[lang()];
  const st = useStore();
  const [open, setOpen] = React.useState(false);
  const wrap = React.useRef(null);
  React.useEffect(() => { refresh(); const iv = setInterval(() => { if (!document.hidden) refresh(); }, 30000); return () => clearInterval(iv); }, []);
  React.useEffect(() => {
    if (!open) return;
    const away = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false); };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [open]);
  const n = (st.bundles || []).filter((b) => b.enabled).length;
  const label = !st.bundles ? "…" : n === 0 ? t.none : t.count(n);
  return h("div", { className: "dsh-psw-wrap", ref: wrap },
    open ? h(Popup, { close: () => setOpen(false) }) : null,
    h("button", { type: "button", className: "dsh-psw-btn", "aria-expanded": open ? "true" : "false", "aria-haspopup": "dialog", onClick: () => setOpen((o) => !o) }, label));
}

/** Where the line lives: above the composer card when the app has one and react-dom can portal there, else in the dock. */
function Mount() {
  const c = useCfg();
  const [host, setHost] = React.useState(null);
  React.useEffect(() => {
    styleOnce();
    if (!c.enabled || !c.above || !ReactDOM || !ReactDOM.createPortal) { setHost(null); return; }
    let el = null;
    const place = () => {
      const card = document.querySelector("[data-composer-card]");
      if (!card || !card.parentElement) { if (el && el.isConnected) { /* keep until the card is back */ } return; }
      if (!el) { el = document.createElement("div"); el.className = "dsh-psw-host"; el.setAttribute("data-dsh-plugin-switcher", ""); setHost(el); }
      if (el.nextSibling !== card || el.parentElement !== card.parentElement) card.parentElement.insertBefore(el, card);
    };
    place();
    const iv = setInterval(place, 800);
    // The app re-renders its columns often (every streamed token): look again at most every 250 ms.
    let queued = false;
    const soon = () => { if (queued) return; queued = true; setTimeout(() => { queued = false; place(); }, 250); };
    const mo = window.MutationObserver ? new MutationObserver(soon) : null;
    if (mo) mo.observe(document.body, { childList: true, subtree: true });
    return () => { clearInterval(iv); if (mo) mo.disconnect(); if (el) el.remove(); setHost(null); };
  }, [c.enabled, c.above]);
  if (!c.enabled) return null;
  if (c.above && ReactDOM && ReactDOM.createPortal) return host ? ReactDOM.createPortal(h(Switcher), host) : null;
  return h("div", { className: "dsh-psw-host" }, h(Switcher));
}

// ---- panel ---------------------------------------------------------------------------------------

const PT = {
  ja: { enabled: "チャット欄にプラグインの切り替えを表示する", above: "チャット欄の上に置く（オフなら下のステータス行）", official: "公式プラグインを一覧から隠す", note: "「N個のプラグインが有効」を押すと小さなリストが開き、スイッチで即座に有効/無効を切り替えられます。プラグインページと同じ操作です（再起動が必要なものは注記が出ます）。" },
  en: { enabled: "Show the plugin switcher by the composer", above: "Put it above the composer (off: in the status row below)", official: "Hide official plugins from the list", note: "Click \"N plugins enabled\" for a small list; the switches enable or disable at once, as on the Plugins page (a note shows when a restart is needed)." },
};
function Panel() {
  const t = PT[lang()];
  const c = useCfg();
  const row = (key, label) => h("label", { style: { display: "flex", gap: 6, alignItems: "center", marginTop: 6 } }, h("input", { type: "checkbox", checked: !!c[key], onChange: (e) => saveCfg({ [key]: e.target.checked }) }), label);
  return h("div", { style: { font: "13px/1.6 system-ui, sans-serif", margin: "12px 0", maxWidth: 640 } },
    row("enabled", t.enabled), row("above", t.above), row("hideOfficial", t.official),
    h("div", { style: { opacity: 0.65, fontSize: 11, marginTop: 10 } }, t.note));
}

// ---- wiring --------------------------------------------------------------------------------------

const inject = ["slots", "remote", "remote.pluginManager"];

function apply(ctx) {
  pm = ctx.remote.pluginManager;
  window.__DSH_PLUGIN_SWITCHER__ = { refresh, store, setEnabled };
  ctx.slots.inject("conversation.composer.dock", () => ctx.slots.register({ name: "conversation.composer.dock", id: "plugin-switcher", order: 0, label: () => "plugins" }, Mount));
  ctx.slots.inject("plugins.bundle.config", () => ctx.slots.register({ name: "plugins.bundle.config", key: NAME }, Panel));
}

exports.name = NAME;
exports.inject = inject;
exports.apply = apply;
return module.exports;
} });

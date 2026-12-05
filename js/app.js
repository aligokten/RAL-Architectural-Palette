/* RAL Stüdyo — uygulama mantığı */
(function () {
  "use strict";
  const R = window.RAL;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nf = (n) => n.toLocaleString("tr-TR");
  const FINE = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  const FAMILIES = [
    ["all", "Tümü", "#16161A"], ["1", "Sarı & bej", "#E49E00"], ["2", "Turuncu", "#E75B12"], ["3", "Kırmızı", "#C1121C"],
    ["4", "Mor", "#904684"], ["5", "Mavi", "#2874B2"], ["6", "Yeşil", "#3E753B"], ["7", "Gri", "#6B716F"],
    ["8", "Kahve", "#79553C"], ["9", "Beyaz / siyah", "#D4D4D8"]
  ];
  const SYSTEMS = [["all", "Tüm RAL"], ["classic", "Classic"], ["design", "Design+"], ["effect", "Effect"]];
  const MODES = [
    ["interior", "60-30-10 iç mekan", "%60 duvar/ana yüzey, %30 mobilya ve %10 vurgu dengesiyle mimari palet kurar."],
    ["monochrome", "Monokromatik", "Aynı ton ailesinde açıktan koyuya beş kademe üretir."],
    ["analogous", "Analog", "Renk çemberinde ana renge komşu (±35°) sakin tonları eşleştirir."],
    ["complementary", "Tamamlayıcı", "180° zıt vurguyu dengeleyici nötrlerle birleştirir."],
    ["split", "Bölünmüş zıt", "150° ve 210° açılarla yüksek ama yormayan kontrast kurar."],
    ["triadic", "Üçlü uyum", "120° aralıklı üç ton + iki dengeleyici nötr seçer."],
    ["neutral", "Mimari nötr", "Seçili rengi beyaz, taş grisi, ahşap ve koyu metal tonlarıyla tamamlar."]
  ];
  const QUICK = ["7016", "1013", "6011", "8004", "5020", "3016", "7035", "9010"];
  const ROOM_ROLES = ["wall", "sofa", "accent", "trim", "floor"];
  const SURFACE = { wall: "Duvar & halı", sofa: "Koltuk", accent: "Yastık, vazo & vurgu", trim: "Doğrama, dolap & sehpa", floor: "Zemin & berjer" };
  const LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  const UNLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/></svg>';

  const state = {
    tab: "studio",
    base: "7016", mode: "interior", variation: 0, robotSystem: "all", palette: [], roomOffset: 0,
    extractSystem: "all", extractCount: 5, dedupe: true, image: null, imageName: "", extracted: [], pins: [],
    system: "all", family: "all", sort: "code", search: "", nearest: null, limit: 120, catView: "grid",
    modal: null, saved: []
  };
  try { state.saved = JSON.parse(localStorage.getItem("ral_studio_saved_v1") || "[]") || []; } catch (e) { state.saved = []; }
  let room = null, lab = null;

  /* ---------------- Yardımcılar ---------------- */
  let toastT = 0;
  function toast(msg) {
    const el = $("toast"); el.textContent = msg; el.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("show"), 2200);
  }
  function copy(text, label) {
    const ok = () => toast(label || "Kopyalandı");
    const fallback = () => {
      const ta = document.createElement("textarea"); ta.value = text; ta.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); ok(); } catch (e) { toast("Kopyalanamadı"); }
      ta.remove();
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(ok, fallback); else fallback();
  }
  function download(href, name) {
    const a = document.createElement("a"); a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }
  /* Tuvali eşzamanlı olarak Blob'a çevirir: iOS Safari, kullanıcı dokunuşundan kopan (asenkron) kaydetme isteklerini yok sayar */
  function canvasBlob(cv) {
    const bin = atob(cv.toDataURL("image/png").split(",")[1]), buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    return new Blob([buf], { type: "image/png" });
  }
  const TOUCH = window.matchMedia("(pointer: coarse)").matches;
  /* Dosyayı kaydeder. Telefonda paylaşım sayfasını açar (Fotoğraflar'a / Dosyalar'a kaydet); olmazsa normal indirmeye düşer. */
  function saveFile(blob, name, msg) {
    const viaLink = () => {
      const u = URL.createObjectURL(blob); download(u, name); toast(msg);
      setTimeout(() => URL.revokeObjectURL(u), 120000);   // iOS indirmeyi onaydan sonra başlatır; adresi erken silme
    };
    let file = null;
    try { file = new File([blob], name, { type: blob.type }); } catch (e) { /* eski tarayıcı */ }
    if (TOUCH && file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file] }).then(() => toast(msg), (err) => { if (!err || err.name !== "AbortError") viaLink(); });
    } else viaLink();
  }
  function deClass(de) { return de < 2 ? ["a", "Mükemmel"] : de < 3.5 ? ["b", "Çok yakın"] : de < 5 ? ["c", "Benzer"] : ["d", "Referans"]; }
  function deBadge(de) { const d = deClass(de); return `<span class="de ${d[0]}">ΔE ${de.toFixed(1)} · ${d[1]}</span>`; }
  function setPressed(container, attr, value) {
    container.querySelectorAll("[" + attr + "]").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute(attr) === value)));
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else { ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  }

  /* Kartlarda işaretçiyi izleyen 3D eğim */
  function tilt(container, sel) {
    if (!FINE) return;
    let cur = null;
    const reset = () => { if (cur) { cur.style.setProperty("--rx", "0deg"); cur.style.setProperty("--ry", "0deg"); cur = null; } };
    container.addEventListener("pointermove", (e) => {
      const card = e.target.closest(sel);
      if (card !== cur) reset();
      if (!card) return;
      cur = card;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--ry", (((e.clientX - r.left) / r.width - 0.5) * 16).toFixed(2) + "deg");
      card.style.setProperty("--rx", ((0.5 - (e.clientY - r.top) / r.height) * 14).toFixed(2) + "deg");
    });
    container.addEventListener("pointerleave", reset);
  }

  /* ---------------- Sekmeler ---------------- */
  function moveInk() {
    const btn = document.querySelector('.tabs [aria-selected="true"]'), ink = $("tabInk");
    if (!btn) return;
    ink.style.width = btn.offsetWidth + "px"; ink.style.transform = `translateX(${btn.offsetLeft}px)`;
  }
  function switchTab(tab) {
    state.tab = tab;
    document.querySelectorAll(".view").forEach((v) => {
      const on = v.id === "view-" + tab; v.hidden = !on; v.classList.toggle("is-active", on);
    });
    document.querySelectorAll(".tabs [data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
    moveInk();
    if (tab === "photo" && !state.image) loadSample("living");
    if (tab === "catalog") renderCatalog();
    if (tab === "saved") renderSaved();
    window.scrollTo({ top: 0 });
  }

  /* ---------------- Stüdyo: palet üretimi ---------------- */
  function generate(keepLocks) {
    const base = R.BY_CODE[state.base] || R.ALL[0];
    const h = base.hsl[0], s = base.hsl[1], l = base.hsl[2], v = state.variation;
    const hj = v % 3 === 0 ? 0 : v % 3 === 1 ? 12 : -12, lj = v % 2 === 0 ? 0 : 7;
    const hsl = R.hslToRgb;
    let t;
    switch (state.mode) {
      case "monochrome":
        t = [["En açık ton", hsl(h, Math.max(8, s * 0.5), 88 - lj)], ["Ana renk", base], ["Koyu vurgu", hsl(h, Math.max(10, s * 0.65), Math.max(14, 20 + lj))],
          ["Derin ton", hsl(h, Math.min(85, s * 1.05), Math.max(24, l - 18))], ["Yumuşak ara ton", hsl(h, Math.max(12, s * 0.75), 68)]];
        break;
      case "analogous":
        t = [["Açık dengeleyici", hsl(h + 35, Math.min(20, s * 0.4 + 5), 86 - lj)], ["Ana renk", base], ["Sol komşu (−35°)", hsl(h - 35 + hj, Math.max(20, s * 0.9), Math.min(72, l + 10))],
          ["Yakın komşu (+20°)", hsl(h + 20 + hj, Math.max(18, s), Math.max(25, l - 5))], ["Yakın komşu (−18°)", hsl(h - 18 + hj, Math.max(18, s), l)]];
        break;
      case "complementary":
        t = [["Nötr köprü", hsl(h, 8, 84 - lj)], ["Ana renk", base], ["Tamamlayıcı (180°)", hsl(h + 180 + hj, Math.max(32, Math.min(75, s + 15)), Math.max(35, Math.min(62, l + 5)))],
          ["Tamamlayıcı koyu", hsl(h + 180 + hj, Math.max(25, s * 0.8), Math.max(20, l - 16))], ["Ana renk açık", hsl(h, Math.max(12, s * 0.55), Math.min(86, l + 28))]];
        break;
      case "split":
        t = [["Açık nötr zemin", hsl(h + 180, 10, 88 - lj)], ["Ana renk", base], ["Bölünmüş zıt (150°)", hsl(h + 150 + hj, Math.max(30, s + 10), Math.max(35, Math.min(62, l + 4)))],
          ["Koyu çerçeve", hsl(h, 12, 22 + lj)], ["Bölünmüş zıt (210°)", hsl(h + 210 + hj, Math.max(30, s + 10), Math.max(35, Math.min(62, l - 4)))]];
        break;
      case "triadic":
        t = [["Sıcak açık nötr", hsl(40, 16, 89 - lj)], ["Ana renk", base], ["Üçlü uyum (+120°)", hsl(h + 120 + hj, Math.max(28, s + 8), Math.max(36, Math.min(64, l + 5)))],
          ["Dengeleyici gri", hsl(h, 10, 44 + lj)], ["Üçlü uyum (+240°)", hsl(h + 240 + hj, Math.max(28, s + 8), Math.max(36, Math.min(64, l - 5)))]];
        break;
      case "neutral": {
        const warm = h < 70 || h > 300;
        t = [["Mimari beyaz", warm ? [242, 237, 224] : [245, 248, 244]], ["Ana renk", base], ["Ahşap / toprak tonu", hsl(28 + hj, 34, 46)],
          ["Koyu metal doğrama", hsl(warm ? 25 : 205, 10, 22 + lj)], ["Taş / beton grisi", hsl(warm ? 45 : 205, 8, 66 - lj)]];
        break;
      }
      default: {
        const dark = l < 42;
        t = [["%60 ana yüzey", hsl(h + 15, Math.min(18, s * 0.35 + 6), (dark ? 86 : 90) - lj)], ["%30 ana mobilya", base],
          ["%10 vurgu", hsl(h + 165 + hj, Math.max(35, Math.min(68, s + 20)), Math.max(36, Math.min(58, 50 - lj / 2)))],
          ["Doğrama / kontrast", hsl(h, Math.min(14, s * 0.25 + 4), dark ? 68 : 26)], ["Destekleyici doku", hsl(h + 32 + hj, Math.max(15, Math.min(45, s * 0.7 + 10)), dark ? 55 : 42)]];
      }
    }
    const prev = state.palette, used = new Set(), next = [];
    t.forEach((x, i) => {
      if (keepLocks && prev[i] && prev[i].locked) used.add(prev[i].color.code);
      else if (!Array.isArray(x[1])) used.add(x[1].code);
    });
    t.forEach((x, i) => {
      if (keepLocks && prev[i] && prev[i].locked) { next.push({ role: x[0], color: prev[i].color, locked: true }); return; }
      if (!Array.isArray(x[1])) { next.push({ role: x[0], color: x[1], locked: false }); return; }
      const m = R.nearest(x[1], 4, used, state.robotSystem);
      const c = (m[Math.min(v % 2, m.length - 1)] || m[0] || { color: R.ALL[0] }).color;
      used.add(c.code); next.push({ role: x[0], color: c, locked: false });
    });
    state.palette = next;
    renderStudio(true);
  }

  function slotRole(i) { return ROOM_ROLES[(((i - state.roomOffset) % 5) + 5) % 5]; }
  function roleSlot(role) { return state.palette[(ROOM_ROLES.indexOf(role) + state.roomOffset) % 5]; }

  function syncRoom(instant) {
    const p = state.palette; if (p.length < 5) return;
    const root = document.documentElement.style;
    p.slice(0, 4).forEach((s, i) => root.setProperty("--orb" + (i + 1), s.color.hex));
    if (!room) return;
    const colors = {}; ROOM_ROLES.forEach((r) => (colors[r] = roleSlot(r).color.hex));
    room.setColors(colors, instant);
  }

  function renderStudio(animate) {
    const base = R.BY_CODE[state.base];
    $("baseChip").style.background = base.hex;
    $("baseSearch").value = `${base.fullCode} — ${base.tr}`;
    const mode = MODES.find((m) => m[0] === state.mode);
    $("modeTag").textContent = mode ? mode[1] : "Fotoğraftan";
    $("harmonyDesc").textContent = mode ? mode[2] : "Palet fotoğraftan çıkarıldı. Bir algoritma seçerseniz koltuk rengi ana renk kabul edilerek yeniden üretilir.";
    setPressed($("harmonyModes"), "data-mode", state.mode);
    const wrap = $("paletteCards");
    wrap.innerHTML = state.palette.map((slot, i) => {
      const c = slot.color;
      const alts = R.nearest(c.rgb, 3, new Set(state.palette.map((s) => s.color.code)), state.robotSystem);
      return `<article class="pcard" style="--i:${animate ? i : 0}">
        <div class="pcard-color" data-open="${esc(c.code)}" style="background:${c.hex};color:${c.textCol}">
          <span class="role">${esc(slot.role)}</span>
          <div><b>${esc(c.fullCode)}</b><span>${esc(c.tr)}${c.en !== c.tr ? " · " + esc(c.en) : ""}</span></div>
        </div>
        <button class="lock" data-lock="${i}" aria-pressed="${slot.locked}" title="${slot.locked ? "Kilidi aç" : "Rengi kilitle"}" aria-label="Rengi kilitle">${slot.locked ? LOCK : UNLOCK}</button>
        <div class="pcard-foot">
          <div class="row"><button class="mono" data-copy="${esc(c.fullCode + " " + c.hex)}">${c.hex}</button><span class="grow"></span><span class="note">3D: ${SURFACE[slotRole(i)]}</span></div>
          <div class="alts"><span>Yakın ton</span>${alts.map((a) => `<button data-swap="${i}" data-code="${esc(a.color.code)}" style="background:${a.color.hex}" title="${esc(a.color.fullCode + " " + a.color.tr)} · ΔE ${a.de.toFixed(1)}" aria-label="${esc(a.color.fullCode)} ile değiştir"></button>`).join("")}</div>
        </div>
      </article>`;
    }).join("");
    syncRoom(false);
  }

  function setBase(code, resetMode) {
    if (!R.BY_CODE[code]) return;
    state.base = code; state.variation = 0;
    if (resetMode || state.mode === "photo") state.mode = state.mode === "photo" ? "interior" : state.mode;
    generate(false);
  }

  /* Ana renk arama kutusu */
  function initCombo() {
    const input = $("baseSearch"), list = $("baseList");
    let items = [], idx = 0;
    const close = () => { list.hidden = true; };
    const render = () => {
      const q = input.value.trim().toLocaleLowerCase("tr-TR").replace(/^ral\s*/, "");
      const pool = R.POOLS[state.robotSystem];
      const rgb = R.BY_CODE[input.value.trim()] ? null : R.parseColor(input.value);
      if (rgb) items = R.nearest(rgb, 8, null, state.robotSystem).map((m) => ({ c: m.color, de: m.de }));
      else {
        items = [];
        for (let i = 0; i < pool.length && items.length < 40; i++) if (!q || pool[i].search.includes(q)) items.push({ c: pool[i] });
        items.sort((a, b) => (b.c.code.toLowerCase().startsWith(q) ? 1 : 0) - (a.c.code.toLowerCase().startsWith(q) ? 1 : 0));
        items = items.slice(0, 10);
      }
      idx = 0;
      list.innerHTML = items.length
        ? items.map((it, i) => `<li role="option" data-code="${esc(it.c.code)}" aria-selected="${i === 0}"><i style="background:${it.c.hex}"></i><span>${esc(it.c.fullCode)} — ${esc(it.c.tr)}</span><small>${it.de != null ? "ΔE " + it.de.toFixed(1) : it.c.sysLabel.replace("RAL ", "")}</small></li>`).join("")
        : '<li aria-disabled="true"><span class="note">Eşleşen renk yok</span></li>';
      list.hidden = false;
    };
    const choose = (code) => { close(); input.blur(); setBase(code); };
    input.addEventListener("focus", () => { input.select(); input.value = ""; render(); });
    input.addEventListener("input", render);
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault(); if (!items.length) return;
        idx = (idx + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        [...list.children].forEach((li, i) => { li.setAttribute("aria-selected", String(i === idx)); if (i === idx) li.scrollIntoView({ block: "nearest" }); });
      } else if (e.key === "Enter" && items[idx]) choose(items[idx].c.code);
      else if (e.key === "Escape") { e.stopPropagation(); input.blur(); }
    });
    input.addEventListener("blur", () => setTimeout(() => { close(); const b = R.BY_CODE[state.base]; input.value = `${b.fullCode} — ${b.tr}`; }, 150));
    list.addEventListener("pointerdown", (e) => { const li = e.target.closest("[data-code]"); if (li) { e.preventDefault(); choose(li.dataset.code); } });
  }

  function initRoom() {
    if (!window.THREE || !window.Scene3D.webglOk()) { $("roomFallback").hidden = false; return; }
    const tip = $("roomTip");
    try {
      room = new window.Scene3D.RoomScene($("roomStage"), {
        onHover(role, x, y) {
          if (!role) { tip.hidden = true; return; }
          const c = roleSlot(role).color;
          tip.innerHTML = `<i style="background:${c.hex}"></i><div><b>${esc(c.fullCode)}</b> ${esc(c.tr)}<small>${SURFACE[role]}</small></div>`;
          tip.hidden = false; tip.style.left = x + "px"; tip.style.top = y + "px";
        },
        onPick(role) { openModal(roleSlot(role).color.code); }
      });
    } catch (e) { console.error(e); room = null; $("roomFallback").hidden = false; }
  }

  /* ---------------- PNG kartela ---------------- */
  function exportPng(title, subtitle, items) {
    const cv = $("exportCanvas"), n = items.length, W = Math.max(1000, n * 220), H = 560;
    cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d"), font = (w, s, mono) => `${w} ${s}px ${mono ? "ui-monospace, Menlo, Consolas, monospace" : 'Inter, system-ui, "Segoe UI", sans-serif'}`;
    ctx.fillStyle = "#F4F3EF"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#16161A"; ctx.font = font(700, 28); ctx.fillText(title, 44, 58);
    ctx.fillStyle = "#6A6A72"; ctx.font = font(400, 15); ctx.fillText(subtitle + "  •  RAL Stüdyo", 44, 86);
    const pad = 44, gap = 18, cw = (W - pad * 2 - gap * (n - 1)) / n, y = 114, ch = 380;
    items.forEach((it, i) => {
      const c = it.color, x = pad + i * (cw + gap);
      ctx.fillStyle = "#fff"; roundRect(ctx, x, y, cw, ch, 16); ctx.fill();
      ctx.fillStyle = c.hex; roundRect(ctx, x + 10, y + 10, cw - 20, 240, 12); ctx.fill();
      const tag = it.role || (it.pct ? "%" + it.pct + " alan" : "");
      if (tag) {
        ctx.font = font(600, 12);
        ctx.fillStyle = "rgba(0,0,0,.45)"; roundRect(ctx, x + 20, y + 22, Math.min(cw - 40, ctx.measureText(tag).width + 20), 26, 8); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.fillText(tag, x + 30, y + 39, cw - 60);
      }
      ctx.fillStyle = "#16161A"; ctx.font = font(700, 19); ctx.fillText(c.fullCode, x + 16, y + 282, cw - 32);
      ctx.fillStyle = "#3F3F46"; ctx.font = font(500, 13); ctx.fillText(c.tr, x + 16, y + 306, cw - 32);
      ctx.fillStyle = "#6A6A72"; ctx.font = font(400, 12, true); ctx.fillText(c.hex + "  RGB " + c.rgb.join(","), x + 16, y + 332, cw - 32);
      if (typeof it.de === "number") { ctx.font = font(500, 11); ctx.fillText("Eşleşme ΔE: " + it.de.toFixed(1), x + 16, y + 356); }
    });
    ctx.fillStyle = "#9A9AA2"; ctx.font = font(400, 12);
    ctx.fillText("Ekran değerleri sRGB yaklaşımıdır. Kesin boya ve üretim için resmi RAL fiziksel kartelası ile doğrulayınız.", 44, H - 26);
    saveFile(canvasBlob(cv), "ral-kartela-" + Date.now() + ".png", "PNG kartela kaydedildi");
  }

  /* ---------------- Fotoğraftan RAL ---------------- */
  function drawSample(key) {
    const cv = document.createElement("canvas"); cv.width = 960; cv.height = 640;
    const g = cv.getContext("2d"), rect = (c, x, y, w, h, r) => { g.fillStyle = c; roundRect(g, x, y, w, h, r || 0); g.fill(); };
    if (key === "living") {
      rect("#E6DCC8", 0, 0, 960, 460); rect("#B77B55", 0, 460, 960, 180);
      for (let i = 0; i < 12; i++) rect(i % 2 ? "#AD7350" : "#BE8259", i * 80, 460, 78, 180);
      rect("#F1ECDD", 180, 500, 620, 110, 8);
      rect("#3A4246", 60, 70, 190, 280, 4); rect("#DDEBF0", 74, 84, 76, 252); rect("#CFE2EA", 160, 84, 76, 252);
      rect("#3A4246", 330, 90, 190, 140, 3); rect("#F5F2EA", 340, 100, 170, 120); g.fillStyle = "#B4483A"; g.beginPath(); g.arc(400, 160, 36, 0, 7); g.fill(); rect("#6F8862", 430, 130, 56, 68, 4);
      rect("#6F8862", 250, 300, 420, 110, 18); rect("#688059", 230, 360, 460, 100, 18); rect("#5E7550", 230, 420, 460, 40, 12);
      rect("#B4483A", 280, 320, 76, 62, 10); rect("#B4483A", 570, 320, 76, 62, 10); rect("#E6DCC8", 345, 332, 60, 50, 9);
      rect("#3A4246", 730, 330, 170, 130, 5); rect("#B4483A", 790, 262, 44, 68, 20); rect("#2E3234", 250, 460, 12, 26); rect("#2E3234", 660, 460, 12, 26);
    } else {
      rect("#EDEEE8", 0, 0, 960, 640); rect("#A98463", 0, 520, 960, 120);
      for (let i = 0; i < 8; i++) rect(i % 2 ? "#A07B5B" : "#B28D6B", i * 120, 520, 118, 120);
      rect("#8FA086", 40, 50, 600, 150, 3); for (let i = 1; i < 4; i++) rect("#84957B", 40 + i * 150, 50, 3, 150);
      rect("#DADBD3", 40, 200, 600, 110);
      rect("#E9E8E2", 30, 310, 640, 26, 2); rect("#373F43", 40, 336, 600, 184, 2); for (let i = 1; i < 4; i++) rect("#2B3236", 40 + i * 150, 336, 3, 184);
      for (let i = 0; i < 4; i++) rect("#B08D57", 100 + i * 150, 356, 30, 6, 3);
      rect("#373F43", 700, 50, 220, 470, 3); rect("#2B3236", 808, 50, 3, 470); rect("#B08D57", 790, 250, 6, 60, 3); rect("#B08D57", 822, 250, 6, 60, 3);
      rect("#B08D57", 300, 230, 10, 80, 5); rect("#B08D57", 280, 228, 50, 9, 4); rect("#C9683F", 480, 268, 70, 42, 8); rect("#8FA086", 560, 250, 34, 60, 10);
    }
    // Yumuşak ışık geçişi: gerçek fotoğraftaki ton dağılımına yaklaşsın
    const sh = g.createLinearGradient(0, 0, 960, 640); sh.addColorStop(0, "rgba(255,244,220,.16)"); sh.addColorStop(1, "rgba(20,20,30,.2)");
    g.fillStyle = sh; g.fillRect(0, 0, 960, 640);
    return cv;
  }
  function loadSample(key) {
    state.image = drawSample(key); state.imageName = key === "living" ? "Akdeniz salonu (örnek)" : "Antrasit & adaçayı mutfak (örnek)";
    state.pins = []; analyze(true);
  }
  function handleFile(file) {
    if (!file || !file.type.startsWith("image/")) { toast("Lütfen bir görsel dosyası seçin (JPG, PNG, WebP)"); return; }
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); state.image = img; state.imageName = file.name.replace(/\.[^.]+$/, ""); state.pins = []; analyze(true); toast("Fotoğraf analiz edildi"); };
    img.onerror = () => { URL.revokeObjectURL(url); toast("Görsel okunamadı; farklı bir dosya deneyin"); };
    img.src = url;
  }
  function analyze(redraw) {
    const img = state.image; if (!img) return;
    const cv = $("photoCanvas"), ctx = cv.getContext("2d", { willReadFrequently: true });
    if (redraw) {
      let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
      const sc = Math.min(1, 960 / w, 720 / h);
      cv.width = Math.max(1, Math.round(w * sc)); cv.height = Math.max(1, Math.round(h * sc));
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      const scan = $("scanLine"); scan.hidden = true; void scan.offsetWidth; scan.hidden = false;
    }
    extract(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width * cv.height);
    renderExtract(); renderPins();
  }
  /* CIE Lab uzayında K-Means++ */
  function extract(data, total) {
    const stride = Math.max(1, Math.floor(total / 4000)), S = [];
    for (let p = 0; p < total; p += stride) {
      const i = p * 4; if (data[i + 3] < 128) continue;
      S.push({ rgb: [data[i], data[i + 1], data[i + 2]], lab: R.rgbToLab(data[i], data[i + 1], data[i + 2]) });
    }
    if (!S.length) { state.extracted = []; return; }
    const k = Math.min(state.extractCount, S.length), d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
    const cen = [S[S.length >> 1].lab.slice()], minD = new Float64Array(S.length).fill(Infinity);
    while (cen.length < k) {
      let best = 0, bd = -1; const last = cen[cen.length - 1];
      for (let i = 0; i < S.length; i++) { const d = d2(S[i].lab, last); if (d < minD[i]) minD[i] = d; if (minD[i] > bd) { bd = minD[i]; best = i; } }
      cen.push(S[best].lab.slice());
    }
    const asg = new Int32Array(S.length).fill(-1);
    for (let it = 0; it < 14; it++) {
      let ch = false;
      for (let i = 0; i < S.length; i++) {
        let b = 0, bd = Infinity;
        for (let c = 0; c < k; c++) { const d = d2(S[i].lab, cen[c]); if (d < bd) { bd = d; b = c; } }
        if (asg[i] !== b) { asg[i] = b; ch = true; }
      }
      if (!ch) break;
      const sum = Array.from({ length: k }, () => [0, 0, 0, 0]);
      for (let i = 0; i < S.length; i++) { const s = sum[asg[i]], l = S[i].lab; s[0] += l[0]; s[1] += l[1]; s[2] += l[2]; s[3]++; }
      for (let c = 0; c < k; c++) if (sum[c][3]) cen[c] = [sum[c][0] / sum[c][3], sum[c][1] / sum[c][3], sum[c][2] / sum[c][3]];
    }
    const cl = Array.from({ length: k }, () => [0, 0, 0, 0]);
    for (let i = 0; i < S.length; i++) { const c = cl[asg[i]], r = S[i].rgb; c[0] += r[0]; c[1] += r[1]; c[2] += r[2]; c[3]++; }
    const used = new Set(), out = [];
    cl.filter((c) => c[3]).sort((a, b) => b[3] - a[3]).forEach((c) => {
      const rgb = [c[0] / c[3], c[1] / c[3], c[2] / c[3]].map(Math.round);
      const m = R.nearest(rgb, 4, state.dedupe ? used : null, state.extractSystem);
      if (!m.length) return;
      used.add(m[0].color.code);
      out.push({ origHex: R.rgbToHex(rgb[0], rgb[1], rgb[2]), share: c[3] / S.length, color: m[0].color, de: m[0].de, alts: m.slice(1, 3) });
    });
    // Yüzdeleri toplamı 100 olacak şekilde yuvarla (en büyük kalan yöntemi)
    const raw = out.map((o) => o.share * 100), fl = raw.map(Math.floor);
    let rest = 100 - fl.reduce((a, b) => a + b, 0);
    raw.map((v, i) => [v - fl[i], i]).sort((a, b) => b[0] - a[0]).forEach((x) => { if (rest-- > 0) fl[x[1]]++; });
    out.forEach((o, i) => (o.pct = fl[i]));
    state.extracted = out;
  }
  function renderExtract() {
    const bar = $("propBar"), ex = state.extracted;
    bar.innerHTML = ex.map((x) => `<div style="background:${x.color.hex}" title="${esc(x.color.fullCode)} · %${x.pct}"></div>`).join("");
    requestAnimationFrame(() => [...bar.children].forEach((d, i) => (d.style.flexBasis = ex[i].share * 100 + "%")));
    $("extractList").innerHTML = ex.map((x, i) => `<div class="xrow" style="--i:${i}">
      <div class="xrow-main">
        <div class="split" title="Sol: fotoğraftaki renk ${x.origHex} · Sağ: ${esc(x.color.fullCode)}"><i style="background:${x.origHex}"></i><i style="background:${x.color.hex}"></i></div>
        <div class="xinfo"><b>${esc(x.color.fullCode)}</b>${deBadge(x.de)}<p>${esc(x.color.tr)} <span class="note">· ${esc(x.color.en)}</span></p><small>Foto ${x.origHex} → RAL ${x.color.hex}</small></div>
        <div class="xpct">%${x.pct}</div>
        <button class="btn sm" data-open="${esc(x.color.code)}">Detay</button>
      </div>
      ${x.alts.length ? `<div class="xalts"><span>Alternatif:</span>${x.alts.map((a) => `<button class="mini" data-xalt="${i}" data-code="${esc(a.color.code)}"><i style="background:${a.color.hex}"></i>${esc(a.color.code)} <span class="note">ΔE ${a.de.toFixed(1)}</span></button>`).join("")}</div>` : ""}
    </div>`).join("") || '<p class="note">Analiz edilecek piksel bulunamadı.</p>';
  }
  function sampleAt(e) {
    const cv = $("photoCanvas"), r = cv.getBoundingClientRect();
    if (!r.width || !cv.width) return null;
    const rx = (e.clientX - r.left) / r.width, ry = (e.clientY - r.top) / r.height;
    if (rx < 0 || rx > 1 || ry < 0 || ry > 1) return null;
    const cx = Math.min(cv.width - 1, Math.floor(rx * cv.width)), cy = Math.min(cv.height - 1, Math.floor(ry * cv.height));
    const x0 = Math.max(0, cx - 2), y0 = Math.max(0, cy - 2), w = Math.min(5, cv.width - x0), h = Math.min(5, cv.height - y0);
    const d = cv.getContext("2d", { willReadFrequently: true }).getImageData(x0, y0, w, h).data;
    let a = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { a += d[i]; g += d[i + 1]; b += d[i + 2]; }
    const n = w * h, rgb = [a / n, g / n, b / n].map(Math.round), m = R.nearest(rgb, 1, null, state.extractSystem)[0];
    return { rx, ry, hex: R.rgbToHex(rgb[0], rgb[1], rgb[2]), color: m.color, de: m.de };
  }
  function renderPins() {
    const cv = $("photoCanvas"), has = state.pins.length > 0;
    $("pinsCard").hidden = !has; $("clearPinsBtn").hidden = !has;
    $("pins").innerHTML = state.pins.map((p, i) => `<div class="pin" style="left:${cv.offsetLeft + p.rx * cv.offsetWidth}px;top:${cv.offsetTop + p.ry * cv.offsetHeight}px;background:${p.color.hex};color:${p.color.textCol}">${i + 1}</div>`).join("");
    $("pinList").innerHTML = state.pins.map((p, i) => `<div class="pin-item">
      <span class="num" style="background:${p.color.hex};color:${p.color.textCol}">${i + 1}</span>
      <div class="xinfo"><b>${esc(p.color.fullCode)}</b>${deBadge(p.de)}<p>${esc(p.color.tr)} · ${p.color.hex}</p></div>
      <button class="btn sm" data-robot="${esc(p.color.code)}" title="Bu renkle palet kur">Palet</button>
      <button class="link danger" data-unpin="${i}" aria-label="Noktayı sil">Sil</button></div>`).join("");
  }
  function applyToRoom() {
    const ex = state.extracted; if (!ex.length) return;
    const cols = ex.map((x) => x.color), have = new Set(cols.map((c) => c.code));
    for (let i = 0; cols.length < 5; i++) {       // 5'ten az renk varsa yakın tonlarla tamamla
      const m = R.nearest(cols[i % ex.length].rgb, 6, have, state.extractSystem).pop(); if (!m) break;
      cols.push(m.color); have.add(m.color.code);
    }
    const top = cols.slice(0, 5), chroma = (c) => Math.hypot(c.lab[1], c.lab[2]);
    const accent = top.slice(1).reduce((a, b) => (chroma(b) > chroma(a) ? b : a));
    const rest = top.filter((c) => c !== accent);
    const wall = rest.reduce((a, b) => (b.lab[0] > a.lab[0] ? b : a)), r2 = rest.filter((c) => c !== wall);
    const trim = r2.reduce((a, b) => (b.lab[0] < a.lab[0] ? b : a)), r3 = r2.filter((c) => c !== trim);
    state.palette = [["Fotoğraf · duvar", wall], ["Fotoğraf · mobilya", r3[0]], ["Fotoğraf · vurgu", accent], ["Fotoğraf · doğrama", trim], ["Fotoğraf · zemin", r3[1]]]
      .map((x) => ({ role: x[0], color: x[1], locked: false }));
    state.base = r3[0].code; state.mode = "photo"; state.roomOffset = 0;
    switchTab("studio"); renderStudio(true); toast("Fotoğraf paleti 3D mekana uygulandı");
  }

  /* ---------------- Katalog ---------------- */
  function renderFilters() {
    $("systemFilters").innerHTML = SYSTEMS.map((s) => `<button class="chip" data-system="${s[0]}" aria-pressed="${state.system === s[0]}">${s[1]} <small>${nf(R.POOLS[s[0]].length)}</small></button>`).join("");
    const pool = R.POOLS[state.system];
    $("familyFilters").innerHTML = FAMILIES.map((f) => {
      const n = f[0] === "all" ? pool.length : pool.filter((c) => c.family === f[0]).length;
      return `<button class="chip" data-family="${f[0]}" aria-pressed="${state.family === f[0]}"><i style="background:${f[2]}"></i>${f[1]} <small>${nf(n)}</small></button>`;
    }).join("");
  }
  function filtered() {
    let list = R.POOLS[state.system];
    if (state.family !== "all") list = list.filter((c) => c.family === state.family);
    if (state.nearest) {
      const lab = R.rgbToLab(...state.nearest);
      return list.map((c) => ({ c, de: R.ciede2000(lab, c.lab) })).sort((a, b) => a.de - b.de);
    }
    const q = state.search.trim().toLocaleLowerCase("tr-TR");
    if (q) list = list.filter((c) => c.search.includes(q) || c.search.includes("ral " + q));
    list = list.slice();
    if (state.sort === "light") list.sort((a, b) => b.lab[0] - a.lab[0]);
    else if (state.sort === "dark") list.sort((a, b) => a.lab[0] - b.lab[0]);
    else if (state.sort === "hue") list.sort((a, b) => (a.hsl[1] < 8) - (b.hsl[1] < 8) || a.hsl[0] - b.hsl[0] || b.lab[0] - a.lab[0]);
    else if (q) list.sort((a, b) => b.code.toLowerCase().startsWith(q) - a.code.toLowerCase().startsWith(q));
    return list.map((c) => ({ c, de: null }));
  }
  function renderCatalog() {
    if (state.tab !== "catalog") return;
    const all = filtered(), space = state.catView === "space";
    const banner = $("nearestBanner"); banner.hidden = !state.nearest;
    if (state.nearest) { const hx = R.rgbToHex(...state.nearest); $("nearestSw").style.background = hx; $("nearestHex").textContent = `${hx} (RGB ${state.nearest.join(", ")})`; }
    $("catGrid").hidden = space; $("spaceCard").hidden = !space;
    if (space) {
      $("loadMoreRow").hidden = true;
      $("catCount").textContent = `${nf(all.length)} renk CIE Lab uzayında gösteriliyor`;
      if (!lab) {
        if (!window.THREE || !window.Scene3D.webglOk()) { $("labFallback").hidden = false; return; }
        const tip = $("labTip");
        lab = new window.Scene3D.LabCloud($("labStage"), {
          onHover(c, x, y) {
            if (!c) { tip.hidden = true; return; }
            tip.innerHTML = `<i style="background:${c.hex}"></i><div><b>${esc(c.fullCode)}</b> ${esc(c.tr)}<small>${c.hex} · L* ${c.lab[0].toFixed(0)}</small></div>`;
            tip.hidden = false; tip.style.left = x + "px"; tip.style.top = y + "px";
          },
          onPick(c) { openModal(c.code); }
        });
      }
      lab.setData((state.nearest ? all.slice(0, 200) : all).map((x) => x.c));
      return;
    }
    const vis = all.slice(0, state.limit);
    $("catCount").textContent = `${nf(all.length)} renkten ${nf(vis.length)} tanesi gösteriliyor`;
    $("loadMoreRow").hidden = all.length <= vis.length;
    $("loadMoreBtn").textContent = `Daha fazla göster (kalan ${nf(all.length - vis.length)})`;
    const from = state.limit > 120 ? state.limit - 120 : 0;
    $("catGrid").innerHTML = vis.length ? vis.map(({ c, de }, i) => `<button class="sw-card" data-open="${esc(c.code)}" style="--i:${Math.max(0, i - from)}">
      <div class="c" style="background:${c.hex}">${state.system === "all" ? `<em class="l">${c.sysLabel.replace("RAL ", "")}</em>` : ""}${de != null ? `<em class="r">ΔE ${de.toFixed(1)}</em>` : c.finish ? `<em class="r">${c.finish}</em>` : ""}</div>
      <div class="t"><div><b>${esc(c.fullCode)}</b><code>${c.hex}</code></div><p>${esc(c.tr)}</p><small>${esc(c.en)}</small></div></button>`).join("")
      : '<div class="empty-grid">Aramanızla eşleşen RAL rengi bulunamadı.</div>';
  }
  function setSearch(value) {
    state.search = value; state.limit = 120;
    $("clearSearchBtn").hidden = !value;
    const t = value.trim().replace(/^ral\s*/i, "");
    state.nearest = t && !R.BY_CODE[t] && !R.BY_CODE[t.toUpperCase()] ? R.parseColor(t) : null;
    if (state.nearest) $("catPicker").value = R.rgbToHex(...state.nearest);
    renderCatalog();
  }

  /* ---------------- Renk detayı ---------------- */
  function openModal(code) {
    const c = R.BY_CODE[code]; if (!c) return;
    state.modal = code;
    const head = $("mHead"); head.style.background = c.hex; head.style.color = c.textCol;
    $("mSys").textContent = c.sysLabel; $("mFinish").hidden = !c.finish; $("mFinish").textContent = c.finish ? c.finish + " yüzey" : "";
    $("mCode").textContent = c.fullCode; $("mNames").textContent = c.tr === c.en ? c.tr : `${c.tr} · ${c.en}`;
    $("mHex").textContent = c.hex; $("mRgb").textContent = c.rgb.join(", "); $("mCmyk").textContent = c.cmyk.join(" / "); $("mLab").textContent = c.lab.map((v) => v.toFixed(1)).join(", ");
    const cw = R.contrast(1, c.lum), cb = R.contrast(c.lum, 0), gr = (r) => (r >= 7 ? "AAA" : r >= 4.5 ? "AA" : r >= 3 ? "AA büyük metin" : "yetersiz");
    $("mAaW").style.background = $("mAaB").style.background = c.hex;
    $("mCw").textContent = `${cw.toFixed(2)}:1 · ${gr(cw)}`; $("mCb").textContent = `${cb.toFixed(2)}:1 · ${gr(cb)}`;
    $("mNeighbors").innerHTML = R.nearest(c.rgb, 4, new Set([c.code])).map((n) => `<button data-open="${esc(n.color.code)}"><i style="background:${n.color.hex}"></i><div><b>${esc(n.color.fullCode)}</b><small>${esc(n.color.tr)} · ΔE ${n.de.toFixed(1)}</small></div></button>`).join("");
    const m = $("modal"); const was = m.hidden; m.hidden = false;
    if (was) { state.lastFocus = document.activeElement; $("mClose").focus(); }
  }
  function closeModal() { $("modal").hidden = true; if (state.lastFocus && state.lastFocus.focus) state.lastFocus.focus(); }

  /* ---------------- Kayıtlılar ---------------- */
  function persist() {
    try { localStorage.setItem("ral_studio_saved_v1", JSON.stringify(state.saved)); } catch (e) { toast("Tarayıcı depolaması kullanılamıyor; palet kalıcı kaydedilemedi"); }
    $("savedBadge").textContent = state.saved.length;
  }
  function savePalette(name, source, codes) {
    state.saved.unshift({ id: "pal_" + Date.now(), name, source, date: new Date().toLocaleDateString("tr-TR", { day: "2-digit", month: "short", year: "numeric" }), codes });
    persist(); toast("Palet kaydedildi");
  }
  function renderSaved() {
    $("savedEmpty").hidden = state.saved.length > 0;
    $("savedGrid").innerHTML = state.saved.map((p, i) => {
      const cols = p.codes.map((c) => R.BY_CODE[c]).filter(Boolean);
      return `<div class="panel saved-card" style="--i:${i}">
        <div class="section-head"><div><h3 style="margin:0">${esc(p.name)}</h3><p class="note">${esc(p.source)} · ${esc(p.date)}</p></div>
          <div class="row"><button class="btn sm" data-sopen="${esc(p.id)}">3D'de aç</button><button class="btn sm" data-spng="${esc(p.id)}">PNG</button><button class="btn sm" data-scopy="${esc(p.id)}">Kopyala</button><button class="link danger" data-sdel="${esc(p.id)}">Sil</button></div></div>
        <div class="strip">${cols.map((c) => `<button data-open="${esc(c.code)}" style="background:${c.hex};color:${c.textCol}" title="${esc(c.fullCode + " " + c.tr)}">${esc(c.code)}</button>`).join("")}</div>
        <div class="chips">${cols.map((c) => `<span class="tag" style="margin:0">${esc(c.fullCode)} ${esc(c.tr)}</span>`).join("")}</div></div>`;
    }).join("");
  }
  function openSaved(p) {
    const cols = p.codes.map((c) => R.BY_CODE[c]).filter(Boolean); if (!cols.length) return;
    const have = new Set(cols.map((c) => c.code));
    for (let i = 0; cols.length < 5; i++) { const m = R.nearest(cols[i % p.codes.length].rgb, 6, have).pop(); cols.push(m.color); have.add(m.color.code); }
    state.palette = cols.slice(0, 5).map((c, i) => ({ role: "Kayıtlı · " + (i + 1), color: c, locked: false }));
    state.base = cols[1].code; state.mode = "photo"; state.roomOffset = 0;
    switchTab("studio"); renderStudio(true);
    $("modeTag").textContent = "Kayıtlı palet";
  }

  /* ---------------- Olaylar ---------------- */
  function bind() {
    document.querySelector(".tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) switchTab(b.dataset.tab); });
    window.addEventListener("resize", () => { moveInk(); if (state.tab === "photo") renderPins(); });

    // Stüdyo
    $("quickPicks").innerHTML = QUICK.map((c) => `<button class="chip" data-quick="${c}" title="${esc(R.BY_CODE[c].tr)}"><i style="background:${R.BY_CODE[c].hex}"></i>${c}</button>`).join("");
    $("harmonyModes").innerHTML = MODES.map((m) => `<button class="chip" data-mode="${m[0]}" aria-pressed="false">${m[1]}</button>`).join("");
    $("quickPicks").addEventListener("click", (e) => { const b = e.target.closest("[data-quick]"); if (b) setBase(b.dataset.quick); });
    $("harmonyModes").addEventListener("click", (e) => { const b = e.target.closest("[data-mode]"); if (!b) return; state.mode = b.dataset.mode; state.variation = 0; generate(true); });
    $("robotSystem").addEventListener("change", (e) => {
      state.robotSystem = e.target.value; state.variation = 0;
      if (state.mode === "photo") state.mode = "interior";
      generate(false);
    });
    $("randomBtn").addEventListener("click", () => { const p = R.POOLS[state.robotSystem]; setBase(p[Math.floor(Math.random() * p.length)].code); });
    $("regenBtn").addEventListener("click", () => { if (state.mode === "photo") state.mode = "interior"; state.variation++; generate(true); });
    $("cycleRoomBtn").addEventListener("click", () => { state.roomOffset = (state.roomOffset + 1) % 5; renderStudio(false); });
    $("lightSeg").addEventListener("click", (e) => { const b = e.target.closest("[data-light]"); if (!b) return; setPressed($("lightSeg"), "data-light", b.dataset.light); room && room.setLight(b.dataset.light); });
    $("viewSeg").addEventListener("click", (e) => { const b = e.target.closest("[data-view]"); if (!b) return; setPressed($("viewSeg"), "data-view", b.dataset.view); room && room.setView(b.dataset.view); });
    $("roomShotBtn").addEventListener("click", () => { if (!room) { toast("3D görünüm kullanılamıyor"); return; } saveFile(canvasBlob(room.snapshot()), "ral-3d-mekan-" + Date.now() + ".png", "3D görüntü kaydedildi"); });
    const paletteTitle = () => { const b = R.BY_CODE[state.base], m = MODES.find((x) => x[0] === state.mode); return [`${b.fullCode} ${b.tr}`, m ? m[1] : "Fotoğraftan palet"]; };
    $("copyTextBtn").addEventListener("click", () => copy(state.palette.map((s) => `${s.role}: ${s.color.fullCode} ${s.color.tr} (${s.color.hex})`).join("\n"), "Palet metni kopyalandı"));
    $("copyCssBtn").addEventListener("click", () => copy(":root {\n" + state.palette.map((s, i) => `  --ral-${i + 1}: ${s.color.hex}; /* ${s.color.fullCode} ${s.color.tr} */`).join("\n") + "\n}", "CSS değişkenleri kopyalandı"));
    $("exportPngBtn").addEventListener("click", () => { const t = paletteTitle(); exportPng(t[0] + " — uyumlu RAL paleti", t[1], state.palette); });
    $("saveRobotBtn").addEventListener("click", () => { const t = paletteTitle(); savePalette(`${t[0]} (${t[1]})`, "3D Palet Stüdyosu", state.palette.map((s) => s.color.code)); });
    tilt($("paletteCards"), ".pcard"); tilt($("catGrid"), ".sw-card");

    // Fotoğraf
    $("fileInput").addEventListener("change", (e) => { if (e.target.files[0]) handleFile(e.target.files[0]); e.target.value = ""; });
    document.querySelectorAll("[data-sample]").forEach((b) => b.addEventListener("click", () => loadSample(b.dataset.sample)));
    const dz = $("dropZone");
    ["dragenter", "dragover"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add("over"); }));
    ["dragleave", "drop"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove("over"); }));
    dz.addEventListener("drop", (e) => { if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]); });
    window.addEventListener("paste", (e) => {
      if (state.tab !== "photo" || !e.clipboardData) return;
      const f = [...e.clipboardData.files].find((x) => x.type.startsWith("image/")); if (f) handleFile(f);
    });
    $("countSlider").addEventListener("input", (e) => { state.extractCount = Number(e.target.value); $("countLabel").textContent = state.extractCount; analyze(false); });
    $("extractSystem").addEventListener("change", (e) => {
      state.extractSystem = e.target.value; analyze(false);
      state.pins.forEach((p) => { const m = R.nearest(R.hexToRgb(p.hex), 1, null, state.extractSystem)[0]; p.color = m.color; p.de = m.de; });
      renderPins();
    });
    $("dedupeToggle").addEventListener("change", (e) => { state.dedupe = e.target.checked; analyze(false); });
    const cv = $("photoCanvas"), loupe = $("loupe"); let lraf = 0;
    cv.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch" || lraf) return;
      lraf = requestAnimationFrame(() => {
        lraf = 0; const s = sampleAt(e); if (!s) { loupe.hidden = true; return; }
        const wr = $("canvasWrap").getBoundingClientRect();
        loupe.hidden = false; loupe.style.left = e.clientX - wr.left + "px"; loupe.style.top = e.clientY - wr.top + "px";
        loupe.classList.toggle("flip", e.clientX - wr.left > wr.width - 220);
        $("loupeSw").style.background = s.color.hex; $("loupeCode").textContent = s.color.fullCode; $("loupeName").textContent = `${s.color.tr} · ΔE ${s.de.toFixed(1)}`;
      });
    });
    cv.addEventListener("pointerleave", () => { loupe.hidden = true; });
    cv.addEventListener("click", (e) => {
      const s = sampleAt(e); if (!s) return;
      state.pins.push(s); renderPins(); toast(`${s.color.fullCode} · ${s.color.tr} ölçüldü`);
    });
    $("clearPinsBtn").addEventListener("click", () => { state.pins = []; renderPins(); });
    $("applyRoomBtn").addEventListener("click", applyToRoom);
    $("extractPngBtn").addEventListener("click", () => state.extracted.length && exportPng(state.imageName + " — RAL analizi", "Fotoğraftan çıkarılan baskın RAL kodları", state.extracted));
    $("extractSaveBtn").addEventListener("click", () => state.extracted.length && savePalette(state.imageName, "Fotoğraf analizi", state.extracted.map((x) => x.color.code)));

    // Katalog
    let st = 0;
    $("catSearch").addEventListener("input", (e) => { clearTimeout(st); const v = e.target.value; st = setTimeout(() => setSearch(v), 120); });
    $("clearSearchBtn").addEventListener("click", () => { $("catSearch").value = ""; setSearch(""); });
    $("exitNearestBtn").addEventListener("click", () => { $("catSearch").value = ""; setSearch(""); });
    $("catPicker").addEventListener("input", (e) => { const v = e.target.value.toUpperCase(); $("catSearch").value = v; setSearch(v); });
    $("catSort").addEventListener("change", (e) => { state.sort = e.target.value; state.limit = 120; renderCatalog(); });
    $("systemFilters").addEventListener("click", (e) => { const b = e.target.closest("[data-system]"); if (!b) return; state.system = b.dataset.system; state.family = "all"; state.limit = 120; renderFilters(); renderCatalog(); });
    $("familyFilters").addEventListener("click", (e) => { const b = e.target.closest("[data-family]"); if (!b) return; state.family = b.dataset.family; state.limit = 120; renderFilters(); renderCatalog(); });
    $("catViewSeg").addEventListener("click", (e) => { const b = e.target.closest("[data-catview]"); if (!b) return; state.catView = b.dataset.catview; setPressed($("catViewSeg"), "data-catview", state.catView); renderCatalog(); });
    $("loadMoreBtn").addEventListener("click", () => { state.limit += 120; renderCatalog(); });

    // Modal
    $("mClose").addEventListener("click", closeModal);
    $("modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("modal").hidden) closeModal(); });
    document.querySelector(".val-grid").addEventListener("click", (e) => {
      const b = e.target.closest("[data-mcopy]"), c = R.BY_CODE[state.modal]; if (!b || !c) return;
      const k = b.dataset.mcopy;
      copy(k === "hex" ? c.hex : k === "rgb" ? `rgb(${c.rgb.join(", ")})` : k === "cmyk" ? `cmyk(${c.cmyk.join("%, ")}%)` : `lab(${c.lab.map((v) => v.toFixed(1)).join(" ")})`, k.toUpperCase() + " kopyalandı");
    });
    $("mCopy").addEventListener("click", () => { const c = R.BY_CODE[state.modal]; if (c) copy(`${c.fullCode} ${c.tr} (${c.hex})`, c.fullCode + " kopyalandı"); });
    $("mToRobot").addEventListener("click", () => { const code = state.modal; closeModal(); switchTab("studio"); setBase(code); });

    $("exportJsonBtn").addEventListener("click", () => {
      if (!state.saved.length) { toast("İndirilecek kayıtlı palet yok"); return; }
      saveFile(new Blob([JSON.stringify(state.saved, null, 2)], { type: "application/json" }), "ral-kayitli-paletler.json", "JSON kaydedildi");
    });

    // Dinamik içerik için delege tıklamalar
    document.body.addEventListener("click", (e) => {
      const t = (a) => e.target.closest("[" + a + "]");
      let b;
      if ((b = t("data-lock"))) { const s = state.palette[+b.dataset.lock]; s.locked = !s.locked; b.setAttribute("aria-pressed", String(s.locked)); b.innerHTML = s.locked ? LOCK : UNLOCK; b.title = s.locked ? "Kilidi aç" : "Rengi kilitle"; return; }
      if ((b = t("data-swap"))) { const s = state.palette[+b.dataset.swap], c = R.BY_CODE[b.dataset.code]; if (s && c) { s.color = c; renderStudio(false); room && room.flash(slotRole(+b.dataset.swap)); } return; }
      if ((b = t("data-copy"))) { e.stopPropagation(); copy(b.dataset.copy, b.dataset.copy + " kopyalandı"); return; }
      if ((b = t("data-xalt"))) {
        const x = state.extracted[+b.dataset.xalt], a = x && x.alts.find((y) => y.color.code === b.dataset.code);
        if (a) { x.alts = [{ color: x.color, de: x.de }].concat(x.alts.filter((y) => y !== a)); x.color = a.color; x.de = a.de; renderExtract(); }
        return;
      }
      if ((b = t("data-unpin"))) { state.pins.splice(+b.dataset.unpin, 1); renderPins(); return; }
      if ((b = t("data-robot"))) { switchTab("studio"); setBase(b.dataset.robot); return; }
      if ((b = t("data-goto"))) { switchTab(b.dataset.goto); return; }
      if ((b = t("data-sdel"))) { state.saved = state.saved.filter((p) => p.id !== b.dataset.sdel); persist(); renderSaved(); toast("Palet silindi"); return; }
      if ((b = t("data-scopy"))) { const p = state.saved.find((x) => x.id === b.dataset.scopy); if (p) copy(p.codes.map((c) => { const k = R.BY_CODE[c]; return k ? `${k.fullCode} ${k.tr} (${k.hex})` : c; }).join("\n"), "Palet kopyalandı"); return; }
      if ((b = t("data-spng"))) { const p = state.saved.find((x) => x.id === b.dataset.spng); if (p) exportPng(p.name, p.source, p.codes.map((c) => ({ color: R.BY_CODE[c] })).filter((x) => x.color)); return; }
      if ((b = t("data-sopen"))) { const p = state.saved.find((x) => x.id === b.dataset.sopen); if (p) openSaved(p); return; }
      if ((b = t("data-open"))) openModal(b.dataset.open);
    });
  }

  /* ---------------- Başlat ---------------- */
  function boot() {
    $("brandSub").textContent = `${nf(R.ALL.length)} RAL rengi • Classic · Design+ · Effect`;
    $("savedBadge").textContent = state.saved.length;
    bind(); initCombo(); renderFilters(); initRoom();
    generate(false); syncRoom(true); moveInk();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveInk);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();

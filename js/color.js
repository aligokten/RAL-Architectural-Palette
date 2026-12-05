/* Renk bilimi yardımcıları: sRGB, HSL, CMYK, CIE Lab (D65), CIEDE2000, WCAG + RAL veri modeli */
(function () {
  "use strict";

  function hexToRgb(hex) {
    const c = hex.replace("#", "");
    return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
  }
  function rgbToHex(r, g, b) {
    const cl = (v) => Math.max(0, Math.min(255, Math.round(v)));
    return "#" + [cl(r), cl(g), cl(b)].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();
  }
  function rgbToCmyk(r, g, b) {
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const k = 1 - Math.max(rn, gn, bn);
    if (k >= 0.9999) return [0, 0, 0, 100];
    return [(1 - rn - k) / (1 - k), (1 - gn - k) / (1 - k), (1 - bn - k) / (1 - k), k].map((v) => Math.round(v * 100));
  }
  function rgbToHsl(r, g, b) {
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
      else if (max === gn) h = ((bn - rn) / d + 2) / 6;
      else h = ((rn - gn) / d + 4) / 6;
    }
    return [h * 360, s * 100, l * 100];
  }
  function hslToRgb(h, s, l) {
    const hn = (((h % 360) + 360) % 360) / 360;
    const sn = Math.max(0, Math.min(100, s)) / 100;
    const ln = Math.max(0, Math.min(100, l)) / 100;
    if (sn === 0) { const v = Math.round(ln * 255); return [v, v, v]; }
    const f = (p, q, t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
    const p = 2 * ln - q;
    return [f(p, q, hn + 1 / 3), f(p, q, hn), f(p, q, hn - 1 / 3)].map((v) => Math.round(v * 255));
  }
  function rgbToLab(r, g, b) {
    const lin = (v) => { v /= 255; return v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92; };
    const rn = lin(r), gn = lin(g), bn = lin(b);
    const x = (rn * 0.4124564 + gn * 0.3575761 + bn * 0.1804375) / 0.95047;
    const y = rn * 0.2126729 + gn * 0.7151522 + bn * 0.072175;
    const z = (rn * 0.0193339 + gn * 0.119192 + bn * 0.9503041) / 1.08883;
    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    const fx = f(x), fy = f(y), fz = f(z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }

  // CIEDE2000 (Sharma, Wu, Dalal)
  const P25_7 = Math.pow(25, 7), RAD = Math.PI / 180, DEG = 180 / Math.PI;
  function ciede2000(l1, l2) {
    const L1 = l1[0], a1 = l1[1], b1 = l1[2], L2 = l2[0], a2 = l2[1], b2 = l2[2];
    const C1 = Math.sqrt(a1 * a1 + b1 * b1), C2 = Math.sqrt(a2 * a2 + b2 * b2);
    const Cb7 = Math.pow((C1 + C2) / 2, 7);
    const G = 0.5 * (1 - Math.sqrt(Cb7 / (Cb7 + P25_7)));
    const a1p = (1 + G) * a1, a2p = (1 + G) * a2;
    const C1p = Math.sqrt(a1p * a1p + b1 * b1), C2p = Math.sqrt(a2p * a2p + b2 * b2);
    const h1p = b1 === 0 && a1p === 0 ? 0 : (Math.atan2(b1, a1p) * DEG + 360) % 360;
    const h2p = b2 === 0 && a2p === 0 ? 0 : (Math.atan2(b2, a2p) * DEG + 360) % 360;
    const dLp = L2 - L1, dCp = C2p - C1p;
    let dhp = 0;
    if (C1p * C2p !== 0) {
      if (Math.abs(h2p - h1p) <= 180) dhp = h2p - h1p;
      else if (h2p - h1p > 180) dhp = h2p - h1p - 360;
      else dhp = h2p - h1p + 360;
    }
    const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * RAD);
    const Lbp = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2;
    let hbp = h1p + h2p;
    if (C1p * C2p !== 0) {
      if (Math.abs(h1p - h2p) <= 180) hbp = (h1p + h2p) / 2;
      else if (h1p + h2p < 360) hbp = (h1p + h2p + 360) / 2;
      else hbp = (h1p + h2p - 360) / 2;
    }
    const T = 1 - 0.17 * Math.cos((hbp - 30) * RAD) + 0.24 * Math.cos(2 * hbp * RAD) +
      0.32 * Math.cos((3 * hbp + 6) * RAD) - 0.2 * Math.cos((4 * hbp - 63) * RAD);
    const dTh = 30 * Math.exp(-Math.pow((hbp - 275) / 25, 2));
    const Cbp7 = Math.pow(Cbp, 7);
    const RC = 2 * Math.sqrt(Cbp7 / (Cbp7 + P25_7));
    const l50 = Math.pow(Lbp - 50, 2);
    const SL = 1 + (0.015 * l50) / Math.sqrt(20 + l50), SC = 1 + 0.045 * Cbp, SH = 1 + 0.015 * Cbp * T;
    const RT = -Math.sin(2 * dTh * RAD) * RC;
    const tL = dLp / SL, tC = dCp / SC, tH = dHp / SH;
    return Math.sqrt(tL * tL + tC * tC + tH * tH + RT * tC * tH);
  }

  function relLum(r, g, b) {
    const f = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  function contrast(l1, l2) { return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); }

  function classifyFamily(hsl) {
    const h = hsl[0], s = hsl[1], l = hsl[2];
    if (s < 11) return l > 84 || l < 18 ? "9" : "7";
    if (h >= 12 && h < 45 && l < 42 && s < 58) return "8";
    if (h >= 42 && h < 72) return "1";
    if (h >= 15 && h < 42) return "2";
    if (h < 15 || h >= 332) return "3";
    if (h >= 265 && h < 332) return "4";
    if (h >= 175 && h < 265) return "5";
    return "6";
  }

  const SYS_LABEL = { classic: "RAL Classic", design: "RAL Design+", effect: "RAL Effect" };
  const HUE_TR = {
    "000": "Nötr Gri", "010": "Kızıl Bordo", "020": "Yakut Kırmızı", "030": "Mercan Kırmızı", "040": "Kiremit & Bakır",
    "050": "Terrakota", "060": "Sıcak Kehribar", "070": "Altın & Bal", "075": "Hardal & Oker", "080": "Güneş Sarısı",
    "085": "Zeytin Sarısı", "090": "Limon & Saman", "095": "Fıstık Sarısı", "100": "Sarımsı Yeşil", "110": "Çimen Yeşili",
    "120": "Yaprak Yeşili", "130": "Yosun Yeşili", "140": "Orman Yeşili", "150": "Zümrüt Yeşili", "160": "Nane & Adaçayı",
    "170": "Opal Yeşili", "180": "Petrol Yeşili", "190": "Turkuaz Yeşil", "200": "Su Turkuazı", "210": "Lagün Mavisi",
    "220": "Buzul Mavisi", "230": "Akdeniz Mavisi", "240": "Gök Mavisi", "250": "Safir Mavisi", "260": "Kobalt & Deniz",
    "270": "Kraliyet Mavisi", "280": "Gece & İndigo", "290": "Lavanta Mavisi", "300": "Menekşe", "310": "Eflatun & Leylak",
    "320": "Böğürtlen Moru", "330": "Mürdüm & Orkide", "340": "Fuşya & Magenta", "350": "Ahududu & Gül", "360": "Şarap & Kızıl Pembe"
  };

  function make(code, system, hex, tr, en, family, finish) {
    const rgb = hexToRgb(hex);
    const hsl = rgbToHsl(rgb[0], rgb[1], rgb[2]);
    const lum = relLum(rgb[0], rgb[1], rgb[2]);
    const c = {
      code, fullCode: "RAL " + code, system, sysLabel: SYS_LABEL[system],
      family: family || classifyFamily(hsl), hex: "#" + hex.replace("#", "").toUpperCase(),
      tr, en, rgb, hsl, lab: rgbToLab(rgb[0], rgb[1], rgb[2]), cmyk: rgbToCmyk(rgb[0], rgb[1], rgb[2]),
      finish: finish || null, lum, textCol: lum > 0.34 ? "#16161A" : "#FFFFFF"
    };
    c.search = (c.fullCode + " " + tr + " " + en + " " + c.hex + " " + c.sysLabel).toLocaleLowerCase("tr-TR");
    return c;
  }

  const ALL = [], BY_CODE = Object.create(null), POOLS = { all: ALL, classic: [], design: [], effect: [] };
  const add = (c) => { ALL.push(c); BY_CODE[c.code] = c; POOLS[c.system].push(c); };
  const D = window.RAL_DATA;

  D.classic.split("|").forEach((row) => {
    const p = row.split(";");
    let finish = null;
    if (p[3].startsWith("Pearl")) finish = "Sedefli";
    else if (p[3].startsWith("Luminous")) finish = "Fosforlu";
    else if (p[0] === "9006" || p[0] === "9007") finish = "Metalik";
    add(make(p[0], "classic", p[1], p[2], p[3], p[0][0], finish));
  });
  D.design.split("|").forEach((row) => {
    const p = row.split(";");
    const L = Number(p[0].slice(4, 6));
    const tone = L >= 80 ? "Açık" : L <= 35 ? "Koyu" : "Orta";
    add(make(p[0], "design", p[1], tone + " " + (HUE_TR[p[0].slice(0, 3)] || "Ton"), p[2]));
  });
  D.effect.split("|").forEach((row) => {
    const p = row.split(";");
    const metal = /M$/.test(p[0]);
    add(make(p[0], "effect", p[1], metal ? "Effect Metalik" : "Effect Düz Ton", metal ? "Effect metallic" : "Effect solid", null, metal ? "Metalik" : null));
  });

  function nearest(rgb, count, exclude, system) {
    const lab = rgbToLab(rgb[0], rgb[1], rgb[2]);
    const pool = POOLS[system || "all"] || ALL;
    const out = [];
    for (let i = 0; i < pool.length; i++) {
      const c = pool[i];
      if (exclude && exclude.has(c.code)) continue;
      out.push({ color: c, de: ciede2000(lab, c.lab) });
    }
    out.sort((a, b) => a.de - b.de);
    return out.slice(0, count || 1);
  }

  function parseColor(str) {
    const s = str.trim();
    const m = s.match(/^#?([0-9a-fA-F]{6})$/);
    if (m && (s[0] === "#" || /[a-fA-F]/.test(m[1]))) return hexToRgb(m[1]);
    const r = s.match(/^(?:rgb\s*\(\s*)?(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*\)?$/i);
    if (r && r.slice(1).every((v) => Number(v) <= 255)) return r.slice(1).map(Number);
    return null;
  }

  window.RAL = {
    ALL, BY_CODE, POOLS, nearest, parseColor,
    hexToRgb, rgbToHex, rgbToHsl, hslToRgb, rgbToLab, ciede2000, relLum, contrast
  };
})();

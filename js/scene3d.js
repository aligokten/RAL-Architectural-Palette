/* 3D mekan (RoomScene) ve CIE Lab renk uzayı (LabCloud) — three.js r149 */
(function () {
  "use strict";
  const T = window.THREE;
  const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function webglOk() {
    try {
      const c = document.createElement("canvas");
      return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
    } catch (e) { return false; }
  }
  const srgb = (hex) => new T.Color(hex).convertSRGBToLinear();

  /* Sürükle-döndür / tekerlek-yakınlaştır kamera kontrolü (sönümlü) */
  class Orbit {
    constructor(camera, el, o) {
      Object.assign(this, { camera, el, target: new T.Vector3(0, 0, 0), minAz: -Infinity, maxAz: Infinity, minPol: 0.15, maxPol: 1.5, minR: 4, maxR: 16 }, o);
      this.az = this.tAz = o.az; this.pol = this.tPol = o.pol; this.r = this.tR = o.r;
      this.dragging = false; this.moved = 0; this.lastInput = 0;
      const ptrs = new Map(); let pinch = 0;
      el.style.touchAction = "none";
      el.addEventListener("pointerdown", (e) => {
        ptrs.set(e.pointerId, [e.clientX, e.clientY]); el.setPointerCapture(e.pointerId);
        this.dragging = true; this.moved = 0; pinch = 0;
      });
      el.addEventListener("pointermove", (e) => {
        const p = ptrs.get(e.pointerId); if (!p) return;
        const dx = e.clientX - p[0], dy = e.clientY - p[1];
        ptrs.set(e.pointerId, [e.clientX, e.clientY]);
        this.lastInput = performance.now();
        if (ptrs.size === 2) {
          const v = [...ptrs.values()], d = Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]);
          if (pinch) this.tR = this.clamp(this.tR * (pinch / d), this.minR, this.maxR);
          pinch = d; this.moved = 99; return;
        }
        this.moved += Math.abs(dx) + Math.abs(dy);
        this.tAz = this.clamp(this.tAz - dx * 0.006, this.minAz, this.maxAz);
        this.tPol = this.clamp(this.tPol - dy * 0.005, this.minPol, this.maxPol);
      });
      const up = (e) => { ptrs.delete(e.pointerId); pinch = 0; if (!ptrs.size) this.dragging = false; };
      el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
      el.addEventListener("wheel", (e) => {
        e.preventDefault(); this.lastInput = performance.now();
        this.tR = this.clamp(this.tR * (1 + Math.sign(e.deltaY) * 0.08), this.minR, this.maxR);
      }, { passive: false });
    }
    clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    goTo(az, pol, r) { this.tAz = az; this.tPol = pol; this.tR = r; this.lastInput = performance.now(); }
    update() {
      const k = REDUCED ? 1 : 0.085;
      this.az += (this.tAz - this.az) * k; this.pol += (this.tPol - this.pol) * k; this.r += (this.tR - this.r) * k;
      const s = Math.sin(this.pol);
      this.camera.position.set(
        this.target.x + this.r * s * Math.sin(this.az),
        this.target.y + this.r * Math.cos(this.pol),
        this.target.z + this.r * s * Math.cos(this.az));
      this.camera.lookAt(this.target);
    }
  }

  /* Ortak temel: renderer, boyutlandırma, görünürken çalışan döngü */
  class Stage {
    constructor(container, fov) {
      this.container = container;
      this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.outputEncoding = T.sRGBEncoding;
      this.scene = new T.Scene();
      this.camera = new T.PerspectiveCamera(fov, 1, 0.1, 100);
      container.appendChild(this.renderer.domElement);
      this.running = false; this.visible = false;
      new ResizeObserver(() => this.resize()).observe(container);
      new IntersectionObserver((en) => { this.visible = en[0].isIntersecting; this.kick(); }).observe(container);
      document.addEventListener("visibilitychange", () => this.kick());
      this.resize();
    }
    resize() {
      const w = this.container.clientWidth, h = this.container.clientHeight;
      if (!w || !h) return;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
      this.onResize && this.onResize(w, h);
    }
    kick() {
      if (this.running || !this.visible || document.hidden) return;
      this.running = true;
      const loop = (t) => {
        if (!this.visible || document.hidden) { this.running = false; return; }
        this.frame(t); this.renderer.render(this.scene, this.camera);
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }
    ndc(e) {
      const r = this.renderer.domElement.getBoundingClientRect();
      return new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    }
  }

  /* ------------------------------------------------------------------ */
  /* 3D İç Mekan                                                         */
  /* ------------------------------------------------------------------ */
  const LIGHTS = {
    day:     { sun: 0xfff4e0, sunI: 1.15, sunPos: [-7, 6.5, 3.5], hemiI: 0.62, sky: 0xffffff, ground: 0xb9b2a6, lamp: 0.15, glass: 0xdcecf5 },
    evening: { sun: 0xff9a4a, sunI: 0.55, sunPos: [-8, 2.6, 2.2], hemiI: 0.3, sky: 0xffd9b0, ground: 0x6b5a4a, lamp: 1.5, glass: 0xf2b27a },
    neutral: { sun: 0xffffff, sunI: 0.5, sunPos: [-3, 8, 6], hemiI: 0.95, sky: 0xffffff, ground: 0xffffff, lamp: 0, glass: 0xe8eef2 }
  };
  const VIEWS = { persp: [0.62, 1.2, 11], front: [0.02, 1.38, 10.2], top: [0.35, 0.32, 11.5], detail: [0.95, 1.3, 7] };

  class RoomScene extends Stage {
    constructor(container, cb) {
      super(container, 36);
      this.cb = cb || {};
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = T.PCFSoftShadowMap;
      this.mats = {}; this.targets = {}; this.pickables = [];
      ["wall", "sofa", "accent", "trim", "floor"].forEach((r) => {
        this.mats[r] = new T.MeshStandardMaterial({ color: 0xdddddd, roughness: r === "floor" ? 0.72 : r === "trim" ? 0.55 : 0.9, metalness: 0 });
        this.targets[r] = this.mats[r].color.clone();
      });
      this.fixed = {
        dark: new T.MeshStandardMaterial({ color: srgb("#26272B"), roughness: 0.6 }),
        paper: new T.MeshStandardMaterial({ color: srgb("#F4F1EA"), roughness: 0.95 }),
        leaf: new T.MeshStandardMaterial({ color: srgb("#4F6B4A"), roughness: 0.9 }),
        glass: new T.MeshBasicMaterial({ color: 0xdcecf5 })
      };
      this.build();
      this.orbit = new Orbit(this.camera, this.renderer.domElement, {
        target: new T.Vector3(0, 0.8, -0.1), az: 1.25, pol: 0.7, r: 17, minAz: -0.35, maxAz: 1.3, minPol: 0.25, maxPol: 1.5, minR: 5.5, maxR: 17
      });
      this.view = "persp"; this.resize();
      this.setLight("day", true);
      this.ray = new T.Raycaster(); this.hover = null; this.pulse = { role: null, t: 0 };
      const el = this.renderer.domElement;
      let raf = 0;
      el.addEventListener("pointermove", (e) => {
        if (this.orbit.dragging && this.orbit.moved > 6) { this.setHover(null, e); return; }
        if (raf) return;
        raf = requestAnimationFrame(() => { raf = 0; this.setHover(this.pick(e), e); });
      });
      el.addEventListener("pointerleave", (e) => this.setHover(null, e));
      el.addEventListener("pointerup", (e) => {
        if (this.orbit.moved > 6) return;
        const role = this.pick(e);
        if (role) { this.flash(role); this.cb.onPick && this.cb.onPick(role); }
      });
    }
    onResize(w, h) { this.fit = Math.max(1, 1.4 / (w / h)); if (this.orbit) { this.orbit.maxR = 17 * this.fit; this.setView(this.view); } }

    box(w, h, d, x, y, z, mat, role, opt) {
      const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z); m.castShadow = !(opt && opt.noCast); m.receiveShadow = true;
      if (opt && opt.rot) m.rotation.set(...opt.rot);
      if (role) { m.userData.role = role; this.pickables.push(m); }
      (opt && opt.parent ? opt.parent : this.room).add(m);
      return m;
    }
    mesh(geo, mat, x, y, z, role) {
      const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
      if (role) { m.userData.role = role; this.pickables.push(m); }
      this.room.add(m); return m;
    }

    build() {
      const M = this.mats, F = this.fixed;
      this.room = new T.Group(); this.scene.add(this.room);
      const W = 7.2, D = 6, H = 3.1, bx = -W / 2, bz = -D / 2;

      // Zemin + döşeme altı
      this.box(W + 0.3, 0.16, D + 0.3, 0, -0.08, 0, M.floor, "floor", { noCast: true });
      this.box(W + 0.3, 0.14, D + 0.3, 0, -0.23, 0, F.dark, null, { noCast: true });
      // Arka duvar
      this.box(W + 0.3, H, 0.15, 0, H / 2, bz - 0.075, M.wall, "wall");
      // Sol duvar (pencere boşluklu): alt, üst, iki yan
      const wy = 0.85, wh = 1.75, wz0 = -1.5, wz1 = 1.1;
      this.box(0.15, wy, D, bx - 0.075, wy / 2, 0, M.wall, "wall");
      this.box(0.15, H - wy - wh, D, bx - 0.075, wy + wh + (H - wy - wh) / 2, 0, M.wall, "wall");
      this.box(0.15, wh, wz0 - bz, bx - 0.075, wy + wh / 2, (bz + wz0) / 2, M.wall, "wall");
      this.box(0.15, wh, D / 2 - wz1, bx - 0.075, wy + wh / 2, (wz1 + D / 2) / 2, M.wall, "wall");
      // Pencere: cam + doğrama
      const glass = new T.Mesh(new T.PlaneGeometry(wz1 - wz0, wh), F.glass);
      glass.rotation.y = Math.PI / 2; glass.position.set(bx - 0.12, wy + wh / 2, (wz0 + wz1) / 2); this.room.add(glass);
      const fz = (wz0 + wz1) / 2, fw = wz1 - wz0;
      [[0.07, fw + 0.14, wy], [0.07, fw + 0.14, wy + wh], [0.05, fw, wy + wh * 0.55]].forEach((b) => this.box(0.12, b[0], b[1], bx - 0.02, b[2], fz, M.trim, "trim", { noCast: true }));
      [wz0, fz, wz1].forEach((z) => this.box(0.12, wh, 0.07, bx - 0.02, wy + wh / 2, z, M.trim, "trim", { noCast: true }));
      this.box(0.3, 0.05, fw + 0.2, bx + 0.1, wy - 0.02, fz, M.trim, "trim");
      // Süpürgelik
      this.box(W, 0.1, 0.03, 0, 0.05, bz + 0.015, M.trim, "trim", { noCast: true });
      this.box(0.03, 0.1, D, bx + 0.015, 0.05, 0, M.trim, "trim", { noCast: true });

      // Halı
      this.box(3.9, 0.025, 2.6, -0.5, 0.013, 0.35, M.wall, "wall", { noCast: true });

      // Koltuk
      const sx = -0.7, sz = -1.55;
      this.box(2.7, 0.34, 1.0, sx, 0.33, sz, M.sofa, "sofa");
      this.box(2.7, 0.62, 0.24, sx, 0.72, sz - 0.4, M.sofa, "sofa");
      [-1, 1].forEach((s) => {
        this.box(0.24, 0.5, 1.0, sx + s * 1.47, 0.42, sz, M.sofa, "sofa");
        this.box(1.12, 0.16, 0.74, sx + s * 0.6, 0.58, sz + 0.1, M.sofa, "sofa");
        [-0.4, 0.4].forEach((z) => this.box(0.06, 0.16, 0.06, sx + s * 1.4, 0.08, sz + z, F.dark));
      });
      // Yastıklar
      this.box(0.46, 0.46, 0.14, sx - 0.95, 0.9, sz - 0.2, M.accent, "accent", { rot: [-0.28, 0.25, 0.06] });
      this.box(0.46, 0.46, 0.14, sx + 0.95, 0.9, sz - 0.2, M.accent, "accent", { rot: [-0.28, -0.2, -0.05] });
      this.box(0.38, 0.38, 0.12, sx - 0.5, 0.86, sz - 0.14, M.wall, "wall", { rot: [-0.32, 0.1, -0.1] });

      // Sehpa
      this.mesh(new T.CylinderGeometry(0.62, 0.62, 0.05, 48), M.trim, -0.6, 0.4, 0.45, "trim");
      this.mesh(new T.CylinderGeometry(0.05, 0.32, 0.38, 24), F.dark, -0.6, 0.19, 0.45);
      this.mesh(new T.CylinderGeometry(0.17, 0.1, 0.09, 32), M.accent, -0.42, 0.47, 0.52, "accent");
      this.box(0.3, 0.035, 0.22, -0.86, 0.445, 0.35, F.paper, null, { rot: [0, 0.4, 0] });
      this.box(0.27, 0.03, 0.2, -0.86, 0.478, 0.35, M.sofa, "sofa", { rot: [0, 0.25, 0] });

      // Berjer (5. ton)
      const ch = new T.Group(); ch.position.set(1.95, 0, 0.75); ch.rotation.y = -0.95; this.room.add(ch);
      this.box(0.82, 0.2, 0.8, 0, 0.36, 0, M.floor, "floor", { parent: ch });
      this.box(0.82, 0.62, 0.16, 0, 0.66, -0.36, M.floor, "floor", { parent: ch, rot: [-0.12, 0, 0] });
      [-1, 1].forEach((s) => {
        this.box(0.12, 0.34, 0.8, s * 0.42, 0.5, 0, M.floor, "floor", { parent: ch });
        [-0.32, 0.32].forEach((z) => this.box(0.05, 0.27, 0.05, s * 0.36, 0.135, z, F.dark, null, { parent: ch }));
      });
      this.box(0.36, 0.36, 0.11, 0.05, 0.62, -0.2, M.accent, "accent", { parent: ch, rot: [-0.3, 0, 0.1] });

      // Konsol / dolap + vazo
      const cx = 2.3, cz = bz + 0.3;
      this.box(1.7, 0.62, 0.48, cx, 0.53, cz, M.trim, "trim");
      [-0.75, 0.75].forEach((x) => [-0.17, 0.17].forEach((z) => this.box(0.05, 0.22, 0.05, cx + x, 0.11, cz + z, F.dark)));
      [-0.57, 0, 0.57].forEach((x) => this.box(0.01, 0.52, 0.01, cx + x + 0.283, 0.53, cz + 0.243, F.dark, null, { noCast: true }));
      const prof = [[0, 0], [0.11, 0], [0.16, 0.14], [0.13, 0.3], [0.06, 0.4], [0.075, 0.47]].map((p) => new T.Vector2(p[0], p[1]));
      this.mesh(new T.LatheGeometry(prof, 32), M.accent, cx - 0.4, 0.84, cz, "accent").material.side = T.DoubleSide;
      this.box(0.34, 0.05, 0.25, cx + 0.38, 0.865, cz, M.sofa, "sofa");
      this.box(0.3, 0.04, 0.22, cx + 0.38, 0.91, cz, F.paper);

      // Duvar tablosu
      const ax = -0.7, ay = 2.05, az = bz + 0.03;
      this.box(1.5, 1.0, 0.05, ax, ay, az, M.trim, "trim");
      this.box(1.36, 0.86, 0.02, ax, ay, az + 0.022, F.paper, null, { noCast: true });
      const disc = this.mesh(new T.CylinderGeometry(0.27, 0.27, 0.012, 48), M.accent, ax - 0.2, ay, az + 0.04, "accent");
      disc.rotation.x = Math.PI / 2; disc.castShadow = false;
      this.box(0.4, 0.5, 0.012, ax + 0.22, ay - 0.04, az + 0.036, M.sofa, "sofa", { noCast: true });
      // Raf
      this.box(1.3, 0.04, 0.22, cx, 1.75, bz + 0.11, M.trim, "trim");
      this.box(0.1, 0.3, 0.16, cx - 0.4, 1.92, bz + 0.1, M.floor, "floor");
      this.box(0.07, 0.24, 0.16, cx - 0.3, 1.89, bz + 0.1, M.accent, "accent");
      this.box(0.09, 0.27, 0.16, cx - 0.21, 1.905, bz + 0.1, F.paper);

      // Sarkıt
      this.mesh(new T.CylinderGeometry(0.008, 0.008, 1.0, 6), F.dark, -0.6, 2.75, 0.3);
      const shade = this.mesh(new T.ConeGeometry(0.34, 0.26, 40, 1, true), M.trim, -0.6, 2.2, 0.3, "trim");
      shade.material = M.trim.clone(); shade.material.side = T.DoubleSide; this.shadeMat = shade.material;
      this.bulb = this.mesh(new T.SphereGeometry(0.06, 16, 12), new T.MeshBasicMaterial({ color: 0xfff1d6 }), -0.6, 2.13, 0.3);
      this.bulb.castShadow = false;

      // Bitki
      this.mesh(new T.CylinderGeometry(0.2, 0.15, 0.36, 24), M.trim, bx + 0.55, 0.18, bz + 0.55, "trim");
      [[0, 0.75, 0, 0.3], [0.16, 0.98, 0.08, 0.22], [-0.14, 1.02, -0.06, 0.2], [0.02, 1.22, 0.02, 0.17]].forEach((p) => {
        const s = this.mesh(new T.IcosahedronGeometry(p[3], 1), F.leaf, bx + 0.55 + p[0], p[1], bz + 0.55 + p[2]);
        s.scale.y = 1.25;
      });
      this.mesh(new T.CylinderGeometry(0.02, 0.025, 0.4, 6), F.dark, bx + 0.55, 0.5, bz + 0.55);

      // Işıklar
      this.hemi = new T.HemisphereLight(0xffffff, 0xb9b2a6, 0.6); this.scene.add(this.hemi);
      this.sun = new T.DirectionalLight(0xffffff, 1); this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 5;
      const sc = this.sun.shadow.camera; sc.left = -6; sc.right = 6; sc.top = 6; sc.bottom = -6; sc.near = 0.5; sc.far = 24;
      this.scene.add(this.sun); this.scene.add(this.sun.target); this.sun.target.position.set(0, 0.5, 0);
      this.lamp = new T.PointLight(0xffc98a, 0, 7, 1.6); this.lamp.position.set(-0.6, 2.05, 0.3); this.scene.add(this.lamp);
      this.fill = new T.DirectionalLight(0xffffff, 0.22); this.fill.position.set(5, 4, 7); this.scene.add(this.fill);
      this.lightT = { sun: new T.Color(), sunI: 1, pos: new T.Vector3(), hemiI: 0.6, sky: new T.Color(), ground: new T.Color(), lamp: 0, glass: new T.Color() };
    }

    setLight(name, instant) {
      const p = LIGHTS[name] || LIGHTS.day, t = this.lightT;
      t.sun.set(p.sun); t.sunI = p.sunI; t.pos.set(...p.sunPos); t.hemiI = p.hemiI; t.sky.set(p.sky); t.ground.set(p.ground); t.lamp = p.lamp; t.glass.set(p.glass);
      if (instant || REDUCED) this.stepLight(1);
    }
    stepLight(k) {
      const t = this.lightT;
      this.sun.color.lerp(t.sun, k); this.sun.intensity += (t.sunI - this.sun.intensity) * k; this.sun.position.lerp(t.pos, k);
      this.hemi.intensity += (t.hemiI - this.hemi.intensity) * k; this.hemi.color.lerp(t.sky, k); this.hemi.groundColor.lerp(t.ground, k);
      this.lamp.intensity += (t.lamp - this.lamp.intensity) * k; this.fixed.glass.color.lerp(t.glass, k);
    }
    setView(name) { const v = VIEWS[name]; if (!v) return; this.view = name; this.orbit.goTo(v[0], v[1], v[2] * (this.fit || 1)); }
    /* colors: { wall, sofa, accent, trim, floor } → hex */
    setColors(colors, instant) {
      Object.keys(this.targets).forEach((r) => {
        if (!colors[r]) return;
        this.targets[r] = srgb(colors[r]);
        if (instant || REDUCED) this.mats[r].color.copy(this.targets[r]);
      });
    }
    pick(e) {
      this.ray.setFromCamera(this.ndc(e), this.camera);
      const hit = this.ray.intersectObjects(this.pickables, false)[0];
      return hit ? hit.object.userData.role : null;
    }
    setHover(role, e) {
      this.renderer.domElement.style.cursor = role ? "pointer" : this.orbit.dragging ? "grabbing" : "grab";
      const r = this.renderer.domElement.getBoundingClientRect();
      this.cb.onHover && this.cb.onHover(role, e.clientX - r.left, e.clientY - r.top);
      this.hover = role;
    }
    flash(role) { this.pulse = { role, t: 1 }; }
    frame(t) {
      const idle = performance.now() - this.orbit.lastInput > 3500 && !this.orbit.dragging;
      if (idle && !REDUCED) this.orbit.tAz = this.orbit.clamp(this.orbit.tAz + Math.sin(t * 0.00025) * 0.0006, this.orbit.minAz, this.orbit.maxAz);
      this.orbit.update();
      this.stepLight(0.06);
      for (const r in this.mats) {
        const m = this.mats[r];
        m.color.lerp(this.targets[r], 0.09);
        let e = this.hover === r ? 0.07 : 0;
        if (this.pulse.role === r) e += this.pulse.t * 0.3;
        m.emissive.setScalar(m.emissive.r + (e - m.emissive.r) * 0.2);
      }
      this.shadeMat.color.copy(this.mats.trim.color); this.shadeMat.emissive.copy(this.mats.trim.emissive);
      if (this.pulse.t > 0) this.pulse.t = Math.max(0, this.pulse.t - 0.04);
      this.bulb.material.color.setScalar(0.35 + Math.min(1, this.lamp.intensity) * 0.65);
    }
    /* Sahneyi düz zeminli bir 2D tuvale kopyalar; büyük görsellerde data: URL indirme sınırına takılmamak için Blob üretilir */
    snapshot(done) {
      this.renderer.render(this.scene, this.camera);
      const src = this.renderer.domElement, cv = document.createElement("canvas");
      cv.width = src.width; cv.height = src.height;
      const g = cv.getContext("2d");
      g.fillStyle = "#F4F3EF"; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(src, 0, 0);
      cv.toBlob(done, "image/png");
    }
  }

  /* ------------------------------------------------------------------ */
  /* CIE Lab 3D renk uzayı                                               */
  /* ------------------------------------------------------------------ */
  class LabCloud extends Stage {
    constructor(container, cb) {
      super(container, 40);
      this.cb = cb || {}; this.items = [];
      this.group = new T.Group(); this.scene.add(this.group);
      // L* ekseni ve a*/b* halkaları
      const lineMat = new T.LineBasicMaterial({ color: 0x8a8a92, transparent: true, opacity: 0.45 });
      const axis = new T.BufferGeometry().setFromPoints([new T.Vector3(0, -2.7, 0), new T.Vector3(0, 2.7, 0)]);
      this.group.add(new T.Line(axis, lineMat));
      [1.5, 3].forEach((r) => {
        const pts = []; for (let i = 0; i <= 96; i++) { const a = (i / 96) * Math.PI * 2; pts.push(new T.Vector3(Math.cos(a) * r, -2.7, Math.sin(a) * r)); }
        this.group.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), lineMat));
      });
      this.geo = new T.IcosahedronGeometry(0.085, 1);
      this.mat = new T.MeshBasicMaterial();
      this.marker = new T.Mesh(new T.TorusGeometry(0.17, 0.018, 8, 40), new T.MeshBasicMaterial({ color: 0x16161a }));
      this.marker.visible = false; this.group.add(this.marker);
      this.orbit = new Orbit(this.camera, this.renderer.domElement, { az: 0.6, pol: 1.2, r: 15, minPol: 0.2, maxPol: 2.9, minR: 5, maxR: 18 });
      this.orbit.goTo(0.6, 1.2, 9);
      this.ray = new T.Raycaster();
      const el = this.renderer.domElement; let raf = 0;
      el.style.cursor = "grab";
      el.addEventListener("pointermove", (e) => {
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          const it = this.orbit.dragging && this.orbit.moved > 6 ? null : this.pick(e);
          const r = el.getBoundingClientRect();
          el.style.cursor = it ? "pointer" : "grab";
          this.mark(it);
          this.cb.onHover && this.cb.onHover(it, e.clientX - r.left, e.clientY - r.top);
        });
      });
      el.addEventListener("pointerleave", () => { this.mark(null); this.cb.onHover && this.cb.onHover(null, 0, 0); });
      el.addEventListener("pointerup", (e) => { if (this.orbit.moved > 6) return; const it = this.pick(e); if (it) this.cb.onPick && this.cb.onPick(it); });
    }
    pos(lab, v) { return v.set(lab[1] * 0.04, (lab[0] - 50) * 0.054, -lab[2] * 0.04); }
    setData(items) {
      this.items = items;
      if (this.inst) { this.group.remove(this.inst); this.inst.dispose(); }
      const inst = new T.InstancedMesh(this.geo, this.mat, Math.max(1, items.length));
      inst.count = items.length;
      const m = new T.Matrix4(), v = new T.Vector3(), c = new T.Color();
      items.forEach((it, i) => {
        m.makeTranslation(this.pos(it.lab, v).x, v.y, v.z); inst.setMatrixAt(i, m);
        inst.setColorAt(i, c.set(it.hex).convertSRGBToLinear());
      });
      inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere && inst.computeBoundingSphere();
      this.inst = inst; this.group.add(inst); this.mark(null);
    }
    pick(e) {
      if (!this.inst || !this.items.length) return null;
      this.ray.setFromCamera(this.ndc(e), this.camera);
      const hit = this.ray.intersectObject(this.inst, false)[0];
      return hit ? this.items[hit.instanceId] : null;
    }
    mark(it) {
      this.marker.visible = !!it; this.marked = it;
      if (it) this.pos(it.lab, this.marker.position);
    }
    frame() {
      const idle = performance.now() - this.orbit.lastInput > 2500 && !this.orbit.dragging && !this.marked;
      if (idle && !REDUCED) this.orbit.tAz += 0.0016;
      this.orbit.update();
      if (this.marker.visible) this.marker.quaternion.copy(this.camera.quaternion);
    }
  }

  window.Scene3D = { RoomScene, LabCloud, webglOk };
})();

// ===== Interaktivní 3D dům v úvodu =====
// Dům se natočí, střecha se rozevře a pod ní se objeví půdorys.
// Pokud prohlížeč neumí WebGL, zůstane vidět fotka (img.hero-fallback).
(function () {
  const box = document.getElementById('hero3d');
  if (!box || !window.THREE) return;

  const canvas = document.createElement('canvas');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
  } catch (e) { return; }
  if (!renderer.getContext()) return;
  box.insertBefore(canvas, box.firstChild);
  box.classList.add('is-3d');

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);

  // ---- Rozměry domu (m) ----
  const W = 12, D = 9, H = 3, T = 0.4, OV = 0.5;
  const PITCH = 35 * Math.PI / 180;
  const RISE = (D / 2) * Math.tan(PITCH);

  // Otvory ve venkovních zdech: strana, od, do, parapet, nadpraží, typ (w okno / d dveře)
  const OPEN = [
    ['front', 3.0, 5.4, 0.6, 2.3, 'w'],
    ['front', 8.0, 10.0, 0.9, 2.3, 'w'],
    ['front', 1.0, 2.0, 0.0, 2.2, 'd'],
    ['back', 0.9, 1.8, 1.5, 2.3, 'w'],
    ['back', 3.0, 4.0, 1.5, 2.3, 'w'],
    ['back', 8.0, 10.0, 0.9, 2.3, 'w'],
    ['left', 5.2, 7.2, 0.9, 2.3, 'w'],
    ['right', 1.4, 3.2, 0.9, 2.3, 'w'],
    ['right', 5.6, 7.6, 0.9, 2.3, 'w']
  ];
  // Příčky [x1, x2, z1, z2] – už s vynechanými dveřmi
  const PARTS = [
    [6.5, 6.65, 0.4, 3.55], [6.5, 6.65, 4.35, 6.0], [6.5, 6.65, 6.9, 8.6],
    [0.4, 1.0, 3.25, 3.4], [1.8, 3.2, 3.25, 3.4], [4.0, 5.35, 3.25, 3.4], [6.15, 6.5, 3.25, 3.4],
    [6.65, 11.6, 4.45, 4.6],
    [2.3, 2.45, 0.4, 3.25], [5.0, 5.15, 0.4, 3.25]
  ];
  // Dveře v půdorysu: pant [x,z], směr otevřeného křídla, směr zavřeného, šířka
  const DOORS = [
    [[1.0, D - T], [0, -1], [1, 0], 1.0],
    [[6.5, 6.0], [-1, 0], [0, 1], 0.9],
    [[6.5, 3.55], [-1, 0], [0, 1], 0.8],
    [[1.0, 3.25], [0, -1], [1, 0], 0.8],
    [[3.2, 3.25], [0, -1], [1, 0], 0.8],
    [[5.35, 3.25], [0, -1], [1, 0], 0.8]
  ];
  const ROOMS = [
    ['Obývací pokoj + kuchyně', 0.4, 6.5, 3.4, 8.6],
    ['Ložnice', 6.65, 11.6, 4.6, 8.6],
    ['Pokoj', 6.65, 11.6, 0.4, 4.45],
    ['Technická m.', 0.4, 2.3, 0.4, 3.25],
    ['Koupelna', 2.45, 5.0, 0.4, 3.25],
    ['WC', 5.15, 6.5, 0.4, 3.25]
  ];

  // ---- Světla a stín ----
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8c8b4, 0.78));
  const sun = new THREE.DirectionalLight(0xffffff, 0.8);
  sun.position.set(12, 20, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = -15; sc.right = 15; sc.top = 15; sc.bottom = -15; sc.near = 1; sc.far = 60;
  sun.shadow.bias = -0.0006;
  scene.add(sun);

  const ground = new THREE.Mesh(new THREE.CircleGeometry(16, 64), new THREE.ShadowMaterial({ opacity: 0.14 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const house = new THREE.Group();
  scene.add(house);
  const inner = new THREE.Group();
  inner.position.set(-W / 2, 0, -D / 2);
  house.add(inner);

  // ---- Obálka domu (zdi, štíty, okna) – při otevření zprůhlední ----
  const shellMats = [];
  function mat(color, extra) {
    const m = new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.9, metalness: 0, transparent: true }, extra || {}));
    shellMats.push(m);
    return m;
  }
  const wallMat = mat(0xf4f0ea);
  const plinthMat = mat(0x5a524b);
  const frameMat = mat(0xe9e5dd, { roughness: 0.6 });
  const glassMat = mat(0x3d5266, { roughness: 0.2, metalness: 0.3 });
  const doorMat = mat(0x8a5634, { roughness: 0.7 });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x9fbdf0, transparent: true, opacity: 0 });

  const shell = new THREE.Group();
  inner.add(shell);

  function addBox(parent, w, h, d, x, y, z, m, edges, edgeM) {
    const g = new THREE.BoxGeometry(w, h, d);
    const me = new THREE.Mesh(g, m);
    me.position.set(x, y, z);
    me.castShadow = me.receiveShadow = true;
    parent.add(me);
    if (edges) {
      const l = new THREE.LineSegments(new THREE.EdgesGeometry(g), edgeM || edgeMat);
      l.position.copy(me.position);
      parent.add(l);
    }
    return me;
  }

  addBox(shell, W, H, T, W / 2, H / 2, D - T / 2, wallMat, true);
  addBox(shell, W, H, T, W / 2, H / 2, T / 2, wallMat, true);
  addBox(shell, T, H, D - 2 * T, T / 2, H / 2, D / 2, wallMat, true);
  addBox(shell, T, H, D - 2 * T, W - T / 2, H / 2, D / 2, wallMat, true);
  const P = 0.45, E = 0.06;
  addBox(shell, W + E, P, T + E, W / 2, P / 2, D - T / 2, plinthMat);
  addBox(shell, W + E, P, T + E, W / 2, P / 2, T / 2, plinthMat);
  addBox(shell, T + E, P, D, T / 2, P / 2, D / 2, plinthMat);
  addBox(shell, T + E, P, D, W - T / 2, P / 2, D / 2, plinthMat);

  // Štíty
  const gShape = new THREE.Shape();
  gShape.moveTo(0, H); gShape.lineTo(-D, H); gShape.lineTo(-D / 2, H + RISE); gShape.lineTo(0, H);
  const gGeo = new THREE.ExtrudeGeometry(gShape, { depth: T, bevelEnabled: false });
  [0, W - T].forEach(function (x) {
    const m = new THREE.Mesh(gGeo, wallMat);
    m.rotation.y = Math.PI / 2;
    m.position.set(x, 0, 0);
    m.castShadow = m.receiveShadow = true;
    shell.add(m);
    const l = new THREE.LineSegments(new THREE.EdgesGeometry(gGeo), edgeMat);
    l.rotation.copy(m.rotation); l.position.copy(m.position);
    shell.add(l);
  });

  // Okna a dveře
  OPEN.forEach(function (o) {
    const side = o[0], a = (o[1] + o[2]) / 2, w = o[2] - o[1], h = o[4] - o[3], cy = (o[3] + o[4]) / 2;
    const isDoor = o[5] === 'd';
    const along = side === 'front' || side === 'back';
    const out = side === 'front' || side === 'right' ? 1 : -1;
    const base = side === 'front' ? D : side === 'back' ? 0 : side === 'left' ? 0 : W;
    function place(ww, hh, dep, off, m) {
      if (along) addBox(shell, ww, hh, dep, a, cy, base + out * off, m);
      else addBox(shell, dep, hh, ww, base + out * off, cy, a, m);
    }
    place(w + 0.14, h + (isDoor ? 0.07 : 0.14), 0.06, 0.02, frameMat);
    place(w, h, 0.08, 0.035, isDoor ? doorMat : glassMat);
  });

  // ---- Střecha ze dvou polovin ----
  function roofTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#a54a30'; g.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 8; r++) {
      const y = r * 32;
      g.fillStyle = 'rgba(255,205,175,.10)'; g.fillRect(0, y, 256, 9);
      g.fillStyle = 'rgba(55,18,8,.38)'; g.fillRect(0, y + 26, 256, 6);
      for (let k = 0; k < 8; k++) {
        g.fillStyle = 'rgba(55,18,8,.22)';
        g.fillRect(k * 32 + (r % 2 ? 16 : 0), y, 2, 28);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(7, 3.5);
    return t;
  }
  const roofMat = new THREE.MeshStandardMaterial({ map: roofTexture(), roughness: 0.8, transparent: true });
  const RL = Math.hypot(D / 2, RISE) + OV / Math.cos(PITCH);
  const RW = W + 2 * OV;
  const eaveY = H - OV * Math.tan(PITCH);

  function roofHalf(front) {
    const holder = new THREE.Group();
    holder.position.set(W / 2, eaveY, front ? D + OV : -OV);
    if (!front) holder.rotation.y = Math.PI;
    const pivot = new THREE.Group();
    holder.add(pivot);
    const m = new THREE.Mesh(new THREE.BoxGeometry(RW, 0.2, RL), roofMat);
    m.position.set(0, 0.1, -RL / 2);
    m.castShadow = m.receiveShadow = true;
    pivot.add(m);
    inner.add(holder);
    return { holder: holder, pivot: pivot };
  }
  const chimMat = new THREE.MeshStandardMaterial({ color: 0x7c4a3a, roughness: 0.9, transparent: true });
  const roofF = roofHalf(true);
  const roofB = roofHalf(false);
  // Komín na zadní polovině
  (function () {
    const s = RL * 0.6, up = 0.75;
    const ch = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.7, 0.62), chimMat);
    ch.rotation.x = -PITCH;
    ch.position.set(-2.2, 0.1 + up * Math.cos(PITCH), -s - up * Math.sin(PITCH));
    ch.castShadow = true;
    roofB.pivot.add(ch);
  })();

  // ---- Příčky, které vyrostou z výkresu ----
  const parts = new THREE.Group();
  inner.add(parts);
  const partMat = new THREE.MeshStandardMaterial({ color: 0xdbe6fa, roughness: 0.8, transparent: true, opacity: 0 });
  const partEdge = new THREE.LineBasicMaterial({ color: 0x5f86c9, transparent: true, opacity: 0 });
  const PH = 1.1;
  PARTS.forEach(function (p) {
    addBox(parts, p[1] - p[0], PH, p[3] - p[2], (p[0] + p[1]) / 2, PH / 2, (p[2] + p[3]) / 2, partMat, true, partEdge);
  });
  parts.scale.y = 0.001;

  // ---- Technický výkres (půdorys) na podlaze ----
  const M = 1.4, PW = W + 2 * M, PD = D + 2 * M, S = 140;
  const bp = document.createElement('canvas');
  bp.width = Math.round(PW * S); bp.height = Math.round(PD * S);
  const BG = '#17396e', INK = '#eef4ff';

  function drawPlan() {
    const g = bp.getContext('2d');
    const X = function (x) { return (x + M) * S; };
    const Y = function (z) { return (z + M) * S; };
    const font = "'Archivo', system-ui, sans-serif";
    g.fillStyle = BG; g.fillRect(0, 0, bp.width, bp.height);

    g.strokeStyle = 'rgba(170,200,255,.10)'; g.lineWidth = 1;
    for (let x = -M; x <= W + M + 0.01; x += 0.5) { g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), bp.height); g.stroke(); }
    for (let z = -M; z <= D + M + 0.01; z += 0.5) { g.beginPath(); g.moveTo(0, Y(z)); g.lineTo(bp.width, Y(z)); g.stroke(); }
    g.strokeStyle = 'rgba(170,200,255,.35)'; g.lineWidth = 3;
    g.strokeRect(X(-M + 0.25), Y(-M + 0.25), (PW - 0.5) * S, (PD - 0.5) * S);

    function rect(x1, x2, z1, z2) { g.fillRect(X(x1), Y(z1), (x2 - x1) * S, (z2 - z1) * S); }
    function line(x1, z1, x2, z2) { g.beginPath(); g.moveTo(X(x1), Y(z1)); g.lineTo(X(x2), Y(z2)); g.stroke(); }

    // Zařízení (tenké čáry)
    g.strokeStyle = 'rgba(238,244,255,.6)'; g.lineWidth = 2;
    g.strokeRect(X(0.4), Y(3.4), 3.0 * S, 0.62 * S);           // kuchyňská linka
    g.strokeRect(X(0.4), Y(4.02), 0.62 * S, 1.6 * S);
    g.strokeRect(X(2.5), Y(0.45), 1.7 * S, 0.75 * S);           // vana
    g.beginPath(); g.ellipse(X(5.82), Y(0.75), 0.2 * S, 0.3 * S, 0, 0, Math.PI * 2); g.stroke(); // WC
    g.strokeRect(X(2.5), Y(2.55), 0.9 * S, 0.65 * S);           // umyvadlo

    // Zdi
    g.fillStyle = INK;
    rect(0, W, 0, T); rect(0, W, D - T, D); rect(0, T, 0, D); rect(W - T, W, 0, D);
    PARTS.forEach(function (p) { rect(p[0], p[1], p[2], p[3]); });

    // Otvory ve zdech
    OPEN.forEach(function (o) {
      const side = o[0], a1 = o[1], a2 = o[2];
      let r;
      if (side === 'front') r = [a1, a2, D - T, D];
      else if (side === 'back') r = [a1, a2, 0, T];
      else if (side === 'left') r = [0, T, a1, a2];
      else r = [W - T, W, a1, a2];
      g.fillStyle = BG; rect(r[0], r[1], r[2], r[3]);
      if (o[5] === 'w') {
        g.strokeStyle = INK; g.lineWidth = 2.5;
        [0, 0.5, 1].forEach(function (k) {
          if (side === 'front' || side === 'back') { const z = r[2] + k * T; line(a1, z, a2, z); }
          else { const x = r[0] + k * T; line(x, a1, x, a2); }
        });
      }
    });

    // Dveře – křídlo a oblouk
    g.strokeStyle = INK; g.lineWidth = 2.5;
    DOORS.forEach(function (d) {
      const hx = d[0][0], hz = d[0][1], o = d[1], c = d[2], len = d[3];
      line(hx, hz, hx + o[0] * len, hz + o[1] * len);
      const a1 = Math.atan2(o[1], o[0]), a2 = Math.atan2(c[1], c[0]);
      const ccw = ((a2 - a1 + Math.PI * 2) % (Math.PI * 2)) > Math.PI;
      g.save(); g.setLineDash([10, 8]); g.lineWidth = 1.8;
      g.beginPath(); g.arc(X(hx), Y(hz), len * S, a1, a2, ccw); g.stroke();
      g.restore();
    });

    // Názvy místností a plochy
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK;
    ROOMS.forEach(function (r) {
      const w = (r[2] - r[1]) * S - 0.35 * S;
      const cx = X((r[1] + r[2]) / 2), cy = Y((r[3] + r[4]) / 2);
      let fs = 46;
      g.font = '700 ' + fs + 'px ' + font;
      while (g.measureText(r[0]).width > w && fs > 22) { fs -= 2; g.font = '700 ' + fs + 'px ' + font; }
      g.fillText(r[0], cx, cy - fs * 0.45);
      const area = ((r[2] - r[1]) * (r[4] - r[3])).toFixed(1).replace('.', ',') + ' m²';
      g.font = '500 ' + Math.round(fs * 0.78) + 'px ' + font;
      g.globalAlpha = 0.75; g.fillText(area, cx, cy + fs * 0.6); g.globalAlpha = 1;
    });

    // Kóty
    function dimH(xs, z, size) {
      g.strokeStyle = INK; g.lineWidth = 2; g.fillStyle = INK;
      line(xs[0], z, xs[xs.length - 1], z);
      g.font = '500 ' + size + 'px ' + font; g.textBaseline = 'bottom';
      xs.forEach(function (x, i) {
        line(x - 0.09, z + 0.09, x + 0.09, z - 0.09);
        line(x, z - 0.15, x, z + 0.15);
        if (i) g.fillText(Math.round((x - xs[i - 1]) * 1000).toLocaleString('cs-CZ'), X((x + xs[i - 1]) / 2), Y(z) - 8);
      });
    }
    function dimV(zs, x, size) {
      g.strokeStyle = INK; g.lineWidth = 2;
      line(x, zs[0], x, zs[zs.length - 1]);
      zs.forEach(function (z, i) {
        line(x - 0.09, z + 0.09, x + 0.09, z - 0.09);
        line(x - 0.15, z, x + 0.15, z);
        if (i) {
          g.save(); g.translate(X(x) - 8, Y((z + zs[i - 1]) / 2)); g.rotate(-Math.PI / 2);
          g.font = '500 ' + size + 'px ' + font; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.fillStyle = INK;
          g.fillText(Math.round((z - zs[i - 1]) * 1000).toLocaleString('cs-CZ'), 0, 0);
          g.restore();
        }
      });
    }
    g.textAlign = 'center';
    dimH([0, 1.0, 2.0, 3.0, 5.4, 8.0, 10.0, W], D + 0.5, 30);
    dimH([0, W], D + 1.0, 36);
    dimV([0, 5.2, 7.2, D], -0.5, 30);
    dimV([0, D], -1.0, 36);

    // Popisové pole
    g.textBaseline = 'middle'; g.fillStyle = INK;
    g.textAlign = 'left'; g.font = '800 46px ' + font;
    g.fillText('PŮDORYS 1.NP', X(0), Y(-0.7));
    g.textAlign = 'right'; g.font = '500 32px ' + font; g.globalAlpha = 0.8;
    g.fillText('M 1:100  ·  ilustrační výkres', X(W), Y(-0.7));
    g.globalAlpha = 1;
  }
  drawPlan();
  const bpTex = new THREE.CanvasTexture(bp);
  bpTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const bpMat = new THREE.MeshBasicMaterial({ map: bpTex, transparent: true, opacity: 0, depthWrite: false });
  const bpMesh = new THREE.Mesh(new THREE.PlaneGeometry(PW, PD), bpMat);
  bpMesh.rotation.x = -Math.PI / 2;
  bpMesh.position.set(W / 2, 0.03, D / 2);
  inner.add(bpMesh);
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load("700 40px 'Archivo'"), document.fonts.load("500 30px 'Archivo'"), document.fonts.load("800 40px 'Archivo'")])
      .then(function () { drawPlan(); bpTex.needsUpdate = true; }).catch(function () {});
  }

  // ---- Ovládání ----
  const btn = box.querySelector('.hero3d-btn');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let open = 0, target = 0, angle = reduce ? 0.55 : -1.3, aspect = 1;
  let dragging = false, x0 = 0, resumeAt = 0, userToggled = false;
  const t0 = performance.now();
  let last = t0;

  function setTarget(v) {
    target = v;
    if (btn) btn.textContent = v ? 'Zavřít střechu' : 'Odkrýt střechu';
    if (reduce) open = v;
  }
  if (btn) btn.addEventListener('click', function () { userToggled = true; setTarget(target ? 0 : 1); });
  setTimeout(function () { if (!userToggled) setTarget(1); }, reduce ? 0 : 2600);

  canvas.addEventListener('pointerdown', function (e) {
    dragging = true; x0 = e.clientX;
    canvas.setPointerCapture(e.pointerId);
    box.classList.add('is-drag');
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    angle += (e.clientX - x0) * 0.008;
    x0 = e.clientX;
  });
  function endDrag() { dragging = false; resumeAt = performance.now() + 2500; box.classList.remove('is-drag'); }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // ---- Animace ----
  const clamp = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; };
  const ease = function (x) { x = clamp(x); return x * x * (3 - 2 * x); };
  let shadowsOn = true;

  function apply() {
    const r = ease(open * 1.5);
    const f = ease((open - 0.25) / 0.6);
    const b = ease((open - 0.4) / 0.6);
    const c = ease(open);

    const rot = PITCH + r * (Math.PI * 0.6 - PITCH);
    roofF.pivot.rotation.x = rot; roofB.pivot.rotation.x = rot;
    roofF.holder.position.y = roofB.holder.position.y = eaveY + r * 0.4;
    const ro = 1 - 0.8 * f;
    roofMat.opacity = chimMat.opacity = ro; roofMat.depthWrite = chimMat.depthWrite = ro > 0.98;

    shellMats.forEach(function (m) { m.opacity = 1 - 0.9 * f; m.depthWrite = f < 0.02; });
    edgeMat.opacity = 0.95 * f;
    const sh = f < 0.5;
    if (sh !== shadowsOn) { shadowsOn = sh; [shell, roofF.holder, roofB.holder].forEach(function (g) { g.traverse(function (o) { if (o.isMesh) o.castShadow = sh; }); }); }

    bpMat.opacity = b;
    parts.scale.y = Math.max(0.001, b);
    partMat.opacity = 0.75 * b;
    partEdge.opacity = b;

    const el = (22 + 34 * c) * Math.PI / 180;
    const fit = aspect < 1.05 ? 1.05 / aspect : 1;
    const R = (29 + 5 * c) * fit;
    camera.position.set(0, Math.sin(el) * R, Math.cos(el) * R);
    camera.lookAt(0, 2.6 - 2.3 * c, 0);
  }

  function resize() {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(box);
  resize();

  let running = false;
  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = (now - t0) / 1000;
    if (!dragging && now > resumeAt && !reduce) angle += dt * (0.16 + 1.5 * Math.exp(-t * 1.3));
    house.rotation.y = angle;
    const sp = 0.5;
    if (open < target) open = Math.min(target, open + dt * sp);
    else if (open > target) open = Math.max(target, open - dt * sp);
    apply();
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  function start() { if (running) return; running = true; last = performance.now(); requestAnimationFrame(frame); }
  function stop() { running = false; }
  new IntersectionObserver(function (en) { en[0].isIntersecting && !document.hidden ? start() : stop(); }).observe(box);
  document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });
  apply();
  renderer.render(scene, camera);
})();

"use strict";

/* ============================================================================
   3D LAB INSTRUMENTS, BOARDS, COMPONENTS & CATENARY WIRE ENGINE (Three.js)
   ============================================================================ */

window.Lab3D = (() => {
  const { fmt, fmtEng, resistorColorBands } = window.Physics;

  /* ---------- Shared Materials & Helpers ---------- */
  function makeMat(color, roughness = 0.45, metalness = 0.05, extra = {}) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  }

  function makeCanvasTex(w, h, drawFn) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    drawFn(ctx, w, h);
    const tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return { cv, ctx, tex, redraw: () => { drawFn(ctx, w, h); tex.needsUpdate = true; } };
  }

  function registerInteractive(registry, mesh, meta) {
    mesh.userData.interactive = meta;
    registry.interactables.push(mesh);
    return mesh;
  }

  function createBananaJack(registry, parent, id, label, colorHex, x, y, z, normalDir = 'y') {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    if (normalDir === 'z') g.rotation.x = Math.PI / 2;
    if (normalDir === '-z') g.rotation.x = -Math.PI / 2;

    const rimMat = makeMat(0xd4d8de, 0.3, 0.75);
    const colMat = makeMat(colorHex, 0.35, 0.1);
    const holeMat = makeMat(0x090b0f, 0.9, 0.0);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.06, 20), rimMat);
    base.position.y = 0.03;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.14, 20), colMat);
    collar.position.y = 0.11;
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 16), holeMat);
    hole.position.y = 0.115;

    // Subtle glowing selection ring (hidden by default, shown when wiring)
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.22, 24), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.19;

    g.add(base, collar, hole, ring);
    parent.add(g);

    // Hitbox slightly larger for easy clicking
    const hit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 0.28, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.y = 0.12;
    g.add(hit);

    const jackInfo = { id, label, group: g, tipAnchor: new THREE.Object3D(), ring, ringMat, color: colorHex };
    jackInfo.tipAnchor.position.set(0, 0.19, 0);
    g.add(jackInfo.tipAnchor);

    registry.jacks[id] = jackInfo;
    registerInteractive(registry, hit, {
      kind: 'jack',
      jackId: id,
      title: `منفذ توصيل: ${label}`,
      subtitle: 'اضغط لتوصيل سلك أو فكه',
      highlightTarget: collar
    });
    return jackInfo;
  }

  /* ---------- Axial 4-Band Color-Coded 3D Resistor Builder ---------- */
  function createAxialResistorGroup(ohms = 1000, spanLen = 1.0, bodyScale = 1.0) {
    const rg = new THREE.Group();
    const { bands } = resistorColorBands(ohms);

    const leadMat = makeMat(0xcbd5e1, 0.25, 0.85);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xe6d2aa,
      roughness: 0.42,
      metalness: 0.06,
      emissive: 0xff3b00,
      emissiveIntensity: 0
    });

    const half = Math.max(0.45, spanLen * 0.5);
    const bodyLen = Math.min(0.68 * bodyScale, spanLen * 0.62);
    const bodyRad = 0.125 * bodyScale;

    // Horizontal lead bar + vertical leg drops into sockets
    const hLead = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * bodyScale, 0.022 * bodyScale, spanLen, 10), leadMat);
    hLead.rotation.z = Math.PI / 2;
    hLead.castShadow = true;
    rg.add(hLead);

    [-half, half].forEach(lx => {
      const vLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * bodyScale, 0.022 * bodyScale, 0.24, 10), leadMat);
      vLeg.position.set(lx, -0.11, 0);
      rg.add(vLeg);
    });

    // Ceramic body + slightly bulged end caps
    const core = new THREE.Mesh(new THREE.CylinderGeometry(bodyRad, bodyRad, bodyLen, 20), bodyMat);
    core.rotation.z = Math.PI / 2;
    core.castShadow = true;
    rg.add(core);

    [-bodyLen * 0.43, bodyLen * 0.43].forEach(cx => {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(bodyRad * 1.14, bodyRad * 1.14, bodyLen * 0.17, 20), bodyMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = cx;
      rg.add(cap);
    });

    // 4 Color Code Bands
    const bandXs = [-bodyLen * 0.27, -bodyLen * 0.1, bodyLen * 0.07, bodyLen * 0.28];
    const bandMats = bandXs.map((bx, i) => {
      const bm = makeMat(bands[i], 0.35, 0.1);
      const bmMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(bodyRad * 1.03, bodyRad * 1.03, bodyLen * (i === 3 ? 0.07 : 0.085), 20),
        bm
      );
      bmMesh.rotation.z = Math.PI / 2;
      bmMesh.position.x = bx;
      rg.add(bmMesh);
      return bm;
    });

    function updateBands(newOhms) {
      const nb = resistorColorBands(newOhms).bands;
      bandMats.forEach((m, i) => m.color.set(nb[i]));
    }

    return { group: rg, bodyMat, bandMats, updateBands };
  }

  /* ---------- 1. Lab Workbench Environment ---------- */
  function buildWorkbench(scene) {
    const group = new THREE.Group();

    // Main ESD Mat Tabletop
    const texObj = makeCanvasTex(1024, 512, (ctx, w, h) => {
      ctx.fillStyle = '#182232';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(94, 234, 212, 0.07)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= w; x += 32) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      for (let y = 0; y <= h; y += 32) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(94, 234, 212, 0.15)';
      ctx.lineWidth = 2;
      ctx.strokeRect(18, 18, w - 36, h - 36);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.font = 'bold 16px monospace';
      ctx.fillText('PHYS201 · ESD WORKBENCH SURFACE', 34, h - 30);
    });

    const topMat = makeMat(0xffffff, 0.72, 0.08, { map: texObj.tex });
    const woodMat = makeMat(0x3b2618, 0.65, 0.05);

    const mat = new THREE.Mesh(new THREE.BoxGeometry(23, 0.3, 13.5), topMat);
    mat.position.y = -0.15;
    mat.receiveShadow = true;

    const desk = new THREE.Mesh(new THREE.BoxGeometry(24.4, 0.7, 14.6), woodMat);
    desk.position.y = -0.52;
    desk.receiveShadow = true;

    group.add(mat, desk);
    scene.add(group);
    return { group, topMat, mat };
  }

  /* ---------- 2. BK Precision 3010 Function Generator ---------- */
  function buildFuncGen(registry, stateRef, onUpdate) {
    const g = new THREE.Group();
    const bodyW = 4.6, bodyH = 1.65, bodyD = 2.2;

    const shellMat = makeMat(0x23262b, 0.55, 0.2);
    const body = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, bodyD), shellMat);
    body.position.y = bodyH / 2 + 0.12;
    body.castShadow = body.receiveShadow = true;
    g.add(body);

    // Tilt stand bar underneath
    const stand = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 0.14), makeMat(0x111317, 0.5, 0.5));
    stand.position.set(0, 0.06, 0.65);
    g.add(stand);

    // Dynamic Front Faceplate Canvas
    const faceTex = makeCanvasTex(1024, 384, (ctx, w, h) => {
      const s = stateRef();
      ctx.fillStyle = '#202226';
      ctx.fillRect(0, 0, w, h);

      // Orange B+K strip
      const grad = ctx.createLinearGradient(0, 20, 0, 72);
      grad.addColorStop(0, '#e88b38');
      grad.addColorStop(1, '#bd641a');
      ctx.fillStyle = grad;
      ctx.fillRect(26, 22, 570, 50);
      ctx.fillStyle = '#231305';
      ctx.font = 'bold 21px Arial';
      ctx.fillText('3010 FUNCTION GENERATOR', 220, 54);
      ctx.font = 'bold 11px Arial';
      ctx.fillText('B+K PRECISION', 38, 44);
      ctx.fillText('DYNASCAN CORP.', 38, 59);

      // Silver right section
      ctx.fillStyle = '#c8c8c3';
      ctx.fillRect(615, 18, 385, 348);
      ctx.strokeStyle = '#777';
      ctx.lineWidth = 4;
      ctx.strokeRect(615, 18, 385, 348);

      // Digital Frequency LCD readout box
      ctx.fillStyle = '#071a12';
      ctx.fillRect(28, 250, 565, 92);
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 2;
      ctx.strokeRect(28, 250, 565, 92);

      ctx.fillStyle = s.fgPower ? '#4ade80' : '#1b3d2b';
      ctx.font = 'bold 42px monospace';
      const fStr = s.fgPower ? fmtEng(s.f, 'Hz') : 'POWER OFF';
      ctx.fillText(fStr, 48, 306);

      ctx.fillStyle = s.fgPower ? '#94f5d2' : '#1b3d2b';
      ctx.font = 'bold 19px monospace';
      const waveMap = { sine: 'SINE ~', square: 'SQUARE ⊓', triangle: 'TRI △' };
      ctx.fillText(`${waveMap[s.wave] || 'SINE'}   Vin=${fmt(s.Vin, 2)}V`, 350, 305);

      // Labels
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 14px Arial';
      ctx.fillText('POWER', 34, 112);
      ctx.fillText('— RANGE Hz —', 200, 112);
      ctx.fillText('— FUNCTION —', 442, 112);

      const labs = ['1', '10', '100', '1K', '10K', '100K'];
      labs.forEach((l, i) => {
        ctx.fillStyle = i === s.fgRangeIdx ? '#fbbf24' : '#cbd5e1';
        ctx.fillText(l, 152 + i * 44, 136);
      });

      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 14px Arial';
      ctx.fillText('OFFSET', 642, 46);
      ctx.fillText('AMPLITUDE', 630, 212);
      ctx.fillText('FREQUENCY', 790, 46);
      ctx.fillText('50Ω OUT', 918, 175);
      ctx.fillText('GND', 935, 290);

      // Dial scale circle
      const cx = 828, cy = 185, r = 82;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#deded8'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#555'; ctx.stroke();
      for (let i = 0; i <= 40; i++) {
        const a = (-140 + i * 7) * Math.PI / 180;
        const len = i % 4 === 0 ? 14 : 7;
        ctx.beginPath();
        ctx.moveTo(cx + Math.sin(a) * (r - 4), cy - Math.cos(a) * (r - 4));
        ctx.lineTo(cx + Math.sin(a) * (r - 4 - len), cy - Math.cos(a) * (r - 4 - len));
        ctx.strokeStyle = '#111';
        ctx.lineWidth = i % 4 === 0 ? 2.5 : 1.2;
        ctx.stroke();
        if (i % 4 === 0) {
          ctx.fillStyle = '#111';
          ctx.font = 'bold 13px Arial';
          ctx.fillText(String(i / 4), cx + Math.sin(a) * (r - 28) - 4, cy - Math.cos(a) * (r - 28) + 5);
        }
      }
    });

    const frontFace = new THREE.Mesh(
      new THREE.PlaneGeometry(bodyW - 0.08, bodyH - 0.08),
      makeMat(0xffffff, 0.4, 0.1, { map: faceTex.tex })
    );
    frontFace.position.set(0, bodyH / 2 + 0.12, bodyD / 2 + 0.005);
    g.add(frontFace);

    // Interactive Power LED & Button
    const ledMat = new THREE.MeshStandardMaterial({ color: 0xff2b2b, emissive: 0xff2200, emissiveIntensity: 1.5 });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 16), ledMat);
    led.position.set(-1.95, 1.38, bodyD / 2 + 0.02);
    g.add(led);

    const pwrBtn = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.12), makeMat(0xe8702a, 0.35, 0.1));
    pwrBtn.position.set(-1.95, 1.05, bodyD / 2 + 0.04);
    g.add(pwrBtn);
    registerInteractive(registry, pwrBtn, {
      kind: 'button',
      title: 'زر تشغيل مولّد الإشارات (POWER)',
      subtitle: 'اضغط لتشغيل/إيقاف BK 3010',
      onClick: () => {
        const s = stateRef();
        s.fgPower = !s.fgPower;
        window.LabAudio.playClick();
        onUpdate();
      }
    });

    // 6 Range Push Buttons
    const ranges = [1, 10, 100, 1000, 10000, 100000];
    const rangeBtns = ranges.map((mult, i) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.32, 0.11), makeMat(0xdcdad2, 0.4, 0.1));
      b.position.set(-1.55 + i * 0.2, 1.05, bodyD / 2 + 0.04);
      g.add(b);
      registerInteractive(registry, b, {
        kind: 'button',
        title: `نطاق التردد ×${mult} Hz`,
        subtitle: 'اضغط لاختيار مدى التردد',
        onClick: () => {
          const s = stateRef();
          s.fgRangeIdx = i;
          s.f = mult * s.fgDial;
          window.LabAudio.playClick();
          onUpdate();
        }
      });
      return b;
    });

    // 3 Waveform Buttons (Sine, Square, Triangle)
    const waves = [['sine', 'موجة جيبية Sine'], ['square', 'موجة مربعة Square'], ['triangle', 'موجة مثلثية Triangle']];
    const waveBtns = waves.map(([wKey, wLabel], i) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 0.11), makeMat(0xdcdad2, 0.4, 0.1));
      b.position.set(-0.2 + i * 0.24, 1.05, bodyD / 2 + 0.04);
      g.add(b);
      registerInteractive(registry, b, {
        kind: 'button',
        title: `شكل الموجة: ${wLabel}`,
        subtitle: 'اضغط لتغيير نوع الإشارة',
        onClick: () => {
          const s = stateRef();
          s.wave = wKey;
          window.LabAudio.playClick();
          onUpdate();
        }
      });
      return b;
    });

    // Main Frequency Dial Knob
    function makeKnob(r, h, x, y) {
      const kg = new THREE.Group();
      kg.position.set(x, y, bodyD / 2 + 0.06);
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.06, h, 28), makeMat(0x181a1e, 0.4, 0.2));
      cyl.rotation.x = Math.PI / 2;
      const ptr = new THREE.Mesh(new THREE.BoxGeometry(0.04, r * 0.8, 0.04), makeMat(0xffffff, 0.3, 0));
      ptr.position.set(0, r * 0.45, h / 2 + 0.01);
      kg.add(cyl, ptr);
      g.add(kg);
      return kg;
    }

    const freqKnob = makeKnob(0.32, 0.18, 1.42, 0.96);
    registerInteractive(registry, freqKnob.children[0], {
      kind: 'knob',
      title: 'مقبض التردد الرئيسي (FREQUENCY)',
      subtitle: 'اسحب لأعلى/أسفل أو يمين/يسار لتغيير التردد',
      onDrag: (dx, dy) => {
        const s = stateRef();
        s.fgDial = Math.max(0.2, Math.min(10, s.fgDial + (dx - dy) * 0.025));
        s.f = ranges[s.fgRangeIdx || 0] * s.fgDial;
        onUpdate();
      }
    });

    const ampKnob = makeKnob(0.18, 0.16, 0.72, 0.62);
    registerInteractive(registry, ampKnob.children[0], {
      kind: 'knob',
      title: 'مقبض السعة (AMPLITUDE)',
      subtitle: 'اسحب لتغيير جهد الدخل Vin (0.5V – 10V)',
      onDrag: (dx, dy) => {
        const s = stateRef();
        s.Vin = Math.max(0.5, Math.min(10, s.Vin + (dx - dy) * 0.03));
        onUpdate();
      }
    });

    // Jacks
    createBananaJack(registry, g, 'fg_out', '50Ω OUTPUT (مولّد الإشارة)', 0xdc2626, 2.02, 0.96, bodyD / 2, 'z');
    createBananaJack(registry, g, 'fg_gnd', 'GND (أرضي مولّد الإشارة)', 0x111827, 2.02, 0.48, bodyD / 2, 'z');

    function sync() {
      const s = stateRef();
      ledMat.emissiveIntensity = s.fgPower ? 2.0 : 0.0;
      ledMat.color.setHex(s.fgPower ? 0xff3b2b : 0x440000);
      pwrBtn.position.z = bodyD / 2 + (s.fgPower ? 0.015 : 0.055);
      rangeBtns.forEach((b, i) => {
        b.position.z = bodyD / 2 + (i === s.fgRangeIdx ? 0.015 : 0.055);
      });
      const wIdx = waves.findIndex(w => w[0] === s.wave);
      waveBtns.forEach((b, i) => {
        b.position.z = bodyD / 2 + (i === wIdx ? 0.015 : 0.055);
      });
      const dialAng = (140 - (s.fgDial / 10) * 280) * Math.PI / 180;
      freqKnob.rotation.z = dialAng;
      ampKnob.rotation.z = (135 - ((s.Vin - 0.5) / 9.5) * 270) * Math.PI / 180;
      faceTex.redraw();
    }

    return { group: g, sync };
  }

  /* ---------- 3. VIZ WP-704A DC Power Supply ---------- */
  function buildVizSupply(registry, stateRef, onUpdate) {
    const g = new THREE.Group();
    const W = 4.2, H = 2.25, D = 2.3;

    const housing = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), makeMat(0x526780, 0.45, 0.35));
    housing.position.y = H / 2;
    housing.castShadow = housing.receiveShadow = true;
    g.add(housing);

    const faceTex = makeCanvasTex(960, 540, (ctx, w, h) => {
      const s = stateRef();
      // Brushed metal faceplate
      const gr = ctx.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#d8dbdd');
      gr.addColorStop(1, '#b6b9bc');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#475a70';
      ctx.lineWidth = 24;
      ctx.strokeRect(12, 12, w - 24, h - 24);

      // Analog Meter Box
      ctx.fillStyle = '#0e1114';
      ctx.fillRect(300, 56, 330, 290);
      ctx.fillStyle = '#efe9d5';
      ctx.fillRect(314, 70, 302, 200);

      // Meter Arc & Needle
      const cx = 465, cy = 262;
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2;
      const P = (r, a) => [cx + r * Math.sin(a * Math.PI / 180), cy - r * Math.cos(a * Math.PI / 180)];
      const [ax, ay] = P(160, -48), [bx, by] = P(160, 48);
      ctx.beginPath(); ctx.moveTo(ax, ay);
      ctx.arc(cx, cy, 160, (-90 - 48) * Math.PI / 180, (-90 + 48) * Math.PI / 180);
      ctx.stroke();

      for (let v = 0; v <= 40; v += 2) {
        const a = -48 + (v / 40) * 96;
        const maj = v % 10 === 0;
        const [x1, y1] = P(160, a), [x2, y2] = P(maj ? 142 : 150, a);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
        ctx.lineWidth = maj ? 2.4 : 1.2;
        ctx.stroke();
        if (maj) {
          const [tx, ty] = P(125, a);
          ctx.fillStyle = '#111';
          ctx.font = 'bold 15px Arial';
          ctx.textAlign = 'center';
          ctx.fillText(String(v), tx, ty + 5);
        }
      }

      ctx.fillStyle = '#111';
      ctx.font = 'bold 14px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('WP-704A', cx, 222);
      ctx.font = '11px Arial';
      ctx.fillText('0-40V · 250mA', cx, 238);

      // Swinging Needle
      const targetVal = s.vizOn ? (s.vizShowMa ? Math.min(s.vizMa || 0, 250) / 250 : Math.min(s.Vs, 40) / 40) : 0;
      const needleAng = -48 + targetVal * 96;
      const [nx, ny] = P(155, needleAng);
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(nx, ny); ctx.stroke();

      // Digital Helper Pill on meter bezel
      ctx.fillStyle = '#071a12';
      ctx.fillRect(314, 282, 302, 50);
      ctx.fillStyle = s.vizOn ? '#fbbf24' : '#334155';
      ctx.font = 'bold 26px monospace';
      ctx.textAlign = 'center';
      const txt = s.vizOn ? (s.vizShowMa ? `${fmt(s.vizMa || 0, 1)} mA` : `${fmt(s.Vs, 2)} V`) : 'OFF';
      ctx.fillText(txt, 465, 316);

      // Text labels
      ctx.textAlign = 'left';
      ctx.fillStyle = '#111';
      ctx.font = 'bold 42px Arial';
      ctx.fillText('VIZ', 780, 75);
      ctx.font = 'bold 24px Arial';
      ctx.fillText('DC  +', 70, 118);
      ctx.fillText('−', 75, 256);
      ctx.fillText('GND', 55, 390);
      ctx.font = 'bold 22px Arial';
      ctx.fillText('VOLTS', 725, 330);
      ctx.fillText('POWER', 820, 420);
      ctx.fillText('MA / V', 665, 420);
    });

    const front = new THREE.Mesh(
      new THREE.PlaneGeometry(W - 0.08, H - 0.08),
      makeMat(0xffffff, 0.4, 0.15, { map: faceTex.tex })
    );
    front.position.set(0, H / 2, D / 2 + 0.005);
    g.add(front);

    // Voltage Knob
    const vKnobGroup = new THREE.Group();
    vKnobGroup.position.set(1.2, 0.92, D / 2 + 0.08);
    const vKnobCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.31, 0.22, 28), makeMat(0x181a1f, 0.4, 0.2));
    vKnobCyl.rotation.x = Math.PI / 2;
    const vPtr = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.04), makeMat(0xffffff, 0.3, 0));
    vPtr.position.set(0, 0.14, 0.12);
    vKnobGroup.add(vKnobCyl, vPtr);
    g.add(vKnobGroup);

    registerInteractive(registry, vKnobCyl, {
      kind: 'knob',
      title: 'مقبض ضبط الجهد VIZ WP-704A',
      subtitle: 'اسحب لتغيير جهد المصدر DC (0–40V)',
      onDrag: (dx, dy) => {
        const s = stateRef();
        const maxV = s.vizMax ?? 24;
        s.Vs = Math.max(0, Math.min(maxV, s.Vs + (dx - dy) * 0.08));
        onUpdate();
      }
    });

    // Power Toggle & Lamp
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xff2a1a, emissive: 0xff2200, emissiveIntensity: 1.5 });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), lampMat);
    lamp.position.set(1.65, 1.55, D / 2 + 0.04);
    g.add(lamp);

    const pwrSw = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.28, 12), makeMat(0xd4d8de, 0.2, 0.8));
    pwrSw.rotation.x = Math.PI / 3;
    pwrSw.position.set(1.65, 0.72, D / 2 + 0.12);
    g.add(pwrSw);
    registerInteractive(registry, pwrSw, {
      kind: 'switch',
      title: 'مفتاح تشغيل مصدر التغذية (POWER)',
      subtitle: 'اضغط لتشغيل/إيقاف VIZ WP-704A',
      onClick: () => {
        const s = stateRef();
        s.vizOn = !s.vizOn;
        window.LabAudio.playClick();
        onUpdate();
      }
    });

    // Meter Mode Switch
    const modeSw = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.26, 12), makeMat(0xd4d8de, 0.2, 0.8));
    modeSw.rotation.x = Math.PI / 3;
    modeSw.position.set(0.95, 0.72, D / 2 + 0.12);
    g.add(modeSw);
    registerInteractive(registry, modeSw, {
      kind: 'switch',
      title: 'مفتاح تبديل عداد VIZ (VOLTS / mA)',
      subtitle: 'اضغط للتبديل بين قراءة الفولت والتيار',
      onClick: () => {
        const s = stateRef();
        s.vizShowMa = !s.vizShowMa;
        window.LabAudio.playClick();
        onUpdate();
      }
    });

    // Terminals (+, -, GND)
    createBananaJack(registry, g, 'viz_pos', 'موجب مصدر الجهد (+ VIZ)', 0xdc2626, -1.25, 1.65, D / 2, 'z');
    createBananaJack(registry, g, 'viz_neg', 'سالب مصدر الجهد (− VIZ)', 0xfacc15, -1.25, 1.05, D / 2, 'z');
    createBananaJack(registry, g, 'viz_gnd', 'أرضي المصدر (GND)', 0x111827, -1.25, 0.45, D / 2, 'z');

    function sync() {
      const s = stateRef();
      lampMat.emissiveIntensity = s.vizOn ? 1.8 : 0.0;
      lampMat.color.setHex(s.vizOn ? 0xff3b2b : 0x4a1111);
      pwrSw.rotation.x = s.vizOn ? Math.PI / 3 : (Math.PI * 2) / 3;
      modeSw.rotation.x = s.vizShowMa ? (Math.PI * 2) / 3 : Math.PI / 3;
      const maxV = s.vizMax ?? 24;
      vKnobGroup.rotation.z = (135 - (s.Vs / maxV) * 270) * Math.PI / 180;
      faceTex.redraw();
    }

    return { group: g, sync };
  }

  /* ---------- 4. DT9205A Digital Multimeter ---------- */
  function buildMultimeter(registry, stateRef, onUpdate) {
    const g = new THREE.Group();
    const tilt = new THREE.Group();
    tilt.rotation.x = -0.45;
    tilt.position.y = 1.45;
    g.add(tilt);

    const W = 1.9, H = 3.25, D = 0.42;
    const holster = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), makeMat(0xeab308, 0.45, 0.05));
    holster.castShadow = holster.receiveShadow = true;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(W - 0.18, H - 0.2, 0.05), makeMat(0x181b20, 0.5, 0.15));
    panel.position.z = D / 2 + 0.01;
    tilt.add(holster, panel);

    // Kickstand
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.6, 0.08), makeMat(0x181b20, 0.5, 0.1));
    stand.position.set(0, 0.72, -0.62);
    stand.rotation.x = 0.5;
    g.add(stand);

    const modes = [
      { n: 'OFF', k: 'off', u: '' },
      { n: 'DC V', k: 'dc', u: 'V' },
      { n: 'AC V', k: 'ac', u: 'V~' },
      { n: 'mA', k: 'ma', u: 'mA' },
      { n: 'Ω', k: 'ohm', u: 'Ω' }
    ];

    const lcdTex = makeCanvasTex(512, 640, (ctx, w, h) => {
      const s = stateRef();
      ctx.fillStyle = '#181a1f';
      ctx.fillRect(0, 0, w, h);

      // Brand
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 18px Arial';
      ctx.fillText('DT9205A · DIGITAL MULTIMETER', 45, 34);

      // LCD Frame
      ctx.fillStyle = '#090b0d';
      ctx.fillRect(90, 52, 370, 145);
      const active = s.dmmPower && s.dmmMode !== 'off';
      ctx.fillStyle = active ? '#b9c79a' : '#7b846b';
      ctx.fillRect(104, 66, 342, 117);

      if (active) {
        ctx.fillStyle = '#151c0d';
        ctx.font = 'bold 20px Arial';
        ctx.fillText(s.dmmMode.toUpperCase(), 118, 94);
        if (s.dmmHold) ctx.fillText('HOLD', 118, 168);
        ctx.font = 'bold 62px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(s.dmmDisplay || '0.00', 402, 144);
        ctx.font = 'bold 24px Arial';
        ctx.fillText(s.dmmUnit || 'V', 436, 168);
        ctx.textAlign = 'left';
      }

      // Dial Ring Labels
      const cx = 256, cy = 355, rr = 115;
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, cy, 92, 0, Math.PI * 2); ctx.stroke();

      modes.forEach((m, i) => {
        const ang = (-90 + i * 52) * Math.PI / 180;
        const tx = cx + Math.cos(ang) * rr;
        const ty = cy + Math.sin(ang) * rr;
        ctx.fillStyle = s.dmmMode === m.k ? '#fbbf24' : '#e2e8f0';
        ctx.font = 'bold 22px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(m.n, tx, ty + 7);
      });
      ctx.textAlign = 'left';

      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 16px Arial';
      ctx.fillText('POWER', 22, 108);
      ctx.fillText('HOLD', 26, 178);
      ctx.fillText('mA', 86, 595);
      ctx.fillText('COM', 235, 595);
      ctx.fillText('VΩ', 385, 595);
    });

    const facePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(W - 0.22, H - 0.24),
      makeMat(0xffffff, 0.35, 0.05, { map: lcdTex.tex })
    );
    facePlane.position.z = D / 2 + 0.038;
    tilt.add(facePlane);

    // Rotary Dial
    const dialGrp = new THREE.Group();
    dialGrp.position.set(0, -0.18, D / 2 + 0.08);
    const dialDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.1, 28), makeMat(0x262930, 0.4, 0.2));
    dialDisk.rotation.x = Math.PI / 2;
    const dialBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.64, 0.12), makeMat(0x111317, 0.35, 0.2));
    dialBar.position.z = 0.05;
    const dialTip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.03), makeMat(0xfbbf24, 0.3, 0));
    dialTip.position.set(0, 0.16, 0.12);
    dialGrp.add(dialDisk, dialBar, dialTip);
    tilt.add(dialGrp);

    registerInteractive(registry, dialDisk, {
      kind: 'dial',
      title: 'قرص اختيار القياس (Multimeter Dial)',
      subtitle: 'اضغط لتدوير القرص بين DC V / AC V / mA / Ω',
      onClick: () => {
        const s = stateRef();
        const idx = modes.findIndex(m => m.k === s.dmmMode);
        const next = modes[(idx + 1) % modes.length];
        s.dmmMode = next.k;
        window.LabAudio.playKnob();
        onUpdate();
      }
    });

    // Power & Hold buttons
    const powBtn = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.08), makeMat(0x2563eb, 0.35, 0.1));
    powBtn.position.set(-0.62, 1.12, D / 2 + 0.06);
    tilt.add(powBtn);
    registerInteractive(registry, powBtn, {
      kind: 'button',
      title: 'تشغيل الملتيميتر (ON/OFF)',
      subtitle: 'اضغط لتشغيل/إيقاف الشاشة',
      onClick: () => {
        const s = stateRef();
        s.dmmPower = !s.dmmPower;
        window.LabAudio.playClick();
        onUpdate();
      }
    });

    const holdBtn = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.08), makeMat(0x2563eb, 0.35, 0.1));
    holdBtn.position.set(-0.62, 0.78, D / 2 + 0.06);
    tilt.add(holdBtn);
    registerInteractive(registry, holdBtn, {
      kind: 'button',
      title: 'تثبيت القراءة (HOLD)',
      subtitle: 'اضغط لتجميد القراءة الحالية',
      onClick: () => {
        const s = stateRef();
        s.dmmHold = !s.dmmHold;
        window.LabAudio.playClick();
        onUpdate();
      }
    });

    // Jacks
    createBananaJack(registry, tilt, 'dmm_ma', 'منفذ التيار (mA) بالملتيميتر', 0xdc2626, -0.52, -1.12, D / 2 + 0.02, 'z');
    createBananaJack(registry, tilt, 'dmm_com', 'الطرف المشترك (COM) بالملتيميتر', 0x111827, 0.0, -1.12, D / 2 + 0.02, 'z');
    createBananaJack(registry, tilt, 'dmm_v', 'منفذ الجهد/المقاومة (VΩ) بالملتيميتر', 0xdc2626, 0.52, -1.12, D / 2 + 0.02, 'z');

    function sync() {
      const s = stateRef();
      const idx = Math.max(0, modes.findIndex(m => m.k === s.dmmMode));
      dialGrp.rotation.z = -(idx * 52) * Math.PI / 180;
      lcdTex.redraw();
    }

    return { group: g, sync };
  }

  /* ---------- 5. Dual-Trace Oscilloscope ---------- */
  function buildOscilloscope(registry, stateRef) {
    const g = new THREE.Group();
    const W = 4.6, H = 2.4, D = 2.6;

    const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), makeMat(0xd6d9df, 0.45, 0.15));
    body.position.y = H / 2;
    body.castShadow = body.receiveShadow = true;
    g.add(body);

    // Bezel frame
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(W - 0.18, H - 0.18, 0.08), makeMat(0x222831, 0.5, 0.2));
    bezel.position.set(0, H / 2, D / 2 + 0.02);
    g.add(bezel);

    // CRT Live Canvas Texture
    const crtTex = makeCanvasTex(640, 440, (ctx, w, h) => {
      const s = stateRef();
      ctx.fillStyle = '#03150e';
      ctx.fillRect(0, 0, w, h);

      // Grid
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.16)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 10; i++) {
        ctx.beginPath(); ctx.moveTo((i / 10) * w, 0); ctx.lineTo((i / 10) * w, h); ctx.stroke();
      }
      for (let i = 0; i <= 8; i++) {
        ctx.beginPath(); ctx.moveTo(0, (i / 8) * h); ctx.lineTo(w, (i / 8) * h); ctx.stroke();
      }

      const traces = s._scopeTraces || [];
      if (traces.length) {
        if (s.scopeXY && traces.length >= 2) {
          const tx = traces[0].data, ty = traces[1].data;
          const sc = Math.max(...tx.map(Math.abs), ...ty.map(Math.abs), 0.2) * 1.25;
          ctx.strokeStyle = '#2dd4bf';
          ctx.lineWidth = 3;
          ctx.beginPath();
          const n = Math.min(tx.length, ty.length);
          for (let i = 0; i < n; i++) {
            const px = w / 2 + (tx[i] / sc) * (w * 0.4);
            const py = h / 2 - (ty[i] / sc) * (h * 0.4);
            i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
          }
          ctx.stroke();
        } else {
          const all = traces.flatMap(t => t.data);
          let ymin = Math.min(...all, -0.5), ymax = Math.max(...all, 0.5);
          if (ymin === ymax) { ymin -= 1; ymax += 1; }
          const pad = (ymax - ymin) * 0.16;
          ymin -= pad; ymax += pad;
          traces.forEach(tr => {
            ctx.strokeStyle = tr.color;
            ctx.lineWidth = 3;
            ctx.beginPath();
            tr.data.forEach((v, i) => {
              const px = (i / Math.max(tr.data.length - 1, 1)) * w;
              const py = h - ((v - ymin) / (ymax - ymin)) * h;
              i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
            });
            ctx.stroke();
          });
        }
      } else {
        ctx.fillStyle = '#475569';
        ctx.font = 'bold 22px monospace';
        ctx.fillText('NO SIGNAL (CONNECT CH1 / CH2)', 110, h / 2);
      }

      ctx.fillStyle = '#94f5d2';
      ctx.font = 'bold 16px monospace';
      ctx.fillText('CH1: Vin   CH2: Vout', 16, 26);
    });

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(2.55, 1.75),
      new THREE.MeshBasicMaterial({ map: crtTex.tex })
    );
    screen.position.set(-0.78, H / 2 + 0.05, D / 2 + 0.068);
    g.add(screen);

    // Decorative Scope Knobs on right side
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        const k = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.16, 20), makeMat(0x94a3b8, 0.3, 0.5));
        k.rotation.x = Math.PI / 2;
        k.position.set(1.0 + c * 0.65, 1.65 - r * 0.58, D / 2 + 0.1);
        g.add(k);
      }
    }

    // BNC Jacks
    createBananaJack(registry, g, 'scope_ch1', 'قناة راسم الإشارة CH1 (Vin)', 0xf472b6, 0.95, 0.45, D / 2 + 0.04, 'z');
    createBananaJack(registry, g, 'scope_ch2', 'قناة راسم الإشارة CH2 (Vout)', 0x2dd4bf, 1.5, 0.45, D / 2 + 0.04, 'z');
    createBananaJack(registry, g, 'scope_gnd', 'أرضي راسم الإشارة (GND)', 0x111827, 2.0, 0.45, D / 2 + 0.04, 'z');

    return {
      group: g,
      sync: () => crtTex.redraw()
    };
  }

  /* ---------- 6. Photon Resistance Box (1Ω–10KΩ) ---------- */
  function buildResistanceBox(registry, stateRef, onUpdate) {
    const g = new THREE.Group();
    const W = 4.4, H = 0.42, D = 1.95;

    const base = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), makeMat(0xd5d0c0, 0.5, 0.08));
    base.position.y = H / 2;
    base.castShadow = base.receiveShadow = true;
    g.add(base);

    const topTex = makeCanvasTex(1024, 460, (ctx, w, h) => {
      const s = stateRef();
      const gr = ctx.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, '#f2f1eb');
      gr.addColorStop(1, '#dedcd2');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#c8222c';
      ctx.font = 'bold 38px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('PHOTON RESISTANCE BOX', w / 2, 50);
      ctx.font = 'bold 19px Arial';
      ctx.fillText(`1Ω–10KΩ ±1%   ·   R = ${s.Rbox ?? 1000} Ω`, w / 2, 82);

      const xs = [160, 370, 590, 810], cy = 235;
      const labels = [['×1000', 'MAX 20mA'], ['×100', 'MAX 70mA'], ['×10', 'MAX 200mA'], ['×1', 'MAX 500mA']];
      const digits = s.rDigits || [1, 0, 0, 0];

      xs.forEach((cx, i) => {
        for (let n = 0; n <= 10; n++) {
          const ang = (-135 + n * 27) * Math.PI / 180;
          const x1 = cx + Math.sin(ang) * 62, y1 = cy - Math.cos(ang) * 62;
          const x2 = cx + Math.sin(ang) * 72, y2 = cy - Math.cos(ang) * 72;
          ctx.strokeStyle = '#222';
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();

          const tx = cx + Math.sin(ang) * 88, ty = cy - Math.cos(ang) * 88;
          ctx.fillStyle = n === digits[i] ? '#c8222c' : '#1e293b';
          ctx.font = n === digits[i] ? 'bold 22px Arial' : 'bold 17px Arial';
          ctx.fillText(String(n), tx, ty + 6);
        }
        ctx.fillStyle = '#111';
        ctx.font = 'bold 20px Arial';
        ctx.fillText(labels[i][0], cx, 385);
        ctx.font = '14px Arial';
        ctx.fillText(labels[i][1], cx, 410);
      });
    });

    const topPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(W - 0.08, D - 0.08),
      makeMat(0xffffff, 0.4, 0.05, { map: topTex.tex })
    );
    topPlane.rotation.x = -Math.PI / 2;
    topPlane.position.y = H + 0.005;
    g.add(topPlane);

    const mults = [1000, 100, 10, 1];
    const dialXs = [-1.52, -0.62, 0.32, 1.26];
    const knobs = dialXs.map((kx, i) => {
      const kg = new THREE.Group();
      kg.position.set(kx, H, 0.02);
      const baseCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.14, 24), makeMat(0x25282e, 0.45, 0.15));
      baseCyl.position.y = 0.07;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.46), makeMat(0x16181c, 0.4, 0.1));
      bar.position.set(0, 0.2, -0.06);
      const redTip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.2), makeMat(0xc8222c, 0.3, 0));
      redTip.position.set(0, 0.29, -0.16);
      kg.add(baseCyl, bar, redTip);
      g.add(kg);

      registerInteractive(registry, baseCyl, {
        kind: 'dial',
        title: `قرص صندوق المقاومات (×${mults[i]} Ω)`,
        subtitle: 'اضغط لزيادة القيمة (+1) أو اسحب للتغيير',
        onClick: () => {
          const s = stateRef();
          if (!s.rDigits) s.rDigits = [1, 0, 0, 0];
          s.rDigits[i] = (s.rDigits[i] + 1) % 11;
          s.Rbox = Math.max(1, s.rDigits[0] * 1000 + s.rDigits[1] * 100 + s.rDigits[2] * 10 + s.rDigits[3]);
          window.LabAudio.playKnob();
          onUpdate();
        }
      });
      return kg;
    });

    createBananaJack(registry, g, 'rbox_a', 'طرف صندوق المقاومات A', 0xdc2626, 1.92, H, -0.45, 'y');
    createBananaJack(registry, g, 'rbox_b', 'طرف صندوق المقاومات B', 0x111827, 1.92, H, 0.45, 'y');

    function sync() {
      const s = stateRef();
      const digits = s.rDigits || [1, 0, 0, 0];
      knobs.forEach((kg, i) => {
        const ang = (-135 + digits[i] * 27) * Math.PI / 180;
        kg.rotation.y = -ang;
      });
      topTex.redraw();
    }

    return { group: g, sync };
  }

  /* ---------- 7. Photon Plug-In System Board + Dynamic Plug-in Modules ---------- */
  function buildPhotonBoard(registry, stateRef) {
    const g = new THREE.Group();
    const W = 6.2, H = 0.26, D = 4.1;

    // Wooden outer frame
    const frame = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), makeMat(0x6b3e22, 0.6, 0.05));
    frame.position.y = H / 2;
    frame.castShadow = frame.receiveShadow = true;
    g.add(frame);

    const boardTex = makeCanvasTex(1200, 800, (ctx, w, h) => {
      const s = stateRef();
      ctx.fillStyle = '#f6f4ee';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#d1ccc0';
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, w - 20, h - 20);

      // Photon header
      ctx.fillStyle = '#d41640';
      ctx.font = 'bold 46px Arial';
      ctx.fillText('Photon', 64, 72);
      ctx.font = 'bold 22px Arial';
      ctx.fillText('Plug-In System Board', 238, 72);
      ctx.font = 'bold 18px Arial';
      ctx.fillText(s._boardLabel || 'CIRCUIT LAB', 820, 72);

      ctx.fillStyle = '#222';
      ctx.fillRect(60, 94, w - 120, 3);
      ctx.fillRect(60, h - 70, w - 120, 3);

      // Top Rail
      ctx.fillRect(140, 138, w - 280, 5);
      ctx.font = 'bold 30px Arial';
      ctx.fillText('+', 90, 148);
      ctx.fillText('−', w - 115, 148);

      // 18 numbered squares (6x3)
      const cols = [165, 340, 515, 690, 865, 1035];
      const rows = [265, 440, 615];
      let num = 1;
      rows.forEach(y => cols.forEach(x => {
        ctx.strokeStyle = '#222';
        ctx.lineWidth = 4;
        ctx.strokeRect(x - 42, y - 40, 84, 80);
        ctx.fillStyle = '#1e293b';
        ctx.font = 'bold 30px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(String(num++), x, y + 10);
        ctx.textAlign = 'left';
      }));
    });

    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(W - 0.18, D - 0.18),
      makeMat(0xffffff, 0.45, 0.05, { map: boardTex.tex })
    );
    panel.rotation.x = -Math.PI / 2;
    panel.position.y = H + 0.005;
    panel.receiveShadow = true;
    g.add(panel);

    // Top power rail jacks
    createBananaJack(registry, g, 'pb_vin', 'مدخل التغذية / الإشارة على بورد Photon (+)', 0xdc2626, -2.05, H, -1.35, 'y');
    createBananaJack(registry, g, 'pb_mid', 'نقطة الخرج الوسطى على بورد Photon (Vout)', 0x2563eb, 0.0, H, -0.35, 'y');
    createBananaJack(registry, g, 'pb_gnd', 'خط الأرضي / المرجع على بورد Photon (−)', 0x111827, 2.05, H, -1.35, 'y');

    // Dynamic Component Modules Container
    const modulesGrp = new THREE.Group();
    modulesGrp.position.y = H;
    g.add(modulesGrp);

    // Current glow indicator bulb / LED on board + real PointLight + 5-segment Power Bar
    const loadGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.0,
      transparent: true,
      opacity: 0.92
    });
    const loadBulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 16), loadGlowMat);
    loadBulb.position.set(1.7, 0.48, 0.55);
    loadBulb.visible = false;
    const loadLight = new THREE.PointLight(0xfbbf24, 0, 5);
    loadLight.position.set(1.7, 0.9, 0.55);
    modulesGrp.add(loadBulb, loadLight);

    // Capacitor Electric Field Halo & Inductor Magnetic Flux Toroids
    const capHaloMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0, side: THREE.DoubleSide });
    const capHalo = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.44, 28), capHaloMat);
    capHalo.rotation.x = -Math.PI / 2;
    capHalo.position.set(1.45, 0.85, -0.35);
    capHalo.visible = false;
    modulesGrp.add(capHalo);

    const fluxMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0 });
    const fluxRings = [-0.25, 0, 0.25].map(dx => {
      const tr = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 8, 24), fluxMat);
      tr.rotation.y = Math.PI / 2;
      tr.position.set(dx, 0.38, 0.65);
      tr.visible = false;
      modulesGrp.add(tr);
      return tr;
    });

    const resHaloMat = new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0, side: THREE.DoubleSide });
    const resHalo = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.05, 36), resHaloMat);
    resHalo.rotation.x = -Math.PI / 2;
    resHalo.position.set(0, 0.06, 0.15);
    resHalo.visible = false;
    modulesGrp.add(resHalo);

    const powerBars = [];
    for (let i = 0; i < 5; i++) {
      const bMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0x22c55e, emissiveIntensity: 0 });
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14 + i * 0.05, 0.18), bMat);
      b.position.set(-0.4 + i * 0.25, 0.1 + i * 0.025, 0.85);
      b.visible = false;
      modulesGrp.add(b);
      powerBars.push({ mesh: b, mat: bMat });
    }

    let curMode = 'rc';
    let plugResistor = null;

    function setModules(mode) {
      curMode = mode;
      plugResistor = null;
      const keep = new Set([loadBulb, loadLight, capHalo, resHalo, ...fluxRings, ...powerBars.map(p => p.mesh)]);
      for (let i = modulesGrp.children.length - 1; i >= 0; i--) {
        if (!keep.has(modulesGrp.children[i])) modulesGrp.remove(modulesGrp.children[i]);
      }
      loadBulb.visible = false;
      loadLight.intensity = 0;
      capHalo.visible = false;
      resHalo.visible = false;
      fluxRings.forEach(r => { r.visible = false; });
      powerBars.forEach(p => { p.mesh.visible = false; });

      const blockMat = makeMat(0x3a1f19, 0.45, 0.1);
      const brassMat = makeMat(0xd4a359, 0.3, 0.7);
      const copperMat = makeMat(0xb87333, 0.3, 0.8);

      function addPlugModule(x, z, w, d, labelColor, drawCompFn) {
        const mg = new THREE.Group();
        mg.position.set(x, 0, z);
        const carrier = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, d), blockMat);
        carrier.position.y = 0.12;
        carrier.castShadow = true;
        mg.add(carrier);
        // Brass plug pins
        [-w * 0.4, w * 0.4].forEach(px => {
          const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.18, 12), brassMat);
          pin.position.set(px, 0.12, 0);
          mg.add(pin);
        });
        drawCompFn(mg);
        modulesGrp.add(mg);
        return mg;
      }

      if (mode === 'rc' || mode === 'rl' || mode === 'rlc-series' || mode === 'rlc-parallel') {
        // Color-Coded 4-Band Resistor Block
        addPlugModule(-1.45, -0.35, 1.35, 0.65, 0x3b82f6, mg => {
          const s = stateRef();
          plugResistor = createAxialResistorGroup(s.Rbox || s.R || 1000, 1.02, 1.15);
          plugResistor.group.position.y = 0.36;
          mg.add(plugResistor.group);
        });
      }

      if (mode === 'rc' || mode === 'rlc-series' || mode === 'rlc-parallel') {
        // Capacitor Block
        addPlugModule(1.45, -0.35, 1.2, 0.7, 0x2563eb, mg => {
          const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.56, 22), makeMat(0x1d4ed8, 0.35, 0.3));
          cap.position.y = 0.52;
          const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.03, 22), makeMat(0xe2e8f0, 0.2, 0.8));
          capTop.position.y = 0.8;
          mg.add(cap, capTop);
        });
        capHalo.visible = true;
      }

      if (mode === 'rl' || mode === 'rlc-series' || mode === 'rlc-parallel') {
        // Copper Inductor Coil Block
        const cx = mode === 'rl' ? 1.45 : 0.0;
        const cz = mode === 'rl' ? -0.35 : 0.65;
        addPlugModule(cx, cz, 1.35, 0.72, 0xb87333, mg => {
          const core = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.72, 16), makeMat(0x1e293b, 0.6, 0.2));
          core.rotation.z = Math.PI / 2;
          core.position.y = 0.38;
          mg.add(core);
          for (let k = -3; k <= 3; k++) {
            const turn = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.035, 10, 20), copperMat);
            turn.rotation.y = Math.PI / 2;
            turn.position.set(k * 0.085, 0.38, 0);
            mg.add(turn);
          }
        });
        fluxRings.forEach((r, idx) => {
          r.visible = true;
          r.position.set(cx + (idx - 1) * 0.22, 0.38, cz);
        });
        if (mode !== 'rl') resHalo.visible = true;
      }

      if (mode === 'max-power') {
        // Source Resistor Rs Block + Load Power Indicator Lamp
        addPlugModule(-1.45, -0.35, 1.35, 0.65, 0xef4444, mg => {
          const s = stateRef();
          plugResistor = createAxialResistorGroup(s.Rs || 100, 1.02, 1.15);
          plugResistor.group.position.y = 0.36;
          mg.add(plugResistor.group);
        });
        addPlugModule(1.7, 0.55, 1.0, 0.8, 0xf59e0b, mg => {
          const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.18, 20), brassMat);
          sock.position.y = 0.28;
          mg.add(sock);
        });
        loadBulb.visible = true;
        loadBulb.position.set(1.7, 0.48, 0.55);
        powerBars.forEach(p => { p.mesh.visible = true; });
      }

      if (mode === 'ic') {
        // DIP-8 IC Carrier Module + Output LED
        addPlugModule(0.0, 0.0, 1.3, 0.9, 0x111827, mg => {
          const chip = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.18, 0.48), makeMat(0x111317, 0.4, 0.1));
          chip.position.y = 0.33;
          mg.add(chip);
          for (let p = 0; p < 4; p++) {
            const px = -0.26 + p * 0.17;
            [-0.28, 0.28].forEach(pz => {
              const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.06), brassMat);
              leg.position.set(px, 0.26, pz);
              mg.add(leg);
            });
          }
        });
        loadBulb.visible = true;
        loadBulb.position.set(1.7, 0.42, 0.0);
        loadLight.position.set(1.7, 0.8, 0.0);
      }

      boardTex.redraw();
    }

    function sync(powerGlow = 0) {
      const s = stateRef();
      if (plugResistor) {
        const val = curMode === 'max-power' ? (s.Rs || 100) : (s.Rbox ?? s.R ?? 1000);
        plugResistor.updateBands(val);
      }
      loadGlowMat.emissiveIntensity = powerGlow;
      loadLight.intensity = powerGlow > 0.15 ? powerGlow * 0.85 : 0;
      boardTex.redraw();
    }

    function animate(t, s, sim, wired) {
      const active = wired && (s.fgPower !== false) && (s.vizOn !== false);
      if (capHalo.visible) {
        const amp = active ? (0.4 + 0.6 * Math.abs(Math.sin(t * 4.5))) : 0;
        const sc = 0.9 + 0.25 * Math.sin(t * 4.5);
        capHalo.scale.set(sc, sc, 1);
        capHaloMat.opacity = active ? 0.25 + amp * 0.45 : 0;
      }
      if (fluxRings[0].visible) {
        const pulse = active ? 0.5 + 0.5 * Math.sin(t * 5.2) : 0;
        fluxMat.opacity = active ? 0.2 + pulse * 0.55 : 0;
        fluxRings.forEach((r, idx) => {
          const sRing = 0.85 + 0.28 * Math.sin(t * 5.2 + idx * 0.7);
          r.scale.set(sRing, sRing, sRing);
        });
      }
      if (resHalo.visible && sim && sim.f0) {
        const near = active && Math.abs(s.f - sim.f0) / sim.f0 < 0.15;
        resHaloMat.opacity = near ? (0.35 + 0.4 * Math.sin(t * 7)) : 0.06;
        resHaloMat.color.setHex(near ? 0xfbbf24 : 0x2dd4bf);
      }
      if (curMode === 'max-power' && sim && sim.PmaxTheo) {
        const frac = active ? Math.min(1, sim.PL / sim.PmaxTheo) : 0;
        const litCount = Math.round(frac * 5);
        powerBars.forEach((p, i) => {
          const on = i < litCount;
          p.mat.emissiveIntensity = on ? 1.8 : 0.05;
          p.mat.color.setHex(on ? (i === 4 ? 0xfbbf24 : 0x22c55e) : 0x1e293b);
        });
      }
    }

    return { group: g, setModules, sync, animate };
  }

  /* ---------- 8. Logic Gates 3D Board (from بورد بوابات المنطق 3D) ---------- */
  function buildLogicBoard(registry, stateRef, onUpdate) {
    const g = new THREE.Group();
    const W = 6.2, H = 0.26, D = 4.3;

    const board = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), makeMat(0xd9d2bd, 0.55, 0.05));
    board.position.y = H / 2;
    board.castShadow = board.receiveShadow = true;
    g.add(board);

    const texObj = makeCanvasTex(1200, 840, (ctx, w, h) => {
      const s = stateRef();
      ctx.fillStyle = '#ece5d0';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#2f7d5b';
      ctx.lineWidth = 5;
      ctx.strokeRect(36, 36, w - 72, h - 72);

      // Traces
      const ln = (...pts) => {
        ctx.beginPath();
        ctx.moveTo(pts[0], pts[1]);
        for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
        ctx.stroke();
      };
      ln(180, 260, 440, 260, 440, 380);
      ln(180, 560, 440, 560, 440, 440);
      ln(680, 410, 960, 410);
      ln(960, 410, 960, 260);

      // Gate Title Box
      ctx.fillStyle = '#111827';
      ctx.fillRect(435, 310, 250, 200);
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 4;
      ctx.strokeRect(435, 310, 250, 200);
      ctx.fillStyle = '#2dd4bf';
      ctx.font = 'bold 42px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(s.logicGate || 'AND', 560, 405);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 20px monospace';
      const gMeta = window.Physics.LOGIC_GATES[s.logicGate || 'AND'];
      ctx.fillText(gMeta ? gMeta.ic : '74LS08', 560, 452);

      // Input & Output Labels
      ctx.fillStyle = '#1f2937';
      ctx.font = 'bold 34px Arial';
      ctx.fillText(`INPUT A = ${s.logicA ? 1 : 0}`, 195, 225);
      ctx.fillText(`INPUT B = ${s.logicB ? 1 : 0}`, 195, 625);
      ctx.fillText(`OUTPUT Y = ${s._logicOut ?? 0}`, 950, 210);

      ctx.fillStyle = '#111';
      ctx.fillRect(430, 740, 340, 44);
      ctx.fillStyle = '#e5e7eb';
      ctx.font = 'bold 22px Arial';
      ctx.fillText('LOGIC GATES TRAINER', 600, 770);
      ctx.textAlign = 'left';
    });

    const top = new THREE.Mesh(
      new THREE.PlaneGeometry(W - 0.14, D - 0.14),
      makeMat(0xffffff, 0.42, 0.05, { map: texObj.tex })
    );
    top.rotation.x = -Math.PI / 2;
    top.position.y = H + 0.005;
    g.add(top);

    // Glass Diode Cases (ornamental authentic detail)
    [-0.75, 0.75].forEach(pz => {
      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.25, 0.34),
        makeMat(0xcfe6ea, 0.1, 0.2, { transparent: true, opacity: 0.42 })
      );
      glass.position.set(-0.95, H + 0.13, pz);
      const diode = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.55, 16), makeMat(0x111111, 0.7, 0));
      diode.rotation.z = Math.PI / 2;
      diode.position.set(-0.95, H + 0.12, pz);
      g.add(glass, diode);
    });

    // Interactive 3D Toggle Switches A and B
    function makeSwitch(x, z, key, label) {
      const sg = new THREE.Group();
      sg.position.set(x, H, z);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.42), makeMat(0x334155, 0.4, 0.4));
      base.position.y = 0.07;
      const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.42, 16), makeMat(0xe2e8f0, 0.2, 0.8));
      lever.position.y = 0.25;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 16), makeMat(0xef4444, 0.3, 0.1));
      cap.position.y = 0.46;
      const pivot = new THREE.Group();
      pivot.position.y = 0.12;
      lever.position.y = 0.18;
      cap.position.y = 0.38;
      pivot.add(lever, cap);
      sg.add(base, pivot);
      g.add(sg);

      registerInteractive(registry, base, {
        kind: 'switch',
        title: `مفتاح الدخل ${label}`,
        subtitle: 'اضغط لتبديل الحالة بين 0 (LOW) و 1 (HIGH)',
        onClick: () => {
          const s = stateRef();
          s[key] = s[key] ? 0 : 1;
          window.LabAudio.playClick();
          onUpdate();
        }
      });
      return pivot;
    }

    const swA = makeSwitch(-2.05, -0.78, 'logicA', 'A');
    const swB = makeSwitch(-2.05, 0.78, 'logicB', 'B');

    // Output 3D LED
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xff2222,
      emissive: 0xff1111,
      emissiveIntensity: 0.1,
      roughness: 0.2
    });
    const ledBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.12, 20), makeMat(0x64748b, 0.3, 0.7));
    ledBase.position.set(1.88, H + 0.06, -0.35);
    const ledDome = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 16), ledMat);
    ledDome.position.set(1.88, H + 0.2, -0.35);
    const ledLight = new THREE.PointLight(0x22c55e, 0, 4.5);
    ledLight.position.set(1.88, H + 0.65, -0.35);
    g.add(ledBase, ledDome, ledLight);

    // 3D Glowing Trace Bars for Logic Signal Flow
    const trAMat = new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0x22c55e, emissiveIntensity: 0 });
    const trBMat = new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0x22c55e, emissiveIntensity: 0 });
    const trYMat = new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0x22c55e, emissiveIntensity: 0 });
    const trA = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.03, 0.08), trAMat); trA.position.set(-1.15, H + 0.02, -0.78);
    const trB = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.03, 0.08), trBMat); trB.position.set(-1.15, H + 0.02, 0.78);
    const trY = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.03, 0.08), trYMat); trY.position.set(1.05, H + 0.02, -0.35);
    g.add(trA, trB, trY);

    // Secondary Carry LED for Half-Adder
    const carryMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 0 });
    const carryDome = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), carryMat);
    carryDome.position.set(1.88, H + 0.18, 0.65);
    g.add(carryDome);

    createBananaJack(registry, g, 'logic_vcc', 'تغذية اللوحة (+5V VCC)', 0xdc2626, 2.25, H, -1.65, 'y');
    createBananaJack(registry, g, 'logic_gnd', 'أرضي اللوحة (GND)', 0x111827, 2.25, H, 1.65, 'y');

    function sync() {
      const s = stateRef();
      swA.rotation.z = s.logicA ? -0.45 : 0.45;
      swB.rotation.z = s.logicB ? -0.45 : 0.45;
      const gMeta = window.Physics.LOGIC_GATES[s.logicGate || 'AND'];
      swB.parent.visible = !gMeta || gMeta.inputs !== 1;
      trB.visible = swB.parent.visible;

      const wired = !!s._wiredOk;
      const outOn = wired && !!s._logicOut;
      ledMat.emissiveIntensity = outOn ? 2.6 : 0.05;
      ledMat.color.setHex(outOn ? 0x22c55e : 0x451a1a);
      ledLight.intensity = outOn ? 1.8 : 0;

      trAMat.emissiveIntensity = (wired && s.logicA) ? 1.5 : 0;
      trBMat.emissiveIntensity = (wired && s.logicB) ? 1.5 : 0;
      trYMat.emissiveIntensity = outOn ? 1.8 : 0;

      carryDome.visible = s.logicGate === 'HALF_ADDER';
      carryMat.emissiveIntensity = (wired && s._logicCarry) ? 2.2 : 0.05;
      texObj.redraw();
    }

    return { group: g, sync };
  }

  /* ---------- 9. NPN Common-Base Transistor Board (from لوحة ترانزستور NPN) ---------- */
  function buildTransistorBoard(registry, stateRef, onUpdate) {
    const g = new THREE.Group();
    const W = 5.6, H = 0.26, D = 5.2;

    const board = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), makeMat(0xe8e6de, 0.5, 0.05));
    board.position.y = H / 2;
    board.castShadow = board.receiveShadow = true;
    g.add(board);

    const texObj = makeCanvasTex(1024, 1024, (ctx, w, h) => {
      const s = stateRef();
      ctx.fillStyle = '#f6f6f0';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const ln = pts => {
        ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();
      };
      // Left collector loop & Right emitter loop
      ln([[140, 150], [140, 860], [880, 860], [880, 150]]);
      ln([[140, 150], [390, 150]]);
      ln([[630, 150], [880, 150]]);
      // Collector, Emitter, Base leads to center
      ln([[390, 150], [430, 520]]);
      ln([[630, 150], [590, 520]]);
      ln([[512, 580], [512, 860]]);

      // Labels
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 42px Arial';
      ctx.fillText('Rc', 240, 118);
      ctx.fillText('Re', 735, 118);
      ctx.font = 'bold 38px Arial';
      ctx.fillText('Collector', 210, 560);
      ctx.fillText('Emitter', 645, 560);
      ctx.fillText('Base (Common)', 385, 650);
      ctx.fillStyle = '#b91c1c';
      ctx.font = 'bold 34px Arial';
      ctx.fillText('reverse bias (VCB)', 165, 430);
      ctx.fillStyle = '#15803d';
      ctx.fillText('forward bias (VEB)', 600, 430);

      // Live meter readout box on board
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(260, 700, 504, 120);
      ctx.fillStyle = '#2dd4bf';
      ctx.font = 'bold 30px monospace';
      const sim = s._cbSim || { IE_mA: 0, IC_mA: 0, region: '—' };
      ctx.fillText(`IE = ${fmt(sim.IE_mA, 2)} mA   IC = ${fmt(sim.IC_mA, 2)} mA`, 284, 748);
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(`VCB = ${fmt(s.Vcb, 1)}V · ${sim.region}`, 284, 796);
    });

    const top = new THREE.Mesh(
      new THREE.PlaneGeometry(W - 0.1, D - 0.1),
      makeMat(0xffffff, 0.45, 0.05, { map: texObj.tex })
    );
    top.rotation.x = -Math.PI / 2;
    top.position.y = H + 0.005;
    g.add(top);

    // 3D NPN Transistor TO-92 Package in center
    const trGrp = new THREE.Group();
    trGrp.position.set(0, H, 0.05);
    const trBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.46, 20, 1, false, 0, Math.PI * 1.4), makeMat(0x18181b, 0.4, 0.2));
    trBody.position.y = 0.46;
    const metCap = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.04, 20), makeMat(0x94a3b8, 0.3, 0.8));
    metCap.position.y = 0.23;
    trGrp.add(trBody, metCap);
    [-0.14, 0, 0.14].forEach(lx => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 8), makeMat(0xd4d8de, 0.2, 0.85));
      leg.position.set(lx, 0.13, 0);
      trGrp.add(leg);
    });
    g.add(trGrp);

    // Interactive Emitter Current Knob on Board
    const ieKnob = new THREE.Group();
    ieKnob.position.set(1.65, H, -1.75);
    const kCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.18, 22), makeMat(0x1e293b, 0.4, 0.2));
    kCyl.position.y = 0.09;
    const kPtr = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.24), makeMat(0xfbbf24, 0.3, 0));
    kPtr.position.set(0, 0.19, -0.06);
    ieKnob.add(kCyl, kPtr);
    g.add(ieKnob);

    registerInteractive(registry, kCyl, {
      kind: 'knob',
      title: 'ضبط جهد الباعث VEE (للتحكم في تيار الباعث IE)',
      subtitle: 'اسحب لرفع أو خفض الانحياز الأمامي للباعث',
      onDrag: (dx, dy) => {
        const s = stateRef();
        s.Vee = Math.max(0, Math.min(2.5, s.Vee + (dx - dy) * 0.01));
        onUpdate();
      }
    });

    createBananaJack(registry, g, 'cb_vcb', 'مدخل جهد المجمع VCB (Reverse Bias)', 0xdc2626, -1.95, H, -1.75, 'y');
    createBananaJack(registry, g, 'cb_vee', 'مدخل جهد الباعث VEE (Forward Bias)', 0x16a34a, 2.05, H, -1.75, 'y');
    createBananaJack(registry, g, 'cb_gnd', 'القاعدة المشتركة (Common Base GND)', 0x111827, 0.0, H, 1.95, 'y');

    // Animated Electron Carrier Stream (Emitter -> Base -> Collector)
    const carrierCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.8, H + 0.16, -1.5),
      new THREE.Vector3(0.7, H + 0.25, -0.5),
      new THREE.Vector3(0.0, H + 0.32, 0.05),
      new THREE.Vector3(-0.7, H + 0.25, -0.5),
      new THREE.Vector3(-1.8, H + 0.16, -1.5)
    ]);
    const cbCarriers = [];
    const cGeo = new THREE.SphereGeometry(0.06, 10, 10);
    const cMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    for (let i = 0; i < 12; i++) {
      const sp = new THREE.Mesh(cGeo, cMat);
      g.add(sp);
      cbCarriers.push({ mesh: sp, t: i / 12 });
    }

    function sync() {
      const s = stateRef();
      ieKnob.rotation.y = (135 - (s.Vee / 2.5) * 270) * Math.PI / 180;
      texObj.redraw();
    }

    function animate(t, s, sim, wired) {
      const active = wired && s.vizOn && sim && sim.IE_mA > 0.05;
      const speed = active ? Math.min(1.4, 0.15 + sim.IC_mA * 0.08) : 0;
      cbCarriers.forEach(c => {
        c.mesh.visible = active;
        if (!active) return;
        c.t = (c.t + 0.016 * speed) % 1;
        c.mesh.position.copy(carrierCurve.getPointAt(c.t));
      });
    }

    return { group: g, sync, animate };
  }

  /* ---------- 10. Energy Gap Thermal Furnace & Semiconductor Sample ---------- */
  function buildEnergyGapApparatus(registry, stateRef, onUpdate) {
    const g = new THREE.Group();

    // Heavy Ceramic / Metal Oven Base
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.45, 3.8), makeMat(0x334155, 0.5, 0.4));
    base.position.y = 0.225;
    base.castShadow = base.receiveShadow = true;
    g.add(base);

    // Heating Chamber Cylinder + Glowing Coil
    const chamber = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 1.3, 32, 1, true), makeMat(0x475569, 0.4, 0.5, { side: THREE.DoubleSide }));
    chamber.position.set(-0.5, 1.1, 0);
    g.add(chamber);

    const coilMat = new THREE.MeshStandardMaterial({ color: 0x6b211b, emissive: 0xff3b00, emissiveIntensity: 0.1 });
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.08, 12, 32), coilMat);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(-0.5, 0.72, 0);
    const heatLight = new THREE.PointLight(0xff5500, 0.4, 5);
    heatLight.position.set(-0.5, 1.15, 0);
    g.add(coil, heatLight);

    // Glass Bell Cover
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.05, 1.2, 28),
      makeMat(0xbae6fd, 0.08, 0.1, { transparent: true, opacity: 0.24 })
    );
    glass.position.set(-0.5, 1.25, 0);
    g.add(glass);

    // Semiconductor Crystal Specimen on Brass Pedestal
    const crystalMat = makeMat(0x64748b, 0.2, 0.85);
    const crystal = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.24, 0.45), crystalMat);
    crystal.position.set(-0.5, 0.95, 0);
    g.add(crystal);

    // Animated 3D Electron-Hole Pairs jumping across Energy Gap inside chamber
    const egParticles = [];
    const eGeo = new THREE.SphereGeometry(0.045, 10, 10);
    const eMat = new THREE.MeshBasicMaterial({ color: 0x2dd4bf });
    const hMat = new THREE.MeshBasicMaterial({ color: 0xf472b6 });
    for (let i = 0; i < 18; i++) {
      const sp = new THREE.Mesh(eGeo, i % 2 === 0 ? eMat : hMat);
      g.add(sp);
      egParticles.push({
        mesh: sp,
        angle: (i / 18) * Math.PI * 2,
        rad: 0.22 + (i % 3) * 0.18,
        phase: i * 0.7
      });
    }

    // Digital Temp Controller Front Panel
    const tempTex = makeCanvasTex(512, 320, (ctx, w, h) => {
      const s = stateRef();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 24px Arial';
      ctx.fillText('THERMAL CHAMBER · SAMPLE', 28, 48);
      ctx.fillStyle = '#fb923c';
      ctx.font = 'bold 72px monospace';
      ctx.fillText(`${Math.round(s.T || 300)} K`, 28, 145);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 30px monospace';
      ctx.fillText(`${Math.round((s.T || 300) - 273.15)} °C`, 290, 145);
      ctx.fillStyle = '#2dd4bf';
      ctx.font = 'bold 26px Arial';
      ctx.fillText(`Specimen: ${s.semiMat || 'Ge'}`, 28, 220);
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 24px monospace';
      ctx.fillText(`Heater: ${s.heaterOn ? 'ACTIVE 🔥' : 'STANDBY'}`, 28, 274);
    });

    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.15, 0.9), makeMat(0x1e293b, 0.5, 0.3));
    panel.position.set(1.3, 1.02, 0.2);
    const pFace = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 1.08), new THREE.MeshBasicMaterial({ map: tempTex.tex }));
    pFace.position.set(1.3, 1.02, 0.655);
    g.add(panel, pFace);

    // Interactive Heater Knob
    const heatKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.16, 20), makeMat(0xf97316, 0.35, 0.2));
    heatKnob.rotation.x = Math.PI / 2;
    heatKnob.position.set(1.3, 1.8, 0.3);
    g.add(heatKnob);
    registerInteractive(registry, heatKnob, {
      kind: 'knob',
      title: 'منظم حرارة الفرن (Temperature Dial)',
      subtitle: 'اسحب لرفع أو خفض درجة الحرارة (300K – 480K)',
      onDrag: (dx, dy) => {
        const s = stateRef();
        s.heaterOn = true;
        s.T = Math.max(295, Math.min(480, (s.T || 300) + (dx - dy) * 0.8));
        onUpdate();
      }
    });

    createBananaJack(registry, g, 'eg_pos', 'طرف قياس العينة الموجب (+)', 0xdc2626, 1.0, 0.45, 1.35, 'y');
    createBananaJack(registry, g, 'eg_neg', 'طرف قياس العينة السالب (−)', 0x111827, 1.65, 0.45, 1.35, 'y');

    function sync() {
      const s = stateRef();
      const heatRatio = Math.max(0, ((s.T || 300) - 295) / 185);
      coilMat.emissiveIntensity = 0.2 + heatRatio * 3.2;
      heatLight.intensity = 0.35 + heatRatio * 2.2;
      const matCols = { Ge: 0x64748b, Si: 0x3b82f6, GaAs: 0x7c3aed, InSb: 0x94a3b8 };
      crystalMat.color.setHex(matCols[s.semiMat || 'Ge'] || 0x64748b);
      tempTex.redraw();
    }

    function animate(t, s) {
      const heatRatio = Math.max(0.05, ((s.T || 300) - 290) / 190);
      const speed = 1.2 + heatRatio * 5.0;
      const activeCount = Math.max(4, Math.round(4 + heatRatio * 14));
      egParticles.forEach((p, idx) => {
        p.mesh.visible = idx < activeCount;
        if (!p.mesh.visible) return;
        const a = p.angle + t * speed * 0.45;
        const jump = Math.abs(Math.sin(t * speed + p.phase)) * (0.25 + heatRatio * 0.65);
        p.mesh.position.set(
          -0.5 + Math.cos(a) * p.rad,
          0.95 + jump,
          Math.sin(a) * p.rad * 0.7
        );
      });
    }

    return { group: g, sync, animate };
  }

  /* ---------- 11. IC Exploded Silicon Die & Package Station ---------- */
  function buildICStation(registry, stateRef, onUpdate) {
    const g = new THREE.Group();

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.3, 3.2), makeMat(0x1e293b, 0.45, 0.3));
    plinth.position.y = 0.15;
    plinth.castShadow = plinth.receiveShadow = true;
    g.add(plinth);

    const layersGrp = new THREE.Group();
    layersGrp.position.y = 0.32;
    g.add(layersGrp);

    // Multi-layered Silicon Die + Package Cap (Explodable!)
    const lSub = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 1.8), makeMat(0x3a4a6b, 0.5, 0.2));
    const lWell = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 1.3), makeMat(0x2b6cb0, 0.4, 0.3));
    const lOxide = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.07, 1.25), makeMat(0x94a3b8, 0.2, 0.1, { transparent: true, opacity: 0.72 }));
    const lPoly = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.9), makeMat(0xeab308, 0.3, 0.5));
    const lMetal = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.07, 1.0), makeMat(0xf59e0b, 0.2, 0.85));
    const lCap = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.36, 2.0), makeMat(0x111317, 0.45, 0.1));

    // Gold Bond Wires
    const wires = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const wz = -0.6 + i * 0.4;
      [-1, 1].forEach(side => {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.55, 8), makeMat(0xfbbf24, 0.2, 0.9));
        w.rotation.z = side * 0.9;
        w.position.set(side * 0.95, 0.24, wz);
        wires.add(w);
      });
    }

    // DIP Pins
    for (let i = 0; i < 4; i++) {
      const pz = -0.65 + i * 0.43;
      [-1.3, 1.3].forEach(px => {
        const pin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.1), makeMat(0xd4d8de, 0.2, 0.85));
        pin.position.set(px, 0.2, pz);
        layersGrp.add(pin);
      });
    }

    layersGrp.add(lSub, lWell, lOxide, lPoly, lMetal, wires, lCap);

    // Animated UV Photolithography Laser Scanner
    const laserMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75 });
    const laserBeam = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.3, 1.5), laserMat);
    laserBeam.position.set(0, 1.0, 0);
    layersGrp.add(laserBeam);

    registerInteractive(registry, lCap, {
      kind: 'button',
      title: 'تفكيك طبقات الشريحة المتكاملة (Explode IC Die)',
      subtitle: 'اضغط لفتح الغلاف ومشاهدة طبقات السيليكون والمعادن',
      onClick: () => {
        const s = stateRef();
        s.icExploded = !s.icExploded;
        window.LabAudio.playClick();
        onUpdate();
      }
    });

    function sync() {
      const s = stateRef();
      const ex = s.icExploded ? 1 : 0;
      lSub.position.y = 0.08;
      lWell.position.y = 0.22 + ex * 0.25;
      lOxide.position.y = 0.31 + ex * 0.52;
      lPoly.position.y = 0.39 + ex * 0.82;
      lMetal.position.y = 0.47 + ex * 1.12;
      wires.position.y = 0.32 + ex * 1.15;
      lCap.position.y = 0.52 + ex * 1.65;
      lCap.material.opacity = s.icExploded ? 0.55 : 1.0;
      lCap.material.transparent = !!s.icExploded;
      laserBeam.visible = !!s.icExploded;
    }

    function animate(t, s) {
      if (!s.icExploded) return;
      laserBeam.position.x = Math.sin(t * 2.4) * 0.75;
      laserMat.opacity = 0.45 + 0.35 * Math.sin(t * 8);
    }

    return { group: g, sync, animate };
  }

  /* ---------- 11B. Free Circuit Sandbox 3D Breadboard & Dynamic Component Matrix ---------- */
  function buildSandboxBoard(registry, stateRef, onAction) {
    const g = new THREE.Group();
    const W = 7.6, H = 0.28, D = 5.0;

    // Anodized dark-slate frame + wood trim
    const frame = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), makeMat(0x4a2c18, 0.58, 0.06));
    frame.position.y = H / 2;
    frame.castShadow = frame.receiveShadow = true;
    g.add(frame);

    const boardTex = makeCanvasTex(1536, 1024, (ctx, w, h) => {
      const s = stateRef();
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(1, '#111c33');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle PCB grid
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.08)';
      ctx.lineWidth = 2;
      for (let x = 40; x < w; x += 48) { ctx.beginPath(); ctx.moveTo(x, 20); ctx.lineTo(x, h - 20); ctx.stroke(); }
      for (let y = 20; y < h; y += 48) { ctx.beginPath(); ctx.moveTo(20, y); ctx.lineTo(w - 20, y); ctx.stroke(); }

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 5;
      ctx.strokeRect(18, 18, w - 36, h - 36);

      // Header
      ctx.fillStyle = '#2dd4bf';
      ctx.font = 'bold 34px Arial';
      ctx.fillText('PHYS201 · FREE CIRCUIT SANDBOX 3D', 54, 66);

      ctx.fillStyle = s.sbPowerOn ? '#4ade80' : '#f87171';
      ctx.font = 'bold 24px monospace';
      const srcLabel = !s.sbPowerOn ? 'POWER: OFF'
        : s.sbSourceMode === 'ac' ? `AC ~ ${fmt(s.sbAcV, 1)}V @ ${Math.round(s.sbAcFreq)}Hz`
        : `DC +${fmt(s.sbDcV, 1)}V`;
      ctx.textAlign = 'right';
      ctx.fillText(srcLabel, w - 54, 66);
      ctx.textAlign = 'left';

      // Top +V Rail Bar
      ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
      ctx.fillRect(230, 118, 960, 68);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 4;
      ctx.strokeRect(230, 118, 960, 68);
      ctx.fillStyle = '#fca5a5';
      ctx.font = 'bold 28px monospace';
      ctx.fillText('+V / AC~ BUS', 250, 162);

      // Bottom GND Rail Bar
      ctx.fillStyle = 'rgba(59, 130, 246, 0.14)';
      ctx.fillRect(230, h - 186, 960, 68);
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 4;
      ctx.strokeRect(230, h - 186, 960, 68);
      ctx.fillStyle = '#93c5fd';
      ctx.fillText('GND (0V) BUS', 250, h - 142);

      // 5x3 Matrix Node Labels (1..15)
      const colsX = [295, 535, 775, 1015, 1255];
      const rowsY = [342, 512, 682];
      // Slight shift to match 3D socket coords
      const mapX = x => ((x + W / 2) / W) * w;
      const mapY = z => ((z + D / 2) / D) * h;
      const sxArr = [-2.35, -1.18, 0.0, 1.18, 2.35];
      const szArr = [-0.82, 0.0, 0.82];
      let num = 1;
      szArr.forEach(sz => sxArr.forEach(sx => {
        const px = mapX(sx), py = mapY(sz);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(px, py, 36, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#cbd5e1';
        ctx.font = 'bold 22px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`N${num++}`, px, py - 44);
      }));

      // Probe Box on Right
      const prX = mapX(3.18);
      ctx.fillStyle = 'rgba(244, 114, 182, 0.12)';
      ctx.fillRect(prX - 68, mapY(-1.05), 136, 440);
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = 3;
      ctx.strokeRect(prX - 68, mapY(-1.05), 136, 440);
      ctx.fillStyle = '#f9a8d4';
      ctx.font = 'bold 20px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('DMM / SCOPE', prX, mapY(-0.92));
      ctx.fillText('PROBE +', prX, mapY(-0.26));
      ctx.fillStyle = '#5eead4';
      ctx.fillText('PROBE −', prX, mapY(0.92));

      // On-board Power & Mode section on Left
      const pwX = mapX(-3.15);
      ctx.fillStyle = 'rgba(30, 41, 59, 0.7)';
      ctx.fillRect(pwX - 66, mapY(-1.25), 132, 340);
      ctx.strokeStyle = '#475569';
      ctx.strokeRect(pwX - 66, mapY(-1.25), 132, 340);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 20px Arial';
      ctx.fillText('POWER', pwX, mapY(-1.08));
      ctx.fillText(s.sbPowerOn ? 'ON' : 'OFF', pwX, mapY(-0.38));
      ctx.fillStyle = '#38bdf8';
      ctx.fillText(s.sbSourceMode === 'ac' ? 'AC ~' : 'DC =', pwX, mapY(0.28));
      ctx.textAlign = 'left';
    });

    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(W - 0.16, D - 0.16),
      makeMat(0xffffff, 0.42, 0.08, { map: boardTex.tex })
    );
    panel.rotation.x = -Math.PI / 2;
    panel.position.y = H + 0.005;
    panel.receiveShadow = true;
    g.add(panel);

    // On-board Interactive Power Switch & AC/DC Toggle
    const pwrBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.46), makeMat(0x1e293b, 0.4, 0.3));
    pwrBase.position.set(-3.15, H + 0.06, -0.78);
    const pwrBtnMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.7 });
    const pwrBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.14, 18), pwrBtnMat);
    pwrBtn.position.set(-3.15, H + 0.16, -0.78);
    g.add(pwrBase, pwrBtn);
    registerInteractive(registry, pwrBtn, {
      kind: 'switch',
      title: 'مفتاح تشغيل تغذية اللوحة (Power)',
      subtitle: 'اضغط لتشغيل / فصل الجهد عن الدائرة (لقياس Ω بأمان)',
      onClick: () => {
        const s = stateRef();
        s.sbPowerOn = !s.sbPowerOn;
        window.LabAudio.playClick();
        onAction('refresh');
      }
    });

    const modeBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.36), makeMat(0x1e293b, 0.4, 0.3));
    modeBase.position.set(-3.15, H + 0.06, -0.08);
    const modeKnob = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.16), makeMat(0x38bdf8, 0.3, 0.4));
    modeKnob.position.set(-3.15, H + 0.16, -0.08);
    g.add(modeBase, modeKnob);
    registerInteractive(registry, modeKnob, {
      kind: 'switch',
      title: 'تبديل نوع المصدر (DC / AC)',
      subtitle: 'اضغط للتبديل بين تيار مستمر DC وتيار متردد AC',
      onClick: () => {
        const s = stateRef();
        s.sbSourceMode = s.sbSourceMode === 'dc' ? 'ac' : 'dc';
        window.LabAudio.playClick();
        onAction('refresh');
      }
    });

    // Socket Definitions & Voltage Heatmap Rings
    const socketPosMap = {};
    const voltageRings = {};

    function addSandboxSocket(id, label, colorHex, x, z) {
      const sg = new THREE.Group();
      sg.position.set(x, H, z);

      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.05, 20), makeMat(0xd4a359, 0.25, 0.8));
      rim.position.y = 0.025;
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.12, 20), makeMat(colorHex, 0.35, 0.15));
      collar.position.y = 0.095;
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 16), makeMat(0x05070b, 0.9, 0));
      hole.position.y = 0.1;

      // Live Voltage Heatmap Ring
      const vMat = new THREE.MeshBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.4, side: THREE.DoubleSide });
      const vRing = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.21, 24), vMat);
      vRing.rotation.x = -Math.PI / 2;
      vRing.position.y = 0.015;

      // Placement Selection Ring
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.28, 24), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.17;

      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.3, 12),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.y = 0.12;

      sg.add(rim, collar, hole, vRing, ring, hit);
      g.add(sg);

      socketPosMap[id] = new THREE.Vector3(x, H, z);
      voltageRings[id] = vMat;

      const jackInfo = { id, label, group: sg, tipAnchor: new THREE.Object3D(), ring, ringMat, color: colorHex };
      jackInfo.tipAnchor.position.set(0, 0.16, 0);
      sg.add(jackInfo.tipAnchor);
      registry.jacks[id] = jackInfo;

      registerInteractive(registry, hit, {
        kind: 'sb_jack',
        jackId: id,
        title: label,
        subtitle: 'اضغط لاختيار طرف التوصيل (أو كليك يمين لحذف المتصل)'
      });
    }

    // Top +V Bus Sockets
    [-2.2, 0.0, 2.2].forEach((x, idx) => addSandboxSocket(`sb_vp${idx + 1}`, `خط الجهد الموجب (+V${idx + 1})`, 0xef4444, x, -1.68));
    // Bottom GND Bus Sockets
    [-2.2, 0.0, 2.2].forEach((x, idx) => addSandboxSocket(`sb_vn${idx + 1}`, `خط الأرضي (GND${idx + 1})`, 0x2563eb, x, 1.68));

    // 15 Matrix Sockets (5x3)
    const sxArr = [-2.35, -1.18, 0.0, 1.18, 2.35];
    const szArr = [-0.82, 0.0, 0.82];
    let nIdx = 1;
    szArr.forEach(sz => sxArr.forEach(sx => {
      const id = `sb_n${nIdx}`;
      addSandboxSocket(id, `العقدة N${nIdx}`, 0x64748b, sx, sz);
      nIdx++;
    }));

    // Dedicated Probe Sockets
    addSandboxSocket('sb_prb_v', 'مجس القياس الموجب (PROBE + → DMM/Scope CH2)', 0xf472b6, 3.18, -0.58);
    addSandboxSocket('sb_prb_ref', 'مرجع القياس (PROBE −)', 0x14b8a6, 3.18, 0.58);

    // Dynamic Components & Electron Flow Layer
    const compLayer = new THREE.Group();
    const previewLayer = new THREE.Group();
    g.add(compLayer, previewLayer);

    let compViews = []; // { id, kind, curve, spanLen, particles, thermalMat, ledMat, ledLight, switchArm, smokePuffs }

    function disposeGroupChildren(grp) {
      while (grp.children.length) grp.remove(grp.children[0]);
    }

    function rebuildComponents() {
      const s = stateRef();
      const list = s.sbComponents || [];
      disposeGroupChildren(compLayer);
      compViews = [];
      registry.interactables = registry.interactables.filter(m => !m.userData._sbCompMesh);

      const ledHexMap = { red: 0xef4444, green: 0x22c55e, blue: 0x3b82f6, yellow: 0xfacc15 };

      list.forEach((c, idx) => {
        const p1 = socketPosMap[c.from];
        const p2 = socketPosMap[c.to];
        if (!p1 || !p2) return;

        const dx = p2.x - p1.x;
        const dz = p2.z - p1.z;
        const spanLen = Math.max(0.4, Math.hypot(dx, dz));
        const mid = new THREE.Vector3((p1.x + p2.x) * 0.5, H, (p1.z + p2.z) * 0.5);
        const rotY = Math.atan2(-dz, dx);

        const view = {
          id: c.id,
          kind: c.kind,
          particles: [],
          smokePuffs: [],
          thermalMat: null,
          ledMat: null,
          ledLight: null,
          switchArm: null,
          curve: null,
          spanLen
        };

        const cg = new THREE.Group();
        const selected = s.sbSelectedId === c.id;

        if (c.kind === 'wire') {
          const a1 = p1.clone().add(new THREE.Vector3(0, 0.14, 0));
          const a2 = p2.clone().add(new THREE.Vector3(0, 0.14, 0));
          const arch = 0.36 + Math.min(0.65, spanLen * 0.16) + (idx % 3) * 0.11;
          const mPt = mid.clone().add(new THREE.Vector3(0, arch, 0));
          const u1 = a1.clone().lerp(mPt, 0.32).add(new THREE.Vector3(0, 0.12, 0));
          const u2 = a2.clone().lerp(mPt, 0.32).add(new THREE.Vector3(0, 0.12, 0));
          const curve = new THREE.CatmullRomCurve3([a1, u1, mPt, u2, a2]);
          view.curve = curve;

          const wCol = c.color || 0xef4444;
          const tubeMat = makeMat(selected ? 0xfbbf24 : wCol, 0.4, 0.12);
          const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.036, 8, false), tubeMat);
          tube.castShadow = true;

          const bootGeo = new THREE.CylinderGeometry(0.06, 0.048, 0.18, 12);
          const b1 = new THREE.Mesh(bootGeo, tubeMat);
          b1.position.copy(a1).add(new THREE.Vector3(0, 0.04, 0));
          const b2 = new THREE.Mesh(bootGeo, tubeMat);
          b2.position.copy(a2).add(new THREE.Vector3(0, 0.04, 0));
          cg.add(tube, b1, b2);

          // Hitbox along curve
          const hit = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.11, 6, false), new THREE.MeshBasicMaterial({ visible: false }));
          hit.userData._sbCompMesh = true;
          cg.add(hit);
          registerInteractive(registry, hit, {
            kind: 'sb_comp',
            compId: c.id,
            title: `سلك توصيل (${c.from.replace('sb_', '')} ↔ ${c.to.replace('sb_', '')})`,
            subtitle: 'اضغط للتحديد/التفاصيل · كليك يمين للحذف'
          });
        } else {
          cg.position.set(mid.x, H + 0.25, mid.z);
          cg.rotation.y = rotY;

          // Selection ring on board
          if (selected) {
            const selMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
            const selRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.42, 24), selMat);
            selRing.rotation.x = -Math.PI / 2;
            selRing.position.y = -0.22;
            cg.add(selRing);
          }

          const leadMat = makeMat(0xcbd5e1, 0.25, 0.85);
          const addLeads = (yOff = 0) => {
            const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, spanLen, 8), leadMat);
            hl.rotation.z = Math.PI / 2;
            hl.position.y = yOff;
            cg.add(hl);
            [-spanLen * 0.5, spanLen * 0.5].forEach(lx => {
              const vl = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.26 + yOff, 8), leadMat);
              vl.position.set(lx, (yOff - 0.26) * 0.5, 0);
              cg.add(vl);
            });
          };

          if (c.kind === 'resistor') {
            const res = createAxialResistorGroup(c.value, spanLen, Math.min(1.2, Math.max(0.85, spanLen * 0.65)));
            view.thermalMat = res.bodyMat;
            cg.add(res.group);
          } else if (c.kind === 'pot') {
            addLeads(0);
            const potBody = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, 0.55), makeMat(0x1d4ed8, 0.4, 0.2));
            potBody.position.y = 0.08;
            potBody.castShadow = true;
            const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.18, 18), makeMat(0xe2e8f0, 0.3, 0.7));
            dial.position.y = 0.28;
            const slot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.05), makeMat(0x0f172a, 0.5, 0));
            slot.position.y = 0.38;
            cg.add(potBody, dial, slot);
          } else if (c.kind === 'capacitor') {
            addLeads(-0.04);
            const capBody = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.5, 22), makeMat(0x1e40af, 0.35, 0.3));
            capBody.position.y = 0.18;
            capBody.castShadow = true;
            const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 22), makeMat(0xe2e8f0, 0.2, 0.85));
            capTop.position.y = 0.44;
            const negStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.04), makeMat(0xf8fafc, 0.5, 0));
            negStripe.position.set(0.17, 0.18, 0);
            cg.add(capBody, capTop, negStripe);
          } else if (c.kind === 'inductor') {
            addLeads(0);
            const core = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, Math.min(0.75, spanLen * 0.65), 16), makeMat(0x1e293b, 0.6, 0.2));
            core.rotation.z = Math.PI / 2;
            cg.add(core);
            const copperMat = makeMat(0xd97706, 0.28, 0.85);
            for (let k = -3; k <= 3; k++) {
              const turn = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.028, 8, 18), copperMat);
              turn.rotation.y = Math.PI / 2;
              turn.position.x = k * 0.075;
              cg.add(turn);
            }
          } else if (c.kind === 'led') {
            addLeads(-0.05);
            const colHex = ledHexMap[c.ledColor || 'red'] || 0xef4444;
            const ledMat = new THREE.MeshStandardMaterial({
              color: colHex,
              emissive: colHex,
              emissiveIntensity: 0.08,
              transparent: true,
              opacity: 0.92,
              roughness: 0.2
            });
            view.ledMat = ledMat;
            const base = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.22, 20), ledMat);
            base.position.y = 0.08;
            const dome = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), ledMat);
            dome.position.y = 0.19;
            // Cathode marker band on +X side
            const cathRing = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.28), makeMat(0x0f172a, 0.4, 0.3));
            cathRing.position.set(0.14, -0.02, 0);
            const ptLight = new THREE.PointLight(colHex, 0, 3.2);
            ptLight.position.set(0, 0.45, 0);
            view.ledLight = ptLight;
            cg.add(base, dome, cathRing, ptLight);
          } else if (c.kind === 'switch') {
            addLeads(-0.06);
            const swBase = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 0.34), makeMat(0x1e293b, 0.5, 0.2));
            swBase.position.y = -0.04;
            const armGrp = new THREE.Group();
            armGrp.position.set(-0.22, 0.04, 0);
            const blade = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.05, 0.08), makeMat(0xfbbf24, 0.25, 0.85));
            blade.position.x = 0.22;
            const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.14, 14), makeMat(0xef4444, 0.4, 0.1));
            knob.position.set(0.44, 0.06, 0);
            armGrp.add(blade, knob);
            armGrp.rotation.z = c.closed ? 0 : 0.62;
            view.switchArm = armGrp;
            cg.add(swBase, armGrp);
          }

          // Thermal smoke puff pool (visible only if overloaded)
          for (let p = 0; p < 4; p++) {
            const smMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0 });
            const sm = new THREE.Mesh(new THREE.SphereGeometry(0.08 + p * 0.02, 8, 8), smMat);
            sm.position.set((p - 1.5) * 0.08, 0.2 + p * 0.14, 0);
            cg.add(sm);
            view.smokePuffs.push({ mesh: sm, mat: smMat, phase: p * 0.25 });
          }

          // Hitbox for hover & click
          const hit = new THREE.Mesh(
            new THREE.BoxGeometry(spanLen * 0.82, 0.55, 0.55),
            new THREE.MeshBasicMaterial({ visible: false })
          );
          hit.position.y = 0.12;
          hit.userData._sbCompMesh = true;
          cg.add(hit);

          const labelMap = {
            resistor: `مقاومة ${fmtEng(c.value, 'Ω')}`,
            pot: `مقاومة متغيرة ${fmtEng(c.value, 'Ω')}`,
            capacitor: `مكثف ${fmtEng(c.value, 'F')}`,
            inductor: `ملف ${fmtEng(c.value, 'H')}`,
            led: `مصباح LED (${c.ledColor || 'red'})`,
            switch: `مفتاح (${c.closed ? 'مغلق' : 'مفتوح'})`
          };
          registerInteractive(registry, hit, {
            kind: 'sb_comp',
            compId: c.id,
            compKind: c.kind,
            title: labelMap[c.kind] || c.kind,
            subtitle: c.kind === 'switch'
              ? 'اضغط لفتح/إغلاق المفتاح · كليك يمين للحذف'
              : 'اضغط للتحديد وتغيير القيمة · كليك يمين للحذف'
          });
        }

        // Electron particles along this component
        const pGeo = new THREE.SphereGeometry(0.048, 8, 8);
        const pMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        for (let k = 0; k < 3; k++) {
          const sp = new THREE.Mesh(pGeo, pMat);
          sp.visible = false;
          if (c.kind === 'wire') compLayer.add(sp);
          else cg.add(sp);
          view.particles.push({ mesh: sp, t: k / 3 });
        }

        compLayer.add(cg);
        compViews.push(view);
      });
    }

    function updateGhost(tool, fromId, worldPoint) {
      disposeGroupChildren(previewLayer);
      if (!fromId || !worldPoint || !socketPosMap[fromId]) return;
      const p1 = socketPosMap[fromId];
      const localPt = g.worldToLocal(worldPoint.clone());
      localPt.y = H;
      const dx = localPt.x - p1.x;
      const dz = localPt.z - p1.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.15) return;

      const ghostMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.65 });
      if (tool === 'wire') {
        const a1 = p1.clone().add(new THREE.Vector3(0, 0.14, 0));
        const a2 = localPt.clone().add(new THREE.Vector3(0, 0.14, 0));
        const mid = a1.clone().lerp(a2, 0.5).add(new THREE.Vector3(0, 0.45, 0));
        const curve = new THREE.CatmullRomCurve3([a1, mid, a2]);
        previewLayer.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.032, 8, false), ghostMat));
      } else {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(dist, 0.14, 0.18), ghostMat);
        bar.position.set((p1.x + localPt.x) * 0.5, H + 0.25, (p1.z + localPt.z) * 0.5);
        bar.rotation.y = Math.atan2(-dz, dx);
        previewLayer.add(bar);
      }
    }

    function sync(sim) {
      const s = stateRef();
      pwrBtnMat.color.setHex(s.sbPowerOn ? 0x22c55e : 0xef4444);
      pwrBtnMat.emissive.setHex(s.sbPowerOn ? 0x22c55e : 0x7f1d1d);
      modeKnob.position.z = s.sbSourceMode === 'ac' ? 0.02 : -0.18;
      boardTex.redraw();

      // Update Voltage Heatmap rings
      const vMax = Math.max(1, s.sbSourceMode === 'ac' ? s.sbAcV : s.sbDcV);
      const sv = sim && sim.socketVoltages ? sim.socketVoltages : {};
      Object.entries(voltageRings).forEach(([sid, mat]) => {
        if (!s.sbPowerOn || s.showVoltageMap === false) {
          mat.color.setHex(0x334155);
          mat.opacity = 0.25;
          return;
        }
        const info = sv[sid];
        const frac = info ? Math.min(1, info.mag / vMax) : 0;
        if (frac > 0.72) {
          mat.color.setHex(0xf87171);
          mat.opacity = 0.85;
        } else if (frac > 0.18) {
          mat.color.setHex(0x2dd4bf);
          mat.opacity = 0.78;
        } else {
          mat.color.setHex(0x3b82f6);
          mat.opacity = 0.32;
        }
      });
    }

    function animate(t, s, sim) {
      const results = (sim && sim.compResults) || {};
      const showFlow = s._flowVisible !== false;
      compViews.forEach(v => {
        const res = results[v.id];
        const imag = res ? res.I : 0;
        const isigned = res ? res.I_signed : 0;
        const active = showFlow && s.sbPowerOn && imag > 5e-5;

        // Electron motion speed proportional to current
        const speed = active ? Math.min(2.6, 0.22 + Math.sqrt(imag * 1000) * 0.22) * (isigned >= 0 ? 1 : -1) : 0;
        v.particles.forEach(p => {
          p.mesh.visible = active;
          if (!active) return;
          p.t = (p.t + 0.016 * speed) % 1;
          if (p.t < 0) p.t += 1;
          if (v.curve) {
            p.mesh.position.copy(v.curve.getPointAt(p.t));
          } else {
            p.mesh.position.set((p.t - 0.5) * v.spanLen, 0.05, 0);
          }
        });

        // LED glow & point light
        if (v.ledMat) {
          const br = res && s.sbPowerOn ? res.ledBrightness : 0;
          const overload = res && res.ledOverload;
          if (overload) {
            const flicker = 0.6 + 0.4 * Math.sin(t * 28);
            v.ledMat.emissiveIntensity = 2.6 * flicker;
            if (v.ledLight) v.ledLight.intensity = 1.6 * flicker;
          } else {
            v.ledMat.emissiveIntensity = 0.06 + Math.min(2.0, br * 1.55);
            if (v.ledLight) v.ledLight.intensity = br > 0.04 ? Math.min(1.4, br * 0.95) : 0;
          }
        }

        // Thermal resistor glow
        if (v.thermalMat) {
          const hr = res && s.sbPowerOn ? res.heatRatio : 0;
          v.thermalMat.emissiveIntensity = hr > 0.9 ? Math.min(1.8, (hr - 0.9) * 0.85) : 0;
        }

        // Smoke puffs when overloaded
        const overheating = res && s.sbPowerOn && res.heatRatio > 1.05;
        v.smokePuffs.forEach(sm => {
          if (!overheating) {
            sm.mat.opacity = 0;
            return;
          }
          const ph = (t * 0.9 + sm.phase) % 1;
          sm.mesh.position.y = 0.16 + ph * 0.72;
          sm.mesh.scale.setScalar(0.7 + ph * 1.3);
          sm.mat.opacity = (1 - ph) * 0.52;
        });
      });
    }

    return {
      group: g,
      rebuildComponents,
      updateGhost,
      sync,
      animate
    };
  }
  /* ---------- 12. 3D Catenary Wire & Electron Flow Manager ---------- */
  function createWireManager(scene, registry) {
    const wireGroup = new THREE.Group();
    const particleGroup = new THREE.Group();
    scene.add(wireGroup, particleGroup);

    let wires = []; // { from, to, color, mesh, curve, particles }
    let previewMesh = null;
    let flowVisible = true;

    function getJackWorldPos(jackId) {
      const j = registry.jacks[jackId];
      if (!j) return null;
      const v = new THREE.Vector3();
      j.tipAnchor.getWorldPosition(v);
      return v;
    }

    function buildCurve(p1, p2) {
      const dist = p1.distanceTo(p2);
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      // Natural upward lift near plugs and gravity sag in middle
      const p1Up = p1.clone().add(new THREE.Vector3(0, 0.38, 0.15));
      const p2Up = p2.clone().add(new THREE.Vector3(0, 0.38, 0.15));
      mid.y = Math.max(0.18, mid.y - Math.min(0.65, dist * 0.12) + 0.28);
      return new THREE.CatmullRomCurve3([p1, p1Up, mid, p2Up, p2]);
    }

    function addWire(from, to, color = 0xef4444) {
      // Avoid duplicate
      if (wires.some(w => (w.from === from && w.to === to) || (w.from === to && w.to === from))) return;
      const p1 = getJackWorldPos(from);
      const p2 = getJackWorldPos(to);
      if (!p1 || !p2) return;

      const curve = buildCurve(p1, p2);
      const geo = new THREE.TubeGeometry(curve, 32, 0.036, 8, false);
      const mat = makeMat(color, 0.45, 0.1);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;

      // Banana plug boots
      const bootGeo = new THREE.CylinderGeometry(0.065, 0.05, 0.22, 12);
      const boot1 = new THREE.Mesh(bootGeo, mat);
      boot1.position.copy(p1).add(new THREE.Vector3(0, 0.08, 0));
      const boot2 = new THREE.Mesh(bootGeo, mat);
      boot2.position.copy(p2).add(new THREE.Vector3(0, 0.08, 0));

      const wrap = new THREE.Group();
      wrap.add(mesh, boot1, boot2);
      wireGroup.add(wrap);

      // 3 glowing electron flow beads per wire
      const pMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      const pGeo = new THREE.SphereGeometry(0.065, 10, 10);
      const particles = [0, 0.33, 0.66].map(offset => {
        const sp = new THREE.Mesh(pGeo, pMat);
        particleGroup.add(sp);
        return { mesh: sp, t: offset };
      });

      wires.push({ from, to, color, wrap, curve, particles });
    }

    function removeWireForJack(jackId) {
      const idx = wires.findIndex(w => w.from === jackId || w.to === jackId);
      if (idx === -1) return false;
      const [rem] = wires.splice(idx, 1);
      wireGroup.remove(rem.wrap);
      rem.particles.forEach(p => particleGroup.remove(p.mesh));
      return true;
    }

    function clearWires() {
      wires.forEach(w => {
        wireGroup.remove(w.wrap);
        w.particles.forEach(p => particleGroup.remove(p.mesh));
      });
      wires = [];
    }

    function updatePreview(fromJackId, worldTarget) {
      if (previewMesh) {
        wireGroup.remove(previewMesh);
        previewMesh = null;
      }
      if (!fromJackId || !worldTarget) return;
      const p1 = getJackWorldPos(fromJackId);
      if (!p1) return;
      const curve = buildCurve(p1, worldTarget);
      previewMesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 20, 0.03, 8, false),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.75 })
      );
      wireGroup.add(previewMesh);
    }

    function animateFlow(dt, speed = 0.5, active = true) {
      particleGroup.visible = flowVisible && active;
      if (!particleGroup.visible) return;
      wires.forEach(w => {
        w.particles.forEach(p => {
          p.t = (p.t + dt * speed) % 1;
          if (p.t < 0) p.t += 1;
          const pos = w.curve.getPointAt(p.t);
          p.mesh.position.copy(pos);
        });
      });
    }

    function hasConnection(a, b) {
      return wires.some(w => (w.from === a && w.to === b) || (w.from === b && w.to === a));
    }

    return {
      addWire,
      removeWireForJack,
      clearWires,
      updatePreview,
      animateFlow,
      hasConnection,
      setFlowVisible: v => { flowVisible = !!v; },
      getWires: () => wires
    };
  }

  return {
    buildWorkbench,
    buildFuncGen,
    buildVizSupply,
    buildMultimeter,
    buildOscilloscope,
    buildResistanceBox,
    buildPhotonBoard,
    buildSandboxBoard,
    createAxialResistorGroup,
    buildLogicBoard,
    buildTransistorBoard,
    buildEnergyGapApparatus,
    buildICStation,
    createWireManager
  };
})();

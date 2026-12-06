"use strict";

/* ============================================================================
   MAIN 3D SCENE CONTROLLER, RAYCASTER, CAMERA & GAMEPLAY HUD
   ============================================================================ */

(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const P = window.Physics;
  const L3 = window.Lab3D;
  const Audio = window.LabAudio;

  const viewport = $('#viewport');
  if (!window.THREE) {
    viewport.innerHTML = `<div style="display:grid;place-items:center;height:100%;padding:24px;text-align:center;color:#f8fafc">
      <div><h2>تعذّر تحميل محرك Three.js ثلاثي الأبعاد</h2><p style="margin-top:8px;color:#94a3b8">تأكد من اتصالك بالإنترنت ثم أعد تحميل الصفحة.</p></div></div>`;
    return;
  }

  /* ---------- Renderer, Scene, Lights, Camera ---------- */
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  viewport.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070b14);
  scene.fog = new THREE.FogExp2(0x070b14, 0.015);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);

  const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.85);
  scene.add(hemiLight);

  const mainLight = new THREE.DirectionalLight(0xffffff, 0.95);
  mainLight.position.set(6, 16, 10);
  mainLight.castShadow = true;
  mainLight.shadow.mapSize.set(2048, 2048);
  Object.assign(mainLight.shadow.camera, { left: -14, right: 14, top: 10, bottom: -10, near: 2, far: 40 });
  scene.add(mainLight);

  const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.32);
  rimLight.position.set(-10, 6, -8);
  scene.add(rimLight);

  const benchObj = L3.buildWorkbench(scene);

  /* ---------- Camera Orbit + Smooth Tween ---------- */
  const camState = {
    az: 0.0, el: 0.56, dist: 15.8,
    tx: 0.0, ty: 0.65, tz: -0.2,
    tAz: 0.0, tEl: 0.56, tDist: 15.8,
    tTx: 0.0, tTy: 0.65, tTz: -0.2
  };

  const CAM_PRESETS = {
    overview:    { az: 0.0,   el: 0.54, dist: 17.2, tx: 0.0,  ty: 0.7,  tz: -0.3 },
    board:       { az: 0.0,   el: 0.88, dist: 9.0,  tx: 0.0,  ty: 0.3,  tz: 1.1 },
    instruments: { az: 0.25,  el: 0.45, dist: 12.2, tx: -1.6, ty: 1.0,  tz: -2.2 },
    scope:       { az: -0.28, el: 0.34, dist: 8.0,  tx: 5.2,  ty: 1.2,  tz: -2.5 },
    top:         { az: 0.0,   el: 1.48, dist: 17.5, tx: 0.0,  ty: 0.0,  tz: -0.2 }
  };

  function setCameraPreset(key) {
    const p = CAM_PRESETS[key] || CAM_PRESETS.overview;
    Object.assign(camState, { tAz: p.az, tEl: p.el, tDist: p.dist, tTx: p.tx, tTy: p.ty, tTz: p.tz });
    $$('.cam-btn').forEach(b => b.classList.toggle('active', b.dataset.cam === key));
  }

  function resize() {
    const w = viewport.clientWidth || window.innerWidth;
    const h = viewport.clientHeight || window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  /* ---------- Active Lab & Gameplay State ---------- */
  let currentLab = window.LABS[0];
  let labState = {};
  let labLogs = [];
  let completedMissions = new Set();
  let completedLabs = new Set();
  let xp = 0;

  try {
    const saved = JSON.parse(localStorage.getItem('phys201-3d-progress') || '{}');
    xp = saved.xp || 0;
    completedLabs = new Set(saved.labs || []);
    completedMissions = new Set(saved.missions || []);
  } catch (_) {}

  function saveProgress() {
    try {
      localStorage.setItem('phys201-3d-progress', JSON.stringify({
        xp,
        labs: [...completedLabs],
        missions: [...completedMissions]
      }));
    } catch (_) {}
    $('#xpValue').textContent = `${xp} XP`;
    $('#completedCount').textContent = `${completedLabs.size}/${window.LABS.length}`;
  }

  /* ---------- 3D Registry & Device Mounting ---------- */
  const registry = { interactables: [], jacks: {} };
  const labStageGroup = new THREE.Group();
  scene.add(labStageGroup);
  const wireMgr = L3.createWireManager(scene, registry);
  let activeDevices = [];
  let sandboxDev = null;
  let wiringFromJack = null;
  let guidedWiringMode = false;
  let lastSim = {};

  function getState() { return labState; }

  function clearLabStage() {
    wireMgr.clearWires();
    wiringFromJack = null;
    guidedWiringMode = false;
    sandboxDev = null;
    wireMgr.updatePreview(null, null);
    $('#wireBanner').hidden = true;
    registry.interactables = [];
    registry.jacks = {};
    while (labStageGroup.children.length) labStageGroup.remove(labStageGroup.children[0]);
    activeDevices = [];
  }

  /* ---------- Projected 3D Labels Overlay ---------- */
  const labelsOverlay = $('#labelsOverlay');
  let labelPins = [];
  const DEVICE_META = {
    funcGen:         { y: 2.25, name: 'مولّد 3010', val: () => labState.fgPower ? P.fmtEng(labState.f, 'Hz') : 'OFF' },
    viz:             { y: 2.65, name: 'مصدر VIZ', val: () => labState.vizOn ? `${P.fmt(labState.Vs, 1)} V` : 'OFF' },
    scope:           { y: 2.85, name: 'راسم الإشارة', val: () => labState.scopeXY ? 'X-Y' : 'Y-t' },
    multimeter:      { y: 3.35, name: 'ملتيميتر', val: () => `${labState.dmmDisplay || '0.00'} ${labState.dmmUnit || ''}` },
    rbox:            { y: 1.15, name: 'صندوق المقاومات', val: () => `${P.fmt(labState.Rbox || 0, 0)} Ω` },
    photon:          { y: 1.45, name: 'بورد Photon', val: () => currentLab.tag },
    sandboxBoard:    { y: 1.55, name: 'لوحة التركيب الحر 3D', val: () => `${(labState.sbComponents || []).length} عنصر` },
    logicBoard:      { y: 1.35, name: 'لوحة المنطق', val: () => `Y=${labState._logicOut ?? 0}` },
    transistorBoard: { y: 1.45, name: 'ترانزستور NPN', val: () => `IC=${P.fmt(lastSim.IC_mA || 0, 1)}mA` },
    energyGap:       { y: 2.45, name: 'الفرن الحراري', val: () => `${Math.round(labState.T || 300)} K` },
    icStation:       { y: 2.15, name: 'شريحة IC 3D', val: () => labState.icExploded ? 'مُفككة' : 'DIP-8' }
  };

  function rebuildLabelPins() {
    labelsOverlay.innerHTML = '';
    labelPins = activeDevices.map(({ kind, dev }) => {
      const meta = DEVICE_META[kind];
      if (!meta) return null;
      const el = document.createElement('div');
      el.className = 'label-pin';
      labelsOverlay.appendChild(el);
      return { kind, dev, meta, el, vec: new THREE.Vector3() };
    }).filter(Boolean);
  }

  function updateLabelPins() {
    const w = viewport.clientWidth || window.innerWidth;
    const h = viewport.clientHeight || window.innerHeight;
    const drawerOpen = $('#labDrawer').classList.contains('open');
    const leftBlocked = !$('#missionCard').classList.contains('collapsed');
    labelPins.forEach(p => {
      p.vec.set(0, p.meta.y, 0).applyMatrix4(p.dev.group.matrixWorld);
      p.vec.project(camera);
      if (p.vec.z > 1 || p.vec.z < -1) {
        p.el.style.opacity = '0';
        return;
      }
      const x = (p.vec.x * 0.5 + 0.5) * w;
      const y = (-p.vec.y * 0.5 + 0.5) * h;
      const hiddenByLeft = leftBlocked && x < 305 && y < 460;
      const hiddenByRight = drawerOpen && x > w - 385;
      if (hiddenByLeft || hiddenByRight || y < 65 || y > h - 85) {
        p.el.style.opacity = '0';
        return;
      }
      p.el.style.left = `${x}px`;
      p.el.style.top = `${y}px`;
      p.el.style.opacity = '1';
      p.el.innerHTML = `${p.meta.name} <b>${p.meta.val()}</b>`;
    });
  }

  function mountLabDevices(lab) {
    clearLabStage();
    const defs = lab.devices || [];

    const DEVICE_LAYOUT = {
      funcGen:        { pos: [-5.4, 0, -2.8], rotY: 0.22 },
      viz:            { pos: defs.includes('funcGen') ? [0.0, 0, -3.2] : [-5.2, 0, -2.5], rotY: defs.includes('funcGen') ? 0 : 0.2 },
      scope:          { pos: [5.4, 0, -2.8], rotY: -0.24 },
      multimeter:     { pos: [6.0, 0, 1.9],  rotY: -0.32 },
      rbox:           { pos: [-6.0, 0, 1.9], rotY: 0.24 },
      photon:         { pos: [0.0, 0, 1.1],  rotY: 0 },
      sandboxBoard:   { pos: [-1.1, 0, 0.9], rotY: 0 },
      logicBoard:     { pos: [0.2, 0, 1.1],  rotY: 0 },
      transistorBoard:{ pos: [0.0, 0, 1.1],  rotY: 0 },
      energyGap:      { pos: [0.3, 0, 1.1],  rotY: 0 },
      icStation:      { pos: [-5.5, 0, 1.5], rotY: 0.25 }
    };

    const onDevUpdate = () => refreshSimulation(true);

    defs.forEach(kind => {
      let dev = null;
      if (kind === 'funcGen') dev = L3.buildFuncGen(registry, getState, onDevUpdate);
      else if (kind === 'viz') dev = L3.buildVizSupply(registry, getState, onDevUpdate);
      else if (kind === 'scope') dev = L3.buildOscilloscope(registry, getState);
      else if (kind === 'multimeter') dev = L3.buildMultimeter(registry, getState, onDevUpdate);
      else if (kind === 'rbox') dev = L3.buildResistanceBox(registry, getState, onDevUpdate);
      else if (kind === 'photon') {
        dev = L3.buildPhotonBoard(registry, getState);
        dev.setModules(lab.id);
      }
      else if (kind === 'sandboxBoard') {
        dev = L3.buildSandboxBoard(registry, getState, (act) => {
          if (act === 'refresh') refreshSimulation(true);
        });
        sandboxDev = dev;
        labState._onSbStructureChange = () => { if (sandboxDev) sandboxDev.rebuildComponents(); };
      }
      else if (kind === 'logicBoard') dev = L3.buildLogicBoard(registry, getState, onDevUpdate);
      else if (kind === 'transistorBoard') dev = L3.buildTransistorBoard(registry, getState, onDevUpdate);
      else if (kind === 'energyGap') dev = L3.buildEnergyGapApparatus(registry, getState, onDevUpdate);
      else if (kind === 'icStation') dev = L3.buildICStation(registry, getState, onDevUpdate);

      if (dev) {
        const lay = DEVICE_LAYOUT[kind];
        dev.group.position.set(...lay.pos);
        dev.group.rotation.y = lay.rotY;
        labStageGroup.add(dev.group);
        activeDevices.push({ kind, dev });
      }
    });
    rebuildLabelPins();
  }

  /* ---------- Wiring Logic & Toast Notifications ---------- */
  function isLabWired() {
    const req = currentLab.requiredWires || [];
    if (!req.length) return true;
    return req.every(w => wireMgr.hasConnection(w.from, w.to));
  }

  function autoWireCurrentLab(silent = false) {
    guidedWiringMode = false;
    wireMgr.clearWires();
    (currentLab.requiredWires || []).forEach(w => {
      wireMgr.addWire(w.from, w.to, w.color);
    });
    if (!silent) {
      Audio.playPlug();
      showToast('تم التوصيل التلقائي ⚡', 'جميع كابلات الدائرة متصلة الآن — ابدأ القياس!');
    }
    refreshSimulation(true, silent);
  }

  function updateGuidedWiringHint() {
    if (!guidedWiringMode || currentLab.id === 'sandbox' || wiringFromJack) return;
    const req = currentLab.requiredWires || [];
    const remaining = req.filter(w => !wireMgr.hasConnection(w.from, w.to));
    Object.values(registry.jacks).forEach(j => { j.ringMat.opacity = 0; });
    if (!remaining.length) {
      guidedWiringMode = false;
      $('#wireBanner').hidden = true;
      if (req.length) {
        Audio.playSuccess();
        showToast('اكتمل التوصيل اليدوي! 🎉', 'كل كابلات الدائرة متصلة الآن بنجاح.');
      }
      return;
    }
    const next = remaining[0];
    const done = req.length - remaining.length;
    if (registry.jacks[next.from]) {
      registry.jacks[next.from].ringMat.opacity = 0.92;
      registry.jacks[next.from].ringMat.color.setHex(0x2dd4bf);
    }
    if (registry.jacks[next.to]) {
      registry.jacks[next.to].ringMat.opacity = 0.92;
      registry.jacks[next.to].ringMat.color.setHex(0xfbbf24);
    }
    $('#wireBannerText').textContent = `توصيل يدوي (${done + 1}/${req.length}): ${next.label || `${next.from} → ${next.to}`}`;
    $('#wireBanner').hidden = false;
  }

  let toastTimer = null;
  function showToast(title, sub) {
    $('#toastTitle').textContent = title;
    $('#toastSub').textContent = sub || '';
    $('#toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 3400);
  }

  /* ---------- Simulation, Missions & UI Sync ---------- */
  let phaseAnim = 0;

  function checkMissions(wired, silent = false) {
    const list = $('#questList');
    const missions = currentLab.missions || [];
    let doneCount = 0;

    list.innerHTML = '';
    missions.forEach(m => {
      const mKey = `${currentLab.id}:${m.id}`;
      let ok = false;
      try { ok = !!m.check(labState, wired, labLogs, lastSim); } catch (_) {}
      if (ok && !completedMissions.has(mKey)) {
        completedMissions.add(mKey);
        xp += m.xp || 30;
        if (!silent) {
          Audio.playSuccess();
          showToast(`إنجاز مهمة (+${m.xp} XP)`, m.text);
        }
        saveProgress();
      }
      const isDone = ok || completedMissions.has(mKey);
      if (isDone) doneCount++;

      const li = document.createElement('li');
      if (isDone) li.className = 'done';
      li.innerHTML = `<span class="q-ic">${isDone ? '✅' : '⬜'}</span><span>${m.text}</span>`;
      list.appendChild(li);
    });

    const pct = missions.length ? Math.round((doneCount / missions.length) * 100) : 100;
    $('#questFill').style.width = `${pct}%`;
    $('#questLabel').textContent = `${pct}%`;

    if (missions.length && doneCount === missions.length && !completedLabs.has(currentLab.id)) {
      completedLabs.add(currentLab.id);
      xp += 75;
      if (!silent) {
        Audio.playSuccess();
        showToast(`🏆 أتممت تجربة ${currentLab.title}!`, 'حصلت على مكافأة +75 XP');
      }
      saveProgress();
      buildLabsGrid();
    }
  }

  function renderMetrics() {
    const host = $('#liveMetrics');
    const items = currentLab.metrics ? currentLab.metrics(labState, lastSim) : [];
    host.innerHTML = items.map(m => `
      <div class="metric-chip ${m.cls || ''}">
        <div class="mk">${m.k}</div>
        <div class="mv">${m.v}</div>
      </div>`).join('');
  }

  function renderDataTab() {
    $('#logCount').textContent = labLogs.length;
    const wrap = $('#dataTableWrap');
    const cols = currentLab.columns || [];
    if (!labLogs.length) {
      wrap.innerHTML = `<p style="padding:12px;text-align:center;font-size:12px;color:var(--muted)">لا توجد قراءات مسجّلة بعد. اضبط الأجهزة واضغط <b>📸 تسجيل قراءة</b>.</p>`;
    } else {
      let h = `<table class="data-tbl"><tr><th>#</th>${cols.map(c => `<th>${c.label}</th>`).join('')}</tr>`;
      labLogs.forEach((row, idx) => {
        h += `<tr><td>${idx + 1}</td>${cols.map(c => `<td>${c.fmt ? c.fmt(row[c.key]) : row[c.key]}</td>`).join('')}</tr>`;
      });
      h += '</table>';
      wrap.innerHTML = h;
    }

    const plotsHost = $('#plotsHost');
    plotsHost.innerHTML = '';
    const resBox = $('#expResultBox');
    resBox.textContent = '';
    if (currentLab.renderAnalysis) {
      currentLab.renderAnalysis(plotsHost, labLogs, labState, lastSim, resBox);
    }
    resBox.style.display = resBox.textContent.trim() ? 'block' : 'none';
  }

  function syncAllDevices(onlyScope = false) {
    activeDevices.forEach(({ kind, dev }) => {
      if (onlyScope && kind !== 'scope' && !(kind === 'photon' && currentLab.id === 'ic')) return;
      if (kind === 'photon') dev.sync(labState._loadGlow || 0);
      else if (kind === 'sandboxBoard') dev.sync(lastSim);
      else if (dev.sync) dev.sync();
    });
  }

  function renderLivePlot() {
    const host = $('#livePlotHost');
    if (!host) return;
    host.innerHTML = '';
    if (currentLab.renderAnalysis) {
      currentLab.renderAnalysis(host, labLogs, labState, lastSim, null);
    }
  }

  function refreshSimulation(rebuildControls = false, silent = false) {
    const wired = isLabWired();
    labState._boardLabel = currentLab.boardLabel || currentLab.tag;
    lastSim = currentLab.computeSim(labState, wired, phaseAnim) || {};

    syncAllDevices(false);
    renderMetrics();
    checkMissions(wired, silent);
    renderLivePlot();

    const hasScope = (currentLab.devices || []).includes('scope');
    $('#scopeBox').hidden = !hasScope;
    if (hasScope) {
      P.drawScope($('#hudScopeCanvas'), labState._scopeTraces || [], { xy: !!labState.scopeXY });
      $('#scopeLegend').innerHTML = (labState._scopeTraces || [])
        .map(t => `<span style="color:${t.color}">● ${t.label}</span>`).join(' &nbsp; ');
    }

    if (rebuildControls) {
      // Keep sliders synced if changed from 3D knobs
      const cHost = $('#controlsHost');
      cHost.innerHTML = '';
      currentLab.renderControls(cHost, labState, (rebuild) => refreshSimulation(!!rebuild));

      const qHost = $('#benchQuickControls');
      qHost.innerHTML = '';
      if (currentLab.renderQuickControls) {
        currentLab.renderQuickControls(qHost, labState, () => refreshSimulation(true));
      } else {
        qHost.innerHTML = `<span style="font-size:12px;color:var(--muted)">تفاعل مباشرة مع المقابض والمنافذ على المنضدة ثلاثية الأبعاد</span>`;
      }
    }
  }

  function loadLab(id) {
    currentLab = window.LABS.find(l => l.id === id) || window.LABS[0];
    labState = currentLab.defaultState();
    labState._flowVisible = $('#flowToggleBtn').classList.contains('active');
    labLogs = [];
    guidedWiringMode = false;

    $('#currentLabTitle').textContent = currentLab.title;
    $('#missionLabName').textContent = currentLab.title;
    $('#labTagBadge').textContent = currentLab.tag;
    $('#missionSummary').textContent = currentLab.summary;
    $('#sandboxQuickBtn').classList.toggle('active', currentLab.id === 'sandbox');

    const trayLbl = $('#componentTrayWrap .tray-label');
    if (trayLbl) {
      trayLbl.textContent = currentLab.id === 'sandbox' ? 'درج المقاومات والأسلاك:' : 'مكونات وإعدادات الدائرة:';
    }

    mountLabDevices(currentLab);
    scene.updateMatrixWorld(true);

    if (currentLab.id === 'sandbox') {
      $('#autoWireBtn').textContent = '💡 مثال جاهز (LED)';
      $('#clearWiresBtn').textContent = '🧹 تفريغ اللوحة';
      if (sandboxDev) sandboxDev.rebuildComponents();
      refreshSimulation(true, true);
    } else {
      $('#autoWireBtn').textContent = '⚡ توصيل تلقائي';
      $('#clearWiresBtn').textContent = '🔌 فك للتوصيل اليدوي';
      autoWireCurrentLab(true);
    }
    renderDataTab();

    const th = $('#theoryHost');
    th.innerHTML = '';
    if (currentLab.renderTheory) currentLab.renderTheory(th);

    buildLabsGrid();
    try { localStorage.setItem('phys201-3d-lab-v2', currentLab.id); } catch (_) {}
  }

  function buildLabsGrid() {
    const grid = $('#labsGrid');
    grid.innerHTML = '';
    window.LABS.forEach(lab => {
      const done = completedLabs.has(lab.id);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'lab-card' + (lab.id === currentLab.id ? ' active' : '') + (done ? ' done' : '');
      card.innerHTML = `
        <div class="lab-card-top">
          <span class="lab-card-ic">${lab.icon}</span>
          <span class="lab-card-num">${done ? '✓ مكتملة' : `LAB ${lab.num}`}</span>
        </div>
        <h4>${lab.title}</h4>
        <small>${lab.summary}</small>`;
      card.onclick = () => {
        Audio.playClick();
        $('#labsMenu').hidden = true;
        loadLab(lab.id);
      };
      grid.appendChild(card);
    });
  }

  /* ---------- 3D Raycasting & Pointer Interactions ---------- */
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const hoverTip = $('#hoverTip');
  const tipTitle = $('#tipTitle');
  const tipSub = $('#tipSub');
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.4);

  let dragMode = null; // 'orbit' | 'pan' | 'knob'
  let activeKnobMeta = null;
  let lastX = 0, lastY = 0;
  let pointerMoved = false;

  function updatePointer(e) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function hitInteractable(e) {
    updatePointer(e);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(registry.interactables, false);
    return hits.length ? hits[0] : null;
  }

  function highlightWiringTargets(active) {
    Object.values(registry.jacks).forEach(j => {
      j.ringMat.opacity = active ? 0.78 : 0.0;
      j.ringMat.color.setHex(j.id === wiringFromJack ? 0x4ade80 : 0xfbbf24);
    });
  }

  function cancelWiring() {
    wiringFromJack = null;
    wireMgr.updatePreview(null, null);
    if (sandboxDev) sandboxDev.updateGhost(null, null, null);
    highlightWiringTargets(false);
    $('#wireBanner').hidden = true;
    updateGuidedWiringHint();
  }

  renderer.domElement.addEventListener('contextmenu', e => {
    e.preventDefault();
    if (wiringFromJack) {
      cancelWiring();
      return;
    }
    const hit = hitInteractable(e);
    const meta = hit?.object?.userData?.interactive;
    if (!meta) return;
    if (meta.kind === 'jack') {
      if (wireMgr.removeWireForJack(meta.jackId)) {
        Audio.playUnplug();
        refreshSimulation(false);
        updateGuidedWiringHint();
      }
    } else if (meta.kind === 'sb_comp' && currentLab.id === 'sandbox') {
      labState.sbComponents = (labState.sbComponents || []).filter(c => c.id !== meta.compId);
      if (labState.sbSelectedId === meta.compId) labState.sbSelectedId = null;
      if (sandboxDev) sandboxDev.rebuildComponents();
      Audio.playUnplug();
      refreshSimulation(true);
    } else if (meta.kind === 'sb_jack' && currentLab.id === 'sandbox') {
      const comps = labState.sbComponents || [];
      const idx = comps.map(c => c.from === meta.jackId || c.to === meta.jackId).lastIndexOf(true);
      if (idx !== -1) {
        const [rem] = comps.splice(idx, 1);
        if (labState.sbSelectedId === rem.id) labState.sbSelectedId = null;
        if (sandboxDev) sandboxDev.rebuildComponents();
        Audio.playUnplug();
        refreshSimulation(true);
      }
    }
  });

  renderer.domElement.addEventListener('pointerdown', e => {
    lastX = e.clientX;
    lastY = e.clientY;
    pointerMoved = false;

    const hit = hitInteractable(e);
    if (hit && e.button === 0) {
      const meta = hit.object.userData.interactive;
      if (meta.kind === 'knob') {
        dragMode = 'knob';
        activeKnobMeta = meta;
        renderer.domElement.setPointerCapture(e.pointerId);
        return;
      }
      if (meta.kind === 'button' || meta.kind === 'switch' || meta.kind === 'dial' || meta.kind === 'jack' || meta.kind === 'sb_jack' || meta.kind === 'sb_comp') {
        dragMode = 'pending-click';
        activeKnobMeta = meta;
        return;
      }
    }

    dragMode = (e.button === 2 || e.shiftKey) ? 'pan' : 'orbit';
    renderer.domElement.setPointerCapture(e.pointerId);
  });

  renderer.domElement.addEventListener('pointermove', e => {
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    if (Math.hypot(dx, dy) > 2) pointerMoved = true;
    lastX = e.clientX;
    lastY = e.clientY;

    if (dragMode === 'knob' && activeKnobMeta?.onDrag) {
      activeKnobMeta.onDrag(dx, dy);
      return;
    }
    if (dragMode === 'orbit') {
      camState.tAz -= dx * 0.007;
      camState.tEl = P.clamp(camState.tEl + dy * 0.006, 0.14, 1.52);
      return;
    }
    if (dragMode === 'pan') {
      const cos = Math.cos(camState.az), sin = Math.sin(camState.az);
      camState.tTx -= (dx * cos + dy * sin) * 0.014;
      camState.tTz -= (-dx * sin + dy * cos) * 0.014;
      return;
    }

    // Hover tooltip + live wire/component ghost preview
    updatePointer(e);
    raycaster.setFromCamera(pointer, camera);

    if (wiringFromJack) {
      const pt = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(groundPlane, pt)) {
        if (currentLab.id === 'sandbox' && sandboxDev) {
          sandboxDev.updateGhost(labState.sbTool || 'resistor', wiringFromJack, pt);
        } else {
          wireMgr.updatePreview(wiringFromJack, pt);
        }
      }
    }

    const hits = raycaster.intersectObjects(registry.interactables, false);
    if (hits.length) {
      const meta = hits[0].object.userData.interactive;
      tipTitle.textContent = meta.title;
      if (meta.kind === 'sb_comp' && lastSim.compResults && lastSim.compResults[meta.compId]) {
        const cr = lastSim.compResults[meta.compId];
        tipSub.textContent = `ΔV=${P.fmt(cr.dV, 2)}V · I=${P.fmtEng(cr.I, 'A')} · P=${P.fmtEng(cr.P, 'W')} ${cr.heatRatio > 1.05 ? '🔥' : ''}`;
      } else {
        tipSub.textContent = meta.subtitle || '';
      }
      hoverTip.style.left = `${e.clientX}px`;
      hoverTip.style.top = `${e.clientY}px`;
      hoverTip.hidden = false;
      renderer.domElement.style.cursor = 'pointer';
    } else {
      hoverTip.hidden = true;
      renderer.domElement.style.cursor = 'grab';
    }
  });

  function endPointer(e) {
    if ((dragMode === 'pending-click' || (!pointerMoved && activeKnobMeta)) && e.button === 0) {
      const meta = activeKnobMeta;
      if (meta?.kind === 'sb_jack' && currentLab.id === 'sandbox') {
        if (!wiringFromJack) {
          wiringFromJack = meta.jackId;
          highlightWiringTargets(true);
          const toolNames = {
            resistor: `مقاومة ${P.fmtEng(labState.sbToolR || 470, 'Ω')}`,
            pot: `مقاومة متغيرة ${P.fmtEng(labState.sbToolR || 1000, 'Ω')}`,
            wire: 'سلك توصيل',
            led: 'مصباح LED',
            switch: 'مفتاح قاطع',
            capacitor: `مكثف ${P.fmtEng(labState.sbToolC || 1e-5, 'F')}`,
            inductor: 'ملف 47 mH'
          };
          $('#wireBannerText').textContent = `اختر المنفذ الثاني لتركيب [${toolNames[labState.sbTool] || 'عنصر'}] من: ${meta.title}`;
          $('#wireBanner').hidden = false;
          Audio.playClick();
        } else if (wiringFromJack === meta.jackId) {
          cancelWiring();
        } else {
          const t = labState.sbTool || 'resistor';
          const newComp = {
            id: 'sb_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            kind: t,
            from: wiringFromJack,
            to: meta.jackId,
            value: (t === 'resistor' || t === 'pot') ? (labState.sbToolR || 470) : t === 'capacitor' ? (labState.sbToolC || 1e-5) : t === 'inductor' ? (labState.sbToolL || 0.047) : 0,
            color: labState.sbToolWireColor || 0xef4444,
            ledColor: labState.sbToolLedColor || 'red',
            closed: true
          };
          if (!labState.sbComponents) labState.sbComponents = [];
          labState.sbComponents.push(newComp);
          labState.sbSelectedId = newComp.id;
          if (sandboxDev) sandboxDev.rebuildComponents();
          Audio.playPlug();
          cancelWiring();
          refreshSimulation(true);
        }
      } else if (meta?.kind === 'sb_comp' && currentLab.id === 'sandbox') {
        const comp = (labState.sbComponents || []).find(c => c.id === meta.compId);
        if (comp) {
          if (comp.kind === 'switch') {
            comp.closed = !comp.closed;
          }
          labState.sbSelectedId = comp.id;
          if (sandboxDev) sandboxDev.rebuildComponents();
          Audio.playClick();
          refreshSimulation(true);
        }
      } else if (meta?.kind === 'jack') {
        if (!wiringFromJack) {
          wiringFromJack = meta.jackId;
          highlightWiringTargets(true);
          $('#wireBannerText').textContent = `اختر المنفذ الهدف لتوصيله بـ: ${meta.title}`;
          $('#wireBanner').hidden = false;
          Audio.playClick();
        } else if (wiringFromJack === meta.jackId) {
          cancelWiring();
        } else {
          const palette = [0xef4444, 0x3b82f6, 0xf59e0b, 0x2dd4bf, 0x1e293b];
          const col = palette[wireMgr.getWires().length % palette.length];
          wireMgr.addWire(wiringFromJack, meta.jackId, col);
          Audio.playPlug();
          cancelWiring();
          refreshSimulation(false);
          updateGuidedWiringHint();
        }
      } else if (meta?.onClick) {
        meta.onClick();
        refreshSimulation(true);
      }
    }
    dragMode = null;
    activeKnobMeta = null;
  }

  renderer.domElement.addEventListener('pointerup', endPointer);
  renderer.domElement.addEventListener('pointercancel', () => { dragMode = null; activeKnobMeta = null; });
  renderer.domElement.addEventListener('wheel', e => {
    e.preventDefault();
    camState.tDist = P.clamp(camState.tDist * (e.deltaY > 0 ? 1.09 : 0.91), 4.5, 28);
  }, { passive: false });

  /* ---------- HUD Button Bindings ---------- */
  $('#labsMenuBtn').onclick = () => { Audio.playClick(); $('#labsMenu').hidden = !$('#labsMenu').hidden; };
  $('#sandboxQuickBtn').onclick = () => {
    Audio.playClick();
    $('#labsMenu').hidden = true;
    loadLab('sandbox');
  };
  $('#closeLabsMenu').onclick = () => { $('#labsMenu').hidden = true; };
  $('#cancelWireBtn').onclick = () => {
    guidedWiringMode = false;
    cancelWiring();
  };

  $$('.cam-btn').forEach(b => b.onclick = () => {
    Audio.playClick();
    setCameraPreset(b.dataset.cam);
  });

  $('#flowToggleBtn').onclick = () => {
    const on = $('#flowToggleBtn').classList.toggle('active');
    labState._flowVisible = on;
    wireMgr.setFlowVisible(on);
    Audio.playClick();
  };

  $('#soundToggleBtn').onclick = () => {
    const on = !Audio.isEnabled();
    Audio.setEnabled(on);
    $('#soundToggleBtn').classList.toggle('active', on);
    $('#soundIcon').textContent = on ? '🔊' : '🔇';
    if (on) Audio.playClick();
  };

  $('#themeToggleBtn').onclick = () => {
    const cur = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', cur);
    $('#themeIcon').textContent = cur === 'light' ? '☀️' : '🌙';
    const col = cur === 'light' ? 0xdbe4f0 : 0x070b14;
    scene.background.setHex(col);
    scene.fog.color.setHex(col);
    renderDataTab();
    Audio.playClick();
  };

  $('#drawerToggleBtn').onclick = () => {
    $('#labDrawer').classList.toggle('open');
    Audio.playClick();
  };
  $('#closeDrawerBtn').onclick = () => { $('#labDrawer').classList.remove('open'); };

  $('#collapseMissionBtn').onclick = () => {
    $('#missionCard').classList.toggle('collapsed');
  };

  $$('.dtab').forEach(btn => {
    btn.onclick = () => {
      $$('.dtab').forEach(b => b.classList.remove('active'));
      $$('.dpanel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      $(`#tab-${btn.dataset.tab}`).classList.add('active');
      if (btn.dataset.tab === 'data') renderDataTab();
      Audio.playClick();
    };
  });

  $('#autoWireBtn').onclick = () => {
    if (currentLab.id === 'sandbox') {
      labState.sbComponents = [
        { id: 'ex1', kind: 'resistor', from: 'sb_vp1', to: 'sb_n1', value: 470 },
        { id: 'ex2', kind: 'led', from: 'sb_n1', to: 'sb_n2', ledColor: 'red' },
        { id: 'ex3', kind: 'switch', from: 'sb_n2', to: 'sb_n3', closed: true },
        { id: 'ex4', kind: 'wire', from: 'sb_n3', to: 'sb_vn2', color: 0x1e293b },
        { id: 'ex5', kind: 'wire', from: 'sb_n1', to: 'sb_prb_v', color: 0xf472b6 }
      ];
      labState.sbSelectedId = 'ex1';
      if (sandboxDev) sandboxDev.rebuildComponents();
      Audio.playPlug();
      refreshSimulation(true);
      showToast('تم تحميل دائرة LED + مقاومة 470Ω 💡', 'جرّب الضغط على المفتاح أو تغيير قيمة المقاومة!');
      return;
    }
    autoWireCurrentLab(false);
  };
  $('#clearWiresBtn').onclick = () => {
    if (currentLab.id === 'sandbox') {
      labState.sbComponents = [];
      labState.sbSelectedId = null;
      if (sandboxDev) sandboxDev.rebuildComponents();
      Audio.playUnplug();
      refreshSimulation(true);
      return;
    }
    wireMgr.clearWires();
    guidedWiringMode = true;
    Audio.playUnplug();
    refreshSimulation(false);
    updateGuidedWiringHint();
  };

  function recordCurrentPoint() {
    if (!currentLab.extractLog) return;
    if (!isLabWired()) {
      Audio.playWarn();
      showToast('تنبيه: الدائرة غير مكتملة التوصيل!', 'وصّل الأسلاك أولاً أو اضغط ⚡ توصيل تلقائي.');
      return;
    }
    labLogs.push(currentLab.extractLog(labState, lastSim));
    Audio.playBeep();
    renderDataTab();
    renderLivePlot();
    checkMissions(true);
  }
  $('#recordBtn').onclick = recordCurrentPoint;
  $('#recordBtn2').onclick = recordCurrentPoint;
  $('#quickRecordBtn').onclick = recordCurrentPoint;

  $('#autoSweepBtn').onclick = () => {
    if (!isLabWired()) autoWireCurrentLab(true);
    if (currentLab.autoSweep) {
      labLogs = currentLab.autoSweep(labState, true);
      Audio.playSuccess();
      renderDataTab();
      renderLivePlot();
      checkMissions(true);
    }
  };

  $('#clearLogsBtn').onclick = () => {
    labLogs = [];
    renderDataTab();
    Audio.playClick();
  };

  $('#scopeYtBtn').onclick = () => {
    labState.scopeXY = false;
    $('#scopeYtBtn').classList.add('active');
    $('#scopeXyBtn').classList.remove('active');
    refreshSimulation(false);
  };
  $('#scopeXyBtn').onclick = () => {
    labState.scopeXY = true;
    $('#scopeXyBtn').classList.add('active');
    $('#scopeYtBtn').classList.remove('active');
    refreshSimulation(false);
  };

  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      cancelWiring();
      $('#labsMenu').hidden = true;
    }
  });

  /* ---------- Main Render & Animation Loop ---------- */
  let prevTime = performance.now();
  let scopeAccum = 0;

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min((now - prevTime) / 1000, 0.05);
    prevTime = now;

    // Smooth camera interpolation
    const k = 1 - Math.exp(-9 * dt);
    camState.az += (camState.tAz - camState.az) * k;
    camState.el += (camState.tEl - camState.el) * k;
    camState.dist += (camState.tDist - camState.dist) * k;
    camState.tx += (camState.tTx - camState.tx) * k;
    camState.ty += (camState.tTy - camState.ty) * k;
    camState.tz += (camState.tTz - camState.tz) * k;

    camera.position.set(
      camState.tx + camState.dist * Math.cos(camState.el) * Math.sin(camState.az),
      camState.ty + camState.dist * Math.sin(camState.el),
      camState.tz + camState.dist * Math.cos(camState.el) * Math.cos(camState.az)
    );
    camera.lookAt(camState.tx, camState.ty, camState.tz);

    // Animate current/electron flow along connected 3D wires + per-device physics animations
    const wired = isLabWired();
    const flowActive = wired && (labState.fgPower !== false) && (labState.vizOn !== false);
    wireMgr.animateFlow(dt, 0.55, flowActive);
    const tSec = now * 0.001;
    activeDevices.forEach(({ dev }) => {
      if (dev.animate) dev.animate(tSec, labState, lastSim, wired);
    });

    // Live Oscilloscope & 555 LED animation (~24 Hz)
    scopeAccum += dt;
    if (scopeAccum > 0.042) {
      scopeAccum = 0;
      phaseAnim = (phaseAnim + 0.03) % 10;
      const hasScope = (currentLab.devices || []).includes('scope');
      if (hasScope || currentLab.id === 'ic') {
        lastSim = currentLab.computeSim(labState, wired, phaseAnim) || lastSim;
        syncAllDevices(true);
        if (hasScope && !$('#scopeBox').hidden) {
          P.drawScope($('#hudScopeCanvas'), labState._scopeTraces || [], { xy: !!labState.scopeXY });
        }
      }
    }

    renderer.render(scene, camera);
    updateLabelPins();
  }

  /* ---------- Boot ---------- */
  saveProgress();
  let startLabId = 'sandbox';
  try {
    const sId = localStorage.getItem('phys201-3d-lab-v2');
    if (sId && window.LABS.some(l => l.id === sId)) startLabId = sId;
  } catch (_) {}
  loadLab(startLabId);
  requestAnimationFrame(animate);
})();

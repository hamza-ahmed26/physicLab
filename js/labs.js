"use strict";

/* ============================================================================
   ALL 9 INTERACTIVE 3D GAMEPLAY PHYSICS EXPERIMENTS
   ============================================================================ */

window.LABS = (() => {
  const P = window.Physics;
  const { fmt, fmtEng } = P;

  function makeCtrlGroup(parent, title, badge = '') {
    const box = document.createElement('div');
    box.className = 'ctrl-group';
    box.innerHTML = `<div class="ctrl-group-title"><span>${title}</span>${badge ? `<span class="ltr">${badge}</span>` : ''}</div>`;
    parent.appendChild(box);
    return box;
  }

  function addSlider(parent, label, min, max, step, val, formatFn, onChange) {
    const row = document.createElement('div');
    row.className = 'ctrl-row';
    const valSpan = document.createElement('span');
    valSpan.className = 'ctrl-val';
    valSpan.textContent = formatFn(val);
    const head = document.createElement('div');
    head.className = 'ctrl-head';
    head.innerHTML = `<label>${label}</label>`;
    head.appendChild(valSpan);
    const inp = document.createElement('input');
    inp.type = 'range';
    inp.min = min; inp.max = max; inp.step = step; inp.value = val;
    inp.addEventListener('input', () => {
      const v = +inp.value;
      valSpan.textContent = formatFn(v);
      onChange(v);
    });
    row.append(head, inp);
    parent.appendChild(row);
    return { inp, set: v => { inp.value = v; valSpan.textContent = formatFn(v); } };
  }

  function addSeg(parent, label, options, currentVal, onChange) {
    const row = document.createElement('div');
    row.className = 'ctrl-row';
    if (label) {
      const h = document.createElement('div');
      h.className = 'ctrl-head';
      h.innerHTML = `<span>${label}</span>`;
      row.appendChild(h);
    }
    const seg = document.createElement('div');
    seg.className = 'seg-row';
    options.forEach(opt => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'seg-btn' + (opt.value === currentVal ? ' on' : '');
      b.textContent = opt.label;
      b.addEventListener('click', () => {
        seg.querySelectorAll('.seg-btn').forEach(x => x.classList.remove('on'));
        b.classList.add('on');
        window.LabAudio.playClick();
        onChange(opt.value);
      });
      seg.appendChild(b);
    });
    row.appendChild(seg);
    parent.appendChild(row);
    return seg;
  }

  /* Helper for AC waveform trace generation */
  function buildACTraces(f, Vin, gain, phiRad, wave = 'sine', phaseOffset = 0) {
    const N = 160;
    const w = 2 * Math.PI * f;
    const T = 1 / Math.max(f, 1e-3);
    const span = 2.5 * T;
    const vinArr = [], voutArr = [];
    for (let i = 0; i < N; i++) {
      const t = (i / (N - 1)) * span + phaseOffset * T;
      const th = w * t;
      let v1;
      if (wave === 'square') v1 = Math.sign(Math.sin(th)) * Vin;
      else if (wave === 'triangle') v1 = (2 / Math.PI) * Math.asin(Math.sin(th)) * Vin;
      else v1 = Vin * Math.sin(th);
      vinArr.push(v1);
      voutArr.push(Vin * gain * Math.sin(th + phiRad));
    }
    return [
      { data: vinArr, color: '#f472b6', label: 'CH1: Vin' },
      { data: voutArr, color: '#2dd4bf', label: 'CH2: Vout' }
    ];
  }

  return [
    /* ========================================================================
       0. FREE CIRCUIT SANDBOX 3D (MNA REAL-TIME SOLVER + RESISTORS & WIRES)
       ======================================================================== */
    {
      id: 'sandbox',
      num: '00',
      icon: '🧩',
      title: 'معمل التركيب الحر 3D (مقاومات وأسلاك)',
      tag: 'Sandbox 3D',
      devices: ['sandboxBoard', 'multimeter', 'scope'],
      summary: 'اختر المقاومات بألوانها الحقيقية، الأسلاك، مصابيح LED، المكثفات والمفاتيح، واضغط على أي نقطتين على اللوحة ثلاثية الأبعاد لبناء دائرتك الخاصة مع حساب فوري للتيار والجهد والحرارة!',
      requiredWires: [],
      defaultState: () => ({
        sbPowerOn: true,
        sbSourceMode: 'dc',
        sbDcV: 9.0,
        sbAcV: 6.0,
        sbAcFreq: 120,
        showVoltageMap: true,
        sbTool: 'resistor',
        sbToolR: 470,
        sbToolC: 1e-5,
        sbToolL: 0.047,
        sbToolLedColor: 'red',
        sbToolWireColor: 0xef4444,
        sbSelectedId: null,
        sbComponents: [],
        dmmPower: true,
        dmmMode: 'dc',
        dmmHold: false,
        scopeXY: false
      }),
      computeSim(s, wired, phaseAnim) {
        const sim = P.solveSandboxCircuit(s.sbComponents || [], {
          powerOn: s.sbPowerOn,
          sourceMode: s.sbSourceMode,
          dcV: s.sbDcV,
          acV: s.sbAcV,
          acFreq: s.sbAcFreq
        });
        s._lastSandboxSim = sim;

        // Oscilloscope Traces (CH1: Source, CH2: PROBE+)
        const N = 160;
        const ch1 = [], ch2 = [];
        if (s.sbPowerOn) {
          if (s.sbSourceMode === 'ac') {
            const f = Math.max(s.sbAcFreq, 1);
            const T = 1 / f;
            const w = 2 * Math.PI * f;
            const span = 2.5 * T;
            const vMag = sim.prbVUsed ? sim.VprobeMag : 0;
            const vPhi = sim.prbVUsed ? P.Cx.arg(sim.VprobeCx) : 0;
            for (let i = 0; i < N; i++) {
              const t = (i / (N - 1)) * span + (phaseAnim || 0) * T;
              ch1.push(s.sbAcV * Math.sin(w * t));
              ch2.push(vMag * Math.sin(w * t + vPhi));
            }
          } else {
            const v2 = sim.prbVUsed ? sim.VprobeDC : 0;
            for (let i = 0; i < N; i++) {
              ch1.push(s.sbDcV);
              ch2.push(v2);
            }
          }
        }
        s._scopeTraces = s.sbPowerOn ? [
          { data: ch1, color: '#f472b6', label: 'CH1: المصدر' },
          { data: ch2, color: '#2dd4bf', label: 'CH2: PROBE+' }
        ] : [];

        // Digital Multimeter Readout
        if (!s.dmmHold) {
          if (s.dmmMode === 'ohm') {
            if (s.sbPowerOn) {
              s.dmmDisplay = 'PWR ON';
              s.dmmUnit = 'Ω!';
            } else {
              const req = sim.prbVUsed ? sim.ReqProbe : sim.ReqSource;
              s.dmmDisplay = isFinite(req) ? fmt(req, 1) : 'OL';
              s.dmmUnit = 'Ω';
            }
          } else if (s.dmmMode === 'ma') {
            s.dmmDisplay = fmt(sim.Isource * 1000, 2);
            s.dmmUnit = 'mA';
          } else if (s.dmmMode === 'ac') {
            const vRms = (sim.prbVUsed ? sim.VprobeMag : (s.sbPowerOn && s.sbSourceMode === 'ac' ? s.sbAcV : 0)) / Math.SQRT2;
            s.dmmDisplay = fmt(vRms, 3);
            s.dmmUnit = 'V~';
          } else {
            const vdc = sim.prbVUsed ? sim.VprobeDC : (s.sbPowerOn && s.sbSourceMode === 'dc' ? s.sbDcV : 0);
            s.dmmDisplay = fmt(vdc, 3);
            s.dmmUnit = 'V';
          }
        }
        return sim;
      },
      metrics: (s, sim) => {
        const reqStr = isFinite(sim.ReqSource) ? fmtEng(sim.ReqSource, 'Ω') : 'مفتوحة (OL)';
        const vPrb = sim.prbVUsed ? `${fmt(s.sbSourceMode === 'ac' ? sim.VprobeMag : sim.VprobeDC, 2)} V` : 'غير موصل';
        const items = [
          { k: 'المقاومة المكافئة Req', v: reqStr, cls: 'warn' },
          { k: 'التيار الكلي I', v: fmtEng(sim.Isource || 0, 'A') },
          { k: 'القدرة الكلية P', v: fmtEng(sim.totalPower || 0, 'W') },
          { k: 'جهد المجس PROBE+', v: vPrb, cls: 'pink' }
        ];
        if (sim.shortCircuit) items.push({ k: 'تنبيه الدائرة', v: '⚡ قصر (SHORT)!', cls: 'warn' });
        else if ((sim.maxHeatRatio || 0) > 1.05) items.push({ k: 'حرارة المقاومات', v: '🔥 حمل زائد!', cls: 'warn' });
        return items;
      },
      missions: [
        {
          id: 'place_r',
          text: 'ركّب مقاومة واحدة وسلكاً على الأقل لإغلاق دائرة كهربائية (I > 0)',
          xp: 40,
          check: (s, w, logs, sim) => (s.sbComponents || []).some(c => c.kind === 'resistor') && (sim.Isource || 0) > 1e-4
        },
        {
          id: 'probe_v',
          text: 'وصّل مجس القياس (PROBE+) بأي عقدة أو قِس Req بالملتيميتر',
          xp: 40,
          check: (s, w, logs, sim) => !!sim.prbVUsed || (s.dmmMode === 'ohm' && !s.sbPowerOn && isFinite(sim.ReqSource))
        },
        {
          id: 'two_res',
          text: 'ابنِ شبكة بمقاومتين أو أكثر (توالي أو توازي أو مجزئ جهد)',
          xp: 50,
          check: (s, w, logs, sim) => (s.sbComponents || []).filter(c => c.kind === 'resistor' || c.kind === 'pot').length >= 2 && (sim.Isource || 0) > 1e-4
        },
        {
          id: 'safe_led',
          text: 'أضئ مصباح LED بأمان باستخدام مقاومة حماية (بدون احتراق!)',
          xp: 60,
          check: (s, w, logs, sim) => Object.values(sim.compResults || {}).some(r => r.ledOn && !r.ledOverload)
        }
      ],
      columns: [
        { key: 'count', label: 'المكونات', fmt: v => String(v) },
        { key: 'Vs', label: 'Vs (V)', fmt: v => fmt(v, 2) },
        { key: 'Req', label: 'Req (Ω)', fmt: v => isFinite(v) ? fmt(v, 1) : 'OL' },
        { key: 'I_mA', label: 'I (mA)', fmt: v => fmt(v, 2) },
        { key: 'Vprb', label: 'V_probe (V)', fmt: v => fmt(v, 3) },
        { key: 'P_mW', label: 'P (mW)', fmt: v => fmt(v, 1) }
      ],
      extractLog: (s, sim) => ({
        count: (s.sbComponents || []).length,
        Vs: s.sbSourceMode === 'ac' ? s.sbAcV : s.sbDcV,
        Req: sim.ReqSource,
        I_mA: (sim.Isource || 0) * 1000,
        Vprb: sim.prbVUsed ? (s.sbSourceMode === 'ac' ? sim.VprobeMag : sim.VprobeDC) : 0,
        P_mW: (sim.totalPower || 0) * 1000
      }),
      renderQuickControls(host, s, update) {
        const tools = [
          { id: 'resistor', label: 'مقاومة', ic: '🪵' },
          { id: 'wire', label: 'سلك', ic: '〰️' },
          { id: 'led', label: 'LED', ic: '💡' },
          { id: 'switch', label: 'مفتاح', ic: '🎚️' },
          { id: 'capacitor', label: 'مكثف', ic: '🔋' },
          { id: 'inductor', label: 'ملف', ic: '🌀' },
          { id: 'pot', label: 'متغيرة', ic: '🎛️' }
        ];
        tools.forEach(t => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'qbtn' + (s.sbTool === t.id ? ' on' : '');
          b.innerHTML = `${t.ic} ${t.label}`;
          b.onclick = () => {
            s.sbTool = t.id;
            window.LabAudio.playClick();
            update(true);
          };
          host.appendChild(b);
        });

        // Sub-selector depending on active tool
        const sep = document.createElement('span');
        sep.className = 'tray-sep';
        host.appendChild(sep);

        if (s.sbTool === 'resistor' || s.sbTool === 'pot') {
          const { bands } = P.resistorColorBands(s.sbToolR);
          const chip = document.createElement('span');
          chip.className = 'res-chip';
          chip.innerHTML = `<span class="res-body">${bands.map(c => `<i style="background:${c}"></i>`).join('')}</span><b>${fmtEng(s.sbToolR, 'Ω')}</b>`;
          host.appendChild(chip);

          [100, 220, 470, 1000, 2200, 4700, 10000].forEach(rVal => {
            const rb = document.createElement('button');
            rb.type = 'button';
            rb.className = 'qbtn mini-val' + (s.sbToolR === rVal ? ' on' : '');
            rb.textContent = fmtEng(rVal, 'Ω');
            rb.onclick = () => { s.sbToolR = rVal; window.LabAudio.playKnob(); update(true); };
            host.appendChild(rb);
          });
        } else if (s.sbTool === 'wire') {
          const wColors = [
            { hex: 0xef4444, css: '#ef4444', name: 'أحمر' },
            { hex: 0x3b82f6, css: '#3b82f6', name: 'أزرق' },
            { hex: 0xf59e0b, css: '#f59e0b', name: 'أصفر' },
            { hex: 0x22c55e, css: '#22c55e', name: 'أخضر' },
            { hex: 0x1e293b, css: '#334155', name: 'أسود' }
          ];
          wColors.forEach(wc => {
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'wcolor-dot' + (s.sbToolWireColor === wc.hex ? ' on' : '');
            dot.style.background = wc.css;
            dot.title = `لون السلك: ${wc.name}`;
            dot.onclick = () => { s.sbToolWireColor = wc.hex; window.LabAudio.playClick(); update(true); };
            host.appendChild(dot);
          });
        } else if (s.sbTool === 'led') {
          [
            { id: 'red', lbl: '🔴 أحمر' },
            { id: 'green', lbl: '🟢 أخضر' },
            { id: 'blue', lbl: '🔵 أزرق' },
            { id: 'yellow', lbl: '🟡 أصفر' }
          ].forEach(lc => {
            const lb = document.createElement('button');
            lb.type = 'button';
            lb.className = 'qbtn mini-val' + (s.sbToolLedColor === lc.id ? ' on' : '');
            lb.textContent = lc.lbl;
            lb.onclick = () => { s.sbToolLedColor = lc.id; window.LabAudio.playClick(); update(true); };
            host.appendChild(lb);
          });
        } else if (s.sbTool === 'capacitor') {
          [1e-6, 1e-5, 1e-4].forEach(cv => {
            const cb = document.createElement('button');
            cb.type = 'button';
            cb.className = 'qbtn mini-val' + (s.sbToolC === cv ? ' on' : '');
            cb.textContent = fmtEng(cv, 'F');
            cb.onclick = () => { s.sbToolC = cv; window.LabAudio.playKnob(); update(true); };
            host.appendChild(cb);
          });
        }
      },
      renderControls(host, s, update) {
        const sim = s._lastSandboxSim || {};
        const comps = s.sbComponents || [];

        // 1. Selected Component Inspector
        const sel = comps.find(c => c.id === s.sbSelectedId);
        if (sel) {
          const r = (sim.compResults || {})[sel.id] || {};
          const ig = makeCtrlGroup(host, `🔍 فحص العنصر المختار (${sel.kind.toUpperCase()})`, `${sel.from.replace('sb_', '')} → ${sel.to.replace('sb_', '')}`);

          const statsHtml = document.createElement('div');
          statsHtml.className = 'exp-result';
          statsHtml.style.marginTop = '0';
          statsHtml.innerHTML = `
            <div>الجهد عبره ΔV = <b class="ltr">${fmt(r.dV || 0, 3)} V</b> &nbsp;|&nbsp; التيار I = <b class="ltr">${fmtEng(r.I || 0, 'A')}</b></div>
            <div>القدرة المبددة P = <b class="ltr">${fmtEng(r.P || 0, 'W')}</b> ${r.heatRatio > 1.05 ? '· <span style="color:#f87171;font-weight:800">🔥 حمل حراري زائد!</span>' : ''}</div>`;
          ig.appendChild(statsHtml);

          if (sel.kind === 'resistor' || sel.kind === 'pot') {
            const info = P.resistorColorBands(sel.value);
            const bandRow = document.createElement('div');
            bandRow.className = 'res-chip';
            bandRow.style.justifyContent = 'space-between';
            bandRow.innerHTML = `<span class="res-body">${info.bands.map(c => `<i style="background:${c}"></i>`).join('')}</span><span>${info.label}</span>`;
            ig.appendChild(bandRow);
            addSlider(ig, 'تغيير قيمة المقاومة', 10, 10000, 10, sel.value, v => fmtEng(v, 'Ω'), v => {
              sel.value = v;
              if (s._onSbStructureChange) s._onSbStructureChange();
              update();
            });
          } else if (sel.kind === 'switch') {
            addSeg(ig, 'حالة المفتاح', [{ value: true, label: 'مغلق (ON)' }, { value: false, label: 'مفتوح (OFF)' }], !!sel.closed, v => {
              sel.closed = v;
              if (s._onSbStructureChange) s._onSbStructureChange();
              update();
            });
          }

          const actRow = document.createElement('div');
          actRow.className = 'seg-row';
          const flipBtn = document.createElement('button');
          flipBtn.type = 'button';
          flipBtn.className = 'seg-btn';
          flipBtn.textContent = '🔄 عكس القطبية';
          flipBtn.onclick = () => {
            const tmp = sel.from; sel.from = sel.to; sel.to = tmp;
            window.LabAudio.playClick();
            if (s._onSbStructureChange) s._onSbStructureChange();
            update(true);
          };
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'seg-btn';
          delBtn.style.color = '#f87171';
          delBtn.textContent = '🗑️ حذف العنصر';
          delBtn.onclick = () => {
            s.sbComponents = comps.filter(x => x.id !== sel.id);
            s.sbSelectedId = null;
            window.LabAudio.playUnplug();
            if (s._onSbStructureChange) s._onSbStructureChange();
            update(true);
          };
          actRow.append(flipBtn, delBtn);
          ig.appendChild(actRow);
        }

        // 2. Power Source & Board Settings
        const g1 = makeCtrlGroup(host, '⚡ مصدر التغذية والإظهار ثلاثي الأبعاد', 'Power & Heatmap');
        addSeg(g1, 'تغذية اللوحة', [{ value: true, label: 'تشغيل ON' }, { value: false, label: 'فصل (لقياس Ω)' }], s.sbPowerOn, v => { s.sbPowerOn = v; update(true); });
        addSeg(g1, 'نوع الإشارة', [{ value: 'dc', label: 'تيار مستمر DC' }, { value: 'ac', label: 'تيار متردد AC' }], s.sbSourceMode, v => { s.sbSourceMode = v; update(true); });
        if (s.sbSourceMode === 'dc') {
          addSlider(g1, 'جهد المصدر DC', 1, 15, 0.5, s.sbDcV, v => `${fmt(v, 1)} V`, v => { s.sbDcV = v; update(); });
        } else {
          addSlider(g1, 'سعة الجهد AC', 1, 12, 0.5, s.sbAcV, v => `${fmt(v, 1)} V`, v => { s.sbAcV = v; update(); });
          addSlider(g1, 'التردد f', 20, 2000, 10, s.sbAcFreq, v => fmtEng(v, 'Hz'), v => { s.sbAcFreq = v; update(); });
        }
        addSeg(g1, 'خريطة الجهد 3D على العقد', [{ value: true, label: 'مُفعّلة' }, { value: false, label: 'مخفية' }], s.showVoltageMap, v => { s.showVoltageMap = v; update(); });

        // 3. Multimeter Mode
        const g2 = makeCtrlGroup(host, '📟 الملتيميتر الرقمي (DMM)', 'Probe / Network');
        addSeg(g2, 'الوضع', [
          { value: 'dc', label: 'V DC' },
          { value: 'ac', label: 'V AC' },
          { value: 'ma', label: 'mA' },
          { value: 'ohm', label: 'Ω (Req)' }
        ], s.dmmMode, v => { s.dmmMode = v; update(); });

        // 4. Ready Starter Circuits & Quick Actions
        const g3 = makeCtrlGroup(host, '🧪 دوائر جاهزة للتجربة أو التفريغ', 'Templates');
        const presets = [
          {
            id: 'led',
            label: '💡 LED + مقاومة',
            build: () => [
              { id: 'c1', kind: 'resistor', from: 'sb_vp1', to: 'sb_n1', value: 470 },
              { id: 'c2', kind: 'led', from: 'sb_n1', to: 'sb_n2', ledColor: 'red' },
              { id: 'c3', kind: 'switch', from: 'sb_n2', to: 'sb_n3', closed: true },
              { id: 'c4', kind: 'wire', from: 'sb_n3', to: 'sb_vn2', color: 0x1e293b },
              { id: 'c5', kind: 'wire', from: 'sb_n1', to: 'sb_prb_v', color: 0xf472b6 }
            ]
          },
          {
            id: 'divider',
            label: '➗ مجزئ الجهد',
            build: () => [
              { id: 'c1', kind: 'resistor', from: 'sb_vp2', to: 'sb_n8', value: 1000 },
              { id: 'c2', kind: 'resistor', from: 'sb_n8', to: 'sb_vn2', value: 2200 },
              { id: 'c3', kind: 'wire', from: 'sb_n8', to: 'sb_prb_v', color: 0xf472b6 }
            ]
          },
          {
            id: 'par',
            label: '🔀 توالي وتوازي',
            build: () => [
              { id: 'c1', kind: 'resistor', from: 'sb_vp1', to: 'sb_n2', value: 470 },
              { id: 'c2', kind: 'resistor', from: 'sb_n2', to: 'sb_n7', value: 1000 },
              { id: 'c3', kind: 'resistor', from: 'sb_n2', to: 'sb_n12', value: 1000 },
              { id: 'c4', kind: 'wire', from: 'sb_n7', to: 'sb_n12', color: 0x3b82f6 },
              { id: 'c5', kind: 'wire', from: 'sb_n12', to: 'sb_vn2', color: 0x1e293b },
              { id: 'c6', kind: 'wire', from: 'sb_n2', to: 'sb_prb_v', color: 0xf472b6 }
            ]
          },
          {
            id: 'bridge',
            label: '⚖️ قنطرة ويتستون',
            build: () => [
              { id: 'c1', kind: 'resistor', from: 'sb_vp2', to: 'sb_n2', value: 1000 },
              { id: 'c2', kind: 'resistor', from: 'sb_vp2', to: 'sb_n4', value: 1000 },
              { id: 'c3', kind: 'resistor', from: 'sb_n2', to: 'sb_vn2', value: 1000 },
              { id: 'c4', kind: 'resistor', from: 'sb_n4', to: 'sb_vn2', value: 2200 },
              { id: 'c5', kind: 'resistor', from: 'sb_n2', to: 'sb_n4', value: 470 },
              { id: 'c6', kind: 'wire', from: 'sb_n2', to: 'sb_prb_v', color: 0xf472b6 },
              { id: 'c7', kind: 'wire', from: 'sb_n4', to: 'sb_prb_ref', color: 0x14b8a6 }
            ]
          }
        ];

        const pGrid = document.createElement('div');
        pGrid.className = 'seg-row';
        presets.forEach(pr => {
          const pb = document.createElement('button');
          pb.type = 'button';
          pb.className = 'seg-btn';
          pb.textContent = pr.label;
          pb.onclick = () => {
            s.sbComponents = pr.build();
            s.sbSelectedId = null;
            window.LabAudio.playPlug();
            if (s._onSbStructureChange) s._onSbStructureChange();
            update(true);
          };
          pGrid.appendChild(pb);
        });
        g3.appendChild(pGrid);

        const clearRow = document.createElement('div');
        clearRow.className = 'seg-row';
        const undoBtn = document.createElement('button');
        undoBtn.type = 'button';
        undoBtn.className = 'seg-btn';
        undoBtn.textContent = '↩️ تراجع عن آخر عنصر';
        undoBtn.onclick = () => {
          if (s.sbComponents.length) {
            s.sbComponents.pop();
            s.sbSelectedId = null;
            window.LabAudio.playUnplug();
            if (s._onSbStructureChange) s._onSbStructureChange();
            update(true);
          }
        };
        const clrBtn = document.createElement('button');
        clrBtn.type = 'button';
        clrBtn.className = 'seg-btn';
        clrBtn.style.color = '#f87171';
        clrBtn.textContent = '🧹 تفريغ اللوحة بالكامل';
        clrBtn.onclick = () => {
          s.sbComponents = [];
          s.sbSelectedId = null;
          window.LabAudio.playUnplug();
          if (s._onSbStructureChange) s._onSbStructureChange();
          update(true);
        };
        clearRow.append(undoBtn, clrBtn);
        g3.appendChild(clearRow);
      },
      renderAnalysis(host, logs, s, sim) {
        const comps = (s.sbComponents || []).filter(c => c.kind !== 'wire');
        if (!comps.length) {
          const tip = document.createElement('div');
          tip.className = 'card-box';
          tip.innerHTML = `<p class="theory-note">👆 اختر <b>مقاومة</b> أو <b>سلك</b> أو <b>LED</b> من الشريط السفلي، ثم اضغط على أي منفذين على اللوحة ثلاثية الأبعاد (مثلاً <b class="ltr">+V1 → N1</b> ثم <b class="ltr">N1 → GND1</b>)!</p>`;
          host.appendChild(tip);
          return;
        }
        const cv = document.createElement('canvas');
        cv.className = 'plot-canvas';
        cv.height = 185;
        host.appendChild(cv);
        const ptsI = comps.map((c, i) => [i + 1, ((sim.compResults || {})[c.id]?.I || 0) * 1000]);
        const ptsP = comps.map((c, i) => [i + 1, ((sim.compResults || {})[c.id]?.P || 0) * 1000]);
        P.renderPlot(cv, [
          { data: ptsI, color: '#2dd4bf', points: true, label: 'I (mA)' },
          { data: ptsP, color: '#fbbf24', points: true, label: 'P (mW)' }
        ], { xlabel: 'ترتيب العنصر (#)', ylabel: 'mA / mW' });
      },
      renderTheory(host) {
        host.innerHTML = `
          <div class="card-box">
            <h4>🎨 كيف تقرأ ألوان المقاومات (4-Band Code)؟</h4>
            <div class="eq-box">R = (D₁D₂) × 10^M ± 5%<br>0:أسود · 1:بني · 2:أحمر · 3:برتقالي · 4:أصفر<br>5:أخضر · 6:أزرق · 7:بنفسجي · 8:رمادي · 9:أبيض</div>
            <p class="theory-note">تُحلّ الدائرة لحظياً باستخدام <b>التحليل العقدي المعدّل (MNA)</b>: مجموع التيارات عند كل عقدة = 0 (قانون كيرشوف للتيار KCL). إذا تجاوزت القدرة المبددة <b>0.25 W</b> ترتفع حرارة المقاومة وتتوهج مع تصاعد دخان تنبيهي!</p>
          </div>`;
      }
    },

    /* ========================================================================
       1. RC LOW / HIGH PASS FILTER
       ======================================================================== */
    {
      id: 'rc',
      num: '01',
      icon: '📡',
      title: 'فلتر RC (منخفض وعالي التمرير)',
      tag: 'RC Filter',
      summary: 'صل مولّد الإشارات 3010 ببورد Photon وصندوق المقاومات، وامسح التردد لاستخراج تردد القطع fc = 1/(2πRC).',
      devices: ['funcGen', 'photon', 'rbox', 'scope', 'multimeter'],
      boardLabel: 'RC FILTER LAB',
      defaultState: () => ({
        filterType: 'low',
        fgPower: true, fgRangeIdx: 2, fgDial: 1.5, f: 150, Vin: 5.0, wave: 'sine',
        rDigits: [1, 0, 0, 0], Rbox: 1000, C: 1e-6,
        dmmPower: true, dmmMode: 'ac', dmmHold: false,
        scopeXY: false
      }),
      requiredWires: [
        { from: 'fg_out', to: 'pb_vin', color: 0xef4444, label: 'مولّد الإشارة → مدخل البورد' },
        { from: 'fg_gnd', to: 'pb_gnd', color: 0x1e293b, label: 'أرضي المولّد → أرضي البورد' },
        { from: 'rbox_a', to: 'pb_vin', color: 0xf59e0b, label: 'صندوق المقاومات → الدائرة' },
        { from: 'rbox_b', to: 'pb_mid', color: 0x3b82f6, label: 'صندوق المقاومات → نقطة الخرج' },
        { from: 'pb_mid', to: 'scope_ch2', color: 0x2dd4bf, label: 'الخرج Vout → راسم الإشارة CH2' },
        { from: 'pb_vin', to: 'scope_ch1', color: 0xf472b6, label: 'الدخل Vin → راسم الإشارة CH1' },
        { from: 'pb_mid', to: 'dmm_v', color: 0xef4444, label: 'الخرج Vout → الملتيميتر VΩ' },
        { from: 'pb_gnd', to: 'dmm_com', color: 0x1e293b, label: 'الأرضي → COM الملتيميتر' }
      ],
      computeSim(s, wired, phaseAnim) {
        const R = Math.max(s.Rbox, 1);
        const fc = 1 / (2 * Math.PI * R * s.C);
        const H = P.rcTransfer(s.f, R, s.C, s.filterType);
        const gain = wired && s.fgPower ? P.Cx.abs(H) : 0;
        const phiRad = P.Cx.arg(H);
        const phiDeg = phiRad * P.DEG;
        const db = 20 * Math.log10(Math.max(gain, 1e-6));
        const vout = s.Vin * gain;
        const voutRms = vout / Math.SQRT2;
        const xc = 1 / (2 * Math.PI * Math.max(s.f, 1) * s.C);

        s._scopeTraces = (wired && s.fgPower) ? buildACTraces(s.f, s.Vin, gain, phiRad, s.wave, phaseAnim) : [];
        if (!s.dmmHold) {
          if (!wired || !s.fgPower) {
            s.dmmDisplay = s.dmmMode === 'ohm' ? fmt(R, 0) : '0.00';
            s.dmmUnit = s.dmmMode === 'ohm' ? 'Ω' : 'V~';
          } else if (s.dmmMode === 'ac') {
            s.dmmDisplay = fmt(voutRms, 3); s.dmmUnit = 'V~';
          } else if (s.dmmMode === 'dc') {
            s.dmmDisplay = '0.00'; s.dmmUnit = 'V';
          } else if (s.dmmMode === 'ohm') {
            s.dmmDisplay = fmt(R, 0); s.dmmUnit = 'Ω';
          } else {
            s.dmmDisplay = fmt((s.Vin / Math.hypot(R, xc)) * 1000 / Math.SQRT2, 2); s.dmmUnit = 'mA';
          }
        }
        return { fc, gain, phiDeg, db, vout, voutRms, xc, R };
      },
      metrics: (s, sim) => [
        { k: 'تردد القطع fc', v: fmtEng(sim.fc, 'Hz'), cls: 'warn' },
        { k: 'التردد الحالي f', v: fmtEng(s.f, 'Hz') },
        { k: 'جهد الخرج Vout', v: `${fmt(sim.vout, 3)} V`, cls: 'pink' },
        { k: 'الربح |H|', v: `${fmt(sim.gain, 3)} (${fmt(sim.db, 1)} dB)` },
        { k: 'فرق الطور φ', v: `${fmt(sim.phiDeg, 1)}°` }
      ],
      missions: [
        { id: 'wire', text: 'وصّل الأسلاك بين المولد وبورد Photon والراسم والملتيميتر', xp: 40, check: (s, wired) => wired },
        { id: 'sweep_lo', text: 'اضبط التردد أسفل تردد القطع (f < 0.4·fc) وسجّل قراءة', xp: 30, check: (s, w, logs, sim) => logs.some(l => l.f < sim.fc * 0.45) },
        { id: 'sweep_fc', text: 'اضبط التردد قرب تردد القطع (|H| ≈ 0.707) وسجّل قراءة', xp: 40, check: (s, w, logs, sim) => logs.some(l => Math.abs(l.f - sim.fc) / sim.fc < 0.25) },
        { id: 'logs5', text: 'سجّل 5 قراءات على الأقل لرسم منحنى Bode', xp: 50, check: (s, w, logs) => logs.length >= 5 }
      ],
      columns: [
        { key: 'f', label: 'f (Hz)', fmt: v => fmt(v, 1) },
        { key: 'vout', label: 'Vout (V)', fmt: v => fmt(v, 3) },
        { key: 'gain', label: '|H|', fmt: v => fmt(v, 3) },
        { key: 'db', label: 'dB', fmt: v => fmt(v, 1) },
        { key: 'phi', label: 'φ (°)', fmt: v => fmt(v, 1) }
      ],
      extractLog: (s, sim) => ({ f: s.f, vout: sim.vout, gain: sim.gain, db: sim.db, phi: sim.phiDeg }),
      autoSweep(s, wired) {
        const R = Math.max(s.Rbox, 1), fc = 1 / (2 * Math.PI * R * s.C);
        return [0.1, 0.25, 0.5, 1, 2, 5, 10].map(m => {
          const f = +(fc * m).toFixed(1);
          const H = P.rcTransfer(f, R, s.C, s.filterType);
          const gain = P.Cx.abs(H);
          return { f, vout: s.Vin * gain, gain, db: 20 * Math.log10(Math.max(gain, 1e-6)), phi: P.Cx.arg(H) * P.DEG };
        });
      },
      renderQuickControls(host, s, update) {
        ['low', 'high'].forEach(t => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'qbtn' + (s.filterType === t ? ' on' : '');
          b.textContent = t === 'low' ? 'Low-Pass (الخرج على C)' : 'High-Pass (الخرج على R)';
          b.onclick = () => { s.filterType = t; window.LabAudio.playClick(); update(); };
          host.appendChild(b);
        });
      },
      renderControls(host, s, update) {
        const g1 = makeCtrlGroup(host, '⚡ مولّد الإشارات BK 3010', 'Source');
        addSeg(g1, 'نوع الفلتر', [{ value: 'low', label: 'Low-Pass' }, { value: 'high', label: 'High-Pass' }], s.filterType, v => { s.filterType = v; update(); });
        addSeg(g1, 'شكل الموجة', [{ value: 'sine', label: 'Sine' }, { value: 'square', label: 'Square' }, { value: 'triangle', label: 'Tri' }], s.wave, v => { s.wave = v; update(); });
        addSlider(g1, 'التردد f', 10, 20000, 5, s.f, v => fmtEng(v, 'Hz'), v => { s.f = v; update(); });
        addSlider(g1, 'سعة الدخل Vin', 0.5, 10, 0.1, s.Vin, v => `${fmt(v, 2)} V`, v => { s.Vin = v; update(); });

        const g2 = makeCtrlGroup(host, '📦 صندوق المقاومات والمكثف', 'R & C');
        addSlider(g2, 'المقاومة R', 100, 10000, 50, s.Rbox, v => `${fmt(v, 0)} Ω`, v => { s.Rbox = v; update(); });
        addSeg(g2, 'قيمة المكثف C', [
          { value: 1e-7, label: '0.1 µF' },
          { value: 4.7e-7, label: '0.47 µF' },
          { value: 1e-6, label: '1 µF' },
          { value: 4.7e-6, label: '4.7 µF' }
        ], s.C, v => { s.C = v; update(); });
      },
      renderAnalysis(host, logs, s, sim) {
        const c1 = document.createElement('canvas'); c1.className = 'plot-canvas'; c1.height = 175;
        const c2 = document.createElement('canvas'); c2.className = 'plot-canvas'; c2.height = 160;
        host.append(c1, c2);
        const fc = sim.fc, fmin = Math.max(fc / 50, 1), fmax = fc * 50;
        const theoDb = [], theoPh = [];
        for (let i = 0; i < 120; i++) {
          const ff = fmin * Math.pow(fmax / fmin, i / 119);
          const H = P.rcTransfer(ff, s.Rbox, s.C, s.filterType);
          theoDb.push([ff, 20 * Math.log10(Math.max(P.Cx.abs(H), 1e-6))]);
          theoPh.push([ff, P.Cx.arg(H) * P.DEG]);
        }
        P.renderPlot(c1, [
          { data: theoDb, color: '#60a5fa', label: 'نظري' },
          { data: logs.map(l => [l.f, l.db]), color: '#fbbf24', onlyPoints: true, r: 5 }
        ], { xlog: true, xlabel: 'f (Hz)', ylabel: 'Gain (dB)', markers: [{ x: fc, y: -3.01, label: 'fc (-3dB)', color: '#fbbf24' }, { x: s.f, y: sim.db, label: 'الآن', color: '#f472b6' }] });
        P.renderPlot(c2, [
          { data: theoPh, color: '#2dd4bf' },
          { data: logs.map(l => [l.f, l.phi]), color: '#f472b6', onlyPoints: true, r: 5 }
        ], { xlog: true, xlabel: 'f (Hz)', ylabel: 'Phase (°)', markers: [{ x: s.f, y: sim.phiDeg, color: '#f472b6' }] });
      },
      renderTheory(host) {
        host.innerHTML = `
          <div class="card-box">
            <h4>📐 معادلات فلتر RC</h4>
            <div class="eq-box">fc = 1 / (2π R C)<br>Low-Pass: H(jω) = 1 / (1 + jωRC)<br>High-Pass: H(jω) = jωRC / (1 + jωRC)</div>
            <p class="theory-note">عند تردد القطع <b>fc</b> تتساوى المفاعلة السعوية <code>Xc = 1/(2πfC)</code> مع المقاومة <code>R</code>، وتهبط سعة الخرج إلى <b>0.707 Vin</b> أي <b>−3 dB</b> بزاوية طور ±45°.</p>
          </div>`;
      }
    },

    /* ========================================================================
       2. RL LOW / HIGH PASS FILTER
       ======================================================================== */
    {
      id: 'rl',
      num: '02',
      icon: '🧲',
      title: 'فلتر RL (منخفض وعالي التمرير)',
      tag: 'RL Filter',
      summary: 'استخدم ملف الحث النحاسي L مع صندوق المقاومات لتبديل الخرج بين R (منخفض) و L (عالي) وإيجاد fc = R/(2πL).',
      devices: ['funcGen', 'photon', 'rbox', 'scope', 'multimeter'],
      boardLabel: 'RL FILTER LAB',
      defaultState: () => ({
        filterType: 'low',
        fgPower: true, fgRangeIdx: 3, fgDial: 1.5, f: 1500, Vin: 5.0, wave: 'sine',
        rDigits: [1, 0, 0, 0], Rbox: 1000, L: 0.1,
        dmmPower: true, dmmMode: 'ac', dmmHold: false, scopeXY: false
      }),
      requiredWires: [
        { from: 'fg_out', to: 'pb_vin', color: 0xef4444, label: 'مولّد الإشارة → مدخل البورد' },
        { from: 'fg_gnd', to: 'pb_gnd', color: 0x1e293b, label: 'أرضي المولّد → أرضي البورد' },
        { from: 'rbox_a', to: 'pb_vin', color: 0xf59e0b, label: 'صندوق المقاومات → الدائرة' },
        { from: 'rbox_b', to: 'pb_mid', color: 0x3b82f6, label: 'صندوق المقاومات → الخرج' },
        { from: 'pb_vin', to: 'scope_ch1', color: 0xf472b6, label: 'Vin → CH1' },
        { from: 'pb_mid', to: 'scope_ch2', color: 0x2dd4bf, label: 'Vout → CH2' },
        { from: 'pb_mid', to: 'dmm_v', color: 0xef4444, label: 'Vout → الملتيميتر' },
        { from: 'pb_gnd', to: 'dmm_com', color: 0x1e293b, label: 'GND → COM' }
      ],
      computeSim(s, wired, phaseAnim) {
        const R = Math.max(s.Rbox, 1);
        const fc = R / (2 * Math.PI * s.L);
        const H = P.rlTransfer(s.f, R, s.L, s.filterType);
        const gain = wired && s.fgPower ? P.Cx.abs(H) : 0;
        const phiRad = P.Cx.arg(H);
        const phiDeg = phiRad * P.DEG;
        const db = 20 * Math.log10(Math.max(gain, 1e-6));
        const vout = s.Vin * gain;
        const xl = 2 * Math.PI * s.f * s.L;
        s._scopeTraces = (wired && s.fgPower) ? buildACTraces(s.f, s.Vin, gain, phiRad, s.wave, phaseAnim) : [];
        if (!s.dmmHold) {
          s.dmmDisplay = (wired && s.fgPower) ? fmt(vout / Math.SQRT2, 3) : '0.00';
          s.dmmUnit = s.dmmMode === 'ohm' ? 'Ω' : 'V~';
          if (s.dmmMode === 'ohm') s.dmmDisplay = fmt(R, 0);
        }
        return { fc, gain, phiDeg, db, vout, xl, R };
      },
      metrics: (s, sim) => [
        { k: 'تردد القطع fc', v: fmtEng(sim.fc, 'Hz'), cls: 'warn' },
        { k: 'المفاعلة XL', v: fmtEng(sim.xl, 'Ω') },
        { k: 'جهد الخرج Vout', v: `${fmt(sim.vout, 3)} V`, cls: 'pink' },
        { k: 'الربح (dB)', v: `${fmt(sim.db, 1)} dB` },
        { k: 'زاوية الطور φ', v: `${fmt(sim.phiDeg, 1)}°` }
      ],
      missions: [
        { id: 'wire', text: 'وصّل الدائرة بالمولد والراسم والملتيميتر', xp: 40, check: (s, wired) => wired },
        { id: 'fc_point', text: 'ابحث عن تردد القطع (XL ≈ R) وسجّل القراءة', xp: 40, check: (s, w, logs, sim) => logs.some(l => Math.abs(l.f - sim.fc) / sim.fc < 0.25) },
        { id: 'toggle', text: 'بدّل وضع الفلتر وسجّل 5 قراءات على الأقل', xp: 50, check: (s, w, logs) => logs.length >= 5 }
      ],
      columns: [
        { key: 'f', label: 'f (Hz)', fmt: v => fmt(v, 1) },
        { key: 'vout', label: 'Vout (V)', fmt: v => fmt(v, 3) },
        { key: 'gain', label: '|H|', fmt: v => fmt(v, 3) },
        { key: 'db', label: 'dB', fmt: v => fmt(v, 1) },
        { key: 'phi', label: 'φ (°)', fmt: v => fmt(v, 1) }
      ],
      extractLog: (s, sim) => ({ f: s.f, vout: sim.vout, gain: sim.gain, db: sim.db, phi: sim.phiDeg }),
      autoSweep(s) {
        const R = Math.max(s.Rbox, 1), fc = R / (2 * Math.PI * s.L);
        return [0.1, 0.25, 0.5, 1, 2, 5, 10].map(m => {
          const f = +(fc * m).toFixed(1);
          const H = P.rlTransfer(f, R, s.L, s.filterType);
          const gain = P.Cx.abs(H);
          return { f, vout: s.Vin * gain, gain, db: 20 * Math.log10(Math.max(gain, 1e-6)), phi: P.Cx.arg(H) * P.DEG };
        });
      },
      renderQuickControls(host, s, update) {
        ['low', 'high'].forEach(t => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'qbtn' + (s.filterType === t ? ' on' : '');
          b.textContent = t === 'low' ? 'Low-Pass (الخرج على R)' : 'High-Pass (الخرج على L)';
          b.onclick = () => { s.filterType = t; window.LabAudio.playClick(); update(); };
          host.appendChild(b);
        });
      },
      renderControls(host, s, update) {
        const g1 = makeCtrlGroup(host, '⚡ مولّد الإشارات 3010', 'Source');
        addSeg(g1, 'نوع الفلتر', [{ value: 'low', label: 'Low-Pass' }, { value: 'high', label: 'High-Pass' }], s.filterType, v => { s.filterType = v; update(); });
        addSlider(g1, 'التردد f', 20, 30000, 20, s.f, v => fmtEng(v, 'Hz'), v => { s.f = v; update(); });
        addSlider(g1, 'سعة الدخل Vin', 0.5, 10, 0.1, s.Vin, v => `${fmt(v, 2)} V`, v => { s.Vin = v; update(); });
        const g2 = makeCtrlGroup(host, '🧲 المقاومة والملف', 'R & L');
        addSlider(g2, 'المقاومة R', 100, 10000, 50, s.Rbox, v => `${fmt(v, 0)} Ω`, v => { s.Rbox = v; update(); });
        addSeg(g2, 'المحاثة L', [
          { value: 0.01, label: '10 mH' }, { value: 0.05, label: '50 mH' },
          { value: 0.1, label: '100 mH' }, { value: 0.5, label: '500 mH' }
        ], s.L, v => { s.L = v; update(); });
      },
      renderAnalysis(host, logs, s, sim) {
        const c1 = document.createElement('canvas'); c1.className = 'plot-canvas'; c1.height = 175;
        const c2 = document.createElement('canvas'); c2.className = 'plot-canvas'; c2.height = 160;
        host.append(c1, c2);
        const fc = sim.fc, fmin = Math.max(fc / 50, 1), fmax = fc * 50;
        const theoDb = [], theoPh = [];
        for (let i = 0; i < 120; i++) {
          const ff = fmin * Math.pow(fmax / fmin, i / 119);
          const H = P.rlTransfer(ff, s.Rbox, s.L, s.filterType);
          theoDb.push([ff, 20 * Math.log10(Math.max(P.Cx.abs(H), 1e-6))]);
          theoPh.push([ff, P.Cx.arg(H) * P.DEG]);
        }
        P.renderPlot(c1, [
          { data: theoDb, color: '#60a5fa' },
          { data: logs.map(l => [l.f, l.db]), color: '#fbbf24', onlyPoints: true, r: 5 }
        ], { xlog: true, xlabel: 'f (Hz)', ylabel: 'Gain (dB)', markers: [{ x: fc, y: -3.01, label: 'fc', color: '#fbbf24' }, { x: s.f, y: sim.db, label: 'الآن', color: '#f472b6' }] });
        P.renderPlot(c2, [
          { data: theoPh, color: '#2dd4bf' },
          { data: logs.map(l => [l.f, l.phi]), color: '#f472b6', onlyPoints: true, r: 5 }
        ], { xlog: true, xlabel: 'f (Hz)', ylabel: 'Phase (°)', markers: [{ x: s.f, y: sim.phiDeg, color: '#f472b6' }] });
      },
      renderTheory(host) {
        host.innerHTML = `<div class="card-box"><h4>📐 معادلات فلتر RL</h4><div class="eq-box">fc = R / (2π L)<br>XL = 2π f L<br>Low-Pass (on R): H = R / (R + jωL)<br>High-Pass (on L): H = jωL / (R + jωL)</div><p class="theory-note">تزداد مفاعلة الملف طردياً مع التردد؛ لذلك يمنع الترددات العالية إذا أخذنا الخرج على المقاومة (Low-Pass) ويمررها إذا أخذنا الخرج على الملف (High-Pass).</p></div>`;
      }
    },

    /* ========================================================================
       3. RLC SERIES RESONANCE
       ======================================================================== */
    {
      id: 'rlc-series',
      num: '03',
      icon: '🔗',
      title: 'دائرة RLC على التوالي (الرنين)',
      tag: 'RLC Series',
      summary: 'اضبط التردد على مولّد الإشارات حتى تصل بالتيار إلى قمة الرنين عند f₀ = 1/(2π√LC) واحسب معامل الجودة Q وعرض النطاق.',
      devices: ['funcGen', 'photon', 'rbox', 'scope', 'multimeter'],
      boardLabel: 'RLC SERIES RESONANCE',
      defaultState: () => ({
        fgPower: true, fgRangeIdx: 3, fgDial: 1.0, f: 1000, Vin: 5.0, wave: 'sine',
        rDigits: [0, 1, 0, 0], Rbox: 100, L: 0.01, C: 1e-6,
        dmmPower: true, dmmMode: 'ma', dmmHold: false, scopeXY: false
      }),
      requiredWires: [
        { from: 'fg_out', to: 'pb_vin', color: 0xef4444, label: 'مولّد الإشارة → مدخل البورد' },
        { from: 'fg_gnd', to: 'pb_gnd', color: 0x1e293b, label: 'أرضي المولّد → أرضي البورد' },
        { from: 'rbox_a', to: 'pb_vin', color: 0xf59e0b, label: 'صندوق المقاومات → الدائرة' },
        { from: 'rbox_b', to: 'pb_mid', color: 0x3b82f6, label: 'صندوق المقاومات → نقطة القياس' },
        { from: 'pb_mid', to: 'dmm_ma', color: 0xef4444, label: 'نقطة التيار → الملتيميتر mA' },
        { from: 'pb_gnd', to: 'dmm_com', color: 0x1e293b, label: 'الأرضي → COM' },
        { from: 'pb_vin', to: 'scope_ch1', color: 0xf472b6, label: 'Vin → CH1' },
        { from: 'pb_mid', to: 'scope_ch2', color: 0x2dd4bf, label: 'VR (تتبع التيار) → CH2' }
      ],
      computeSim(s, wired, phaseAnim) {
        const R = Math.max(s.Rbox, 10);
        const sol = P.rlcSeriesSolve(R, s.L, s.C, s.f, s.Vin);
        const I_mA = (wired && s.fgPower) ? sol.I * 1000 : 0;
        const gainR = (wired && s.fgPower) ? (R / sol.Zmag) : 0;
        s._scopeTraces = (wired && s.fgPower) ? buildACTraces(s.f, s.Vin, gainR, -sol.phiRad, s.wave, phaseAnim) : [];
        if (!s.dmmHold) {
          s.dmmDisplay = fmt(I_mA / Math.SQRT2, 2);
          s.dmmUnit = 'mA~';
        }
        return { ...sol, I_mA, R };
      },
      metrics: (s, sim) => [
        { k: 'تردد الرنين f₀', v: fmtEng(sim.f0, 'Hz'), cls: 'warn' },
        { k: 'التيار I', v: `${fmt(sim.I_mA, 2)} mA`, cls: 'pink' },
        { k: 'الممانعة |Z|', v: fmtEng(sim.Zmag, 'Ω') },
        { k: 'معامل الجودة Q', v: fmt(sim.Q, 2) },
        { k: 'عرض النطاق BW', v: fmtEng(sim.BW, 'Hz') }
      ],
      missions: [
        { id: 'wire', text: 'وصّل الدائرة المتوالية بالمولد والملتيميتر (mA)', xp: 40, check: (s, wired) => wired },
        { id: 'peak', text: 'ابحث عن قمة الرنين (|f − f₀| < 15%) وسجّل قراءة', xp: 50, check: (s, w, logs, sim) => logs.some(l => Math.abs(l.f - sim.f0) / sim.f0 < 0.15) },
        { id: 'curve', text: 'سجّل 6 نقاط حول تردد الرنين لرسم المنحنى', xp: 50, check: (s, w, logs) => logs.length >= 6 }
      ],
      columns: [
        { key: 'f', label: 'f (Hz)', fmt: v => fmt(v, 1) },
        { key: 'I_mA', label: 'I (mA)', fmt: v => fmt(v, 2) },
        { key: 'Z', label: '|Z| (Ω)', fmt: v => fmt(v, 1) },
        { key: 'phi', label: 'φ (°)', fmt: v => fmt(v, 1) }
      ],
      extractLog: (s, sim) => ({ f: s.f, I_mA: sim.I_mA, Z: sim.Zmag, phi: sim.phiDeg }),
      autoSweep(s) {
        const R = Math.max(s.Rbox, 10);
        const f0 = 1 / (2 * Math.PI * Math.sqrt(s.L * s.C));
        return [0.3, 0.5, 0.75, 0.9, 1.0, 1.1, 1.35, 2.0, 3.0].map(m => {
          const f = +(f0 * m).toFixed(1);
          const sol = P.rlcSeriesSolve(R, s.L, s.C, f, s.Vin);
          return { f, I_mA: sol.I * 1000, Z: sol.Zmag, phi: sol.phiDeg };
        });
      },
      renderControls(host, s, update) {
        const g1 = makeCtrlGroup(host, '⚡ التردد والدخل', 'AC Sweep');
        addSlider(g1, 'التردد f', 100, 10000, 10, s.f, v => fmtEng(v, 'Hz'), v => { s.f = v; update(); });
        addSlider(g1, 'جهد الدخل Vin', 1, 10, 0.2, s.Vin, v => `${fmt(v, 1)} V`, v => { s.Vin = v; update(); });
        const g2 = makeCtrlGroup(host, '🔗 عناصر RLC', 'R · L · C');
        addSlider(g2, 'المقاومة R', 20, 1000, 10, s.Rbox, v => `${fmt(v, 0)} Ω`, v => { s.Rbox = v; update(); });
        addSeg(g2, 'الملف L', [{ value: 0.005, label: '5 mH' }, { value: 0.01, label: '10 mH' }, { value: 0.05, label: '50 mH' }], s.L, v => { s.L = v; update(); });
        addSeg(g2, 'المكثف C', [{ value: 1e-7, label: '0.1 µF' }, { value: 1e-6, label: '1 µF' }, { value: 4.7e-6, label: '4.7 µF' }], s.C, v => { s.C = v; update(); });
      },
      renderAnalysis(host, logs, s, sim) {
        const c1 = document.createElement('canvas'); c1.className = 'plot-canvas'; c1.height = 185;
        const c2 = document.createElement('canvas'); c2.className = 'plot-canvas'; c2.height = 155;
        host.append(c1, c2);
        const f0 = sim.f0, fmin = f0 / 8, fmax = f0 * 8;
        const curve = [];
        for (let i = 0; i < 140; i++) {
          const ff = fmin * Math.pow(fmax / fmin, i / 139);
          const sol = P.rlcSeriesSolve(sim.R, s.L, s.C, ff, s.Vin);
          curve.push([ff, sol.I * 1000]);
        }
        P.renderPlot(c1, [
          { data: curve, color: '#2dd4bf' },
          { data: logs.map(l => [l.f, l.I_mA]), color: '#fbbf24', onlyPoints: true, r: 5 }
        ], { xlog: true, xlabel: 'f (Hz)', ylabel: 'I (mA)', markers: [{ x: f0, y: (s.Vin / sim.R) * 1000, label: 'f₀ (Max I)', color: '#fbbf24' }, { x: s.f, y: sim.I_mA, label: 'الآن', color: '#f472b6' }] });

        // Step response
        const alpha = sim.R / (2 * s.L);
        const tEnd = Math.max(6 / (alpha || 1), 8 / f0);
        const stepPts = P.simulateSeriesStep(sim.R, s.L, s.C, s.Vin, tEnd, 200);
        P.renderPlot(c2, [{ data: stepPts, color: '#f472b6' }], { xlabel: 't (s) Step Response', ylabel: 'Vc (V)' });
      },
      renderTheory(host) {
        host.innerHTML = `<div class="card-box"><h4>📐 رنين التوالي</h4><div class="eq-box">Z = R + j(ωL − 1/ωC)<br>f₀ = 1 / (2π√(LC))<br>Q = ω₀L / R &nbsp;|&nbsp; BW = f₀ / Q</div><p class="theory-note">عند الرنين يتساوى <b>XL = XC</b> فتلغي المفاعلتان بعضهما، وتصبح الممانعة أقل ما يمكن <b>|Z| = R</b>، فيبلغ التيار أقصاه بزاوية طور صفر.</p></div>`;
      }
    },

    /* ========================================================================
       4. RLC PARALLEL ANTI-RESONANCE
       ======================================================================== */
    {
      id: 'rlc-parallel',
      num: '04',
      icon: '🔀',
      title: 'دائرة RLC على التوازي (ضد الرنين)',
      tag: 'RLC Parallel',
      summary: 'لاحظ انخفاض التيار الكلي لأدنى قيمة وارتفاع الممانعة |Z| لأقصى قيمة عند تردد الرنين التوازى f₀.',
      devices: ['funcGen', 'photon', 'rbox', 'scope', 'multimeter'],
      boardLabel: 'RLC PARALLEL TANK',
      defaultState: () => ({
        fgPower: true, fgRangeIdx: 3, fgDial: 1.5, f: 1590, Vin: 5.0, wave: 'sine',
        rDigits: [1, 0, 0, 0], Rbox: 1000, L: 0.01, C: 1e-6,
        dmmPower: true, dmmMode: 'ma', dmmHold: false, scopeXY: false
      }),
      requiredWires: [
        { from: 'fg_out', to: 'pb_vin', color: 0xef4444, label: 'مولّد الإشارة → فرع التوازي' },
        { from: 'fg_gnd', to: 'pb_gnd', color: 0x1e293b, label: 'أرضي المولّد → الأرضي' },
        { from: 'rbox_a', to: 'pb_vin', color: 0xf59e0b, label: 'R التوازي → الطرف الموجب' },
        { from: 'rbox_b', to: 'pb_gnd', color: 0x3b82f6, label: 'R التوازي → الأرضي' },
        { from: 'pb_vin', to: 'dmm_ma', color: 0xef4444, label: 'التيار الكلي → الملتيميتر mA' },
        { from: 'pb_gnd', to: 'dmm_com', color: 0x1e293b, label: 'الأرضي → COM' },
        { from: 'pb_vin', to: 'scope_ch1', color: 0xf472b6, label: 'Vin → CH1' },
        { from: 'pb_mid', to: 'scope_ch2', color: 0x2dd4bf, label: 'تيار الخزان → CH2' }
      ],
      computeSim(s, wired, phaseAnim) {
        const R = Math.max(s.Rbox, 50);
        const sol = P.rlcParallelSolve(R, s.L, s.C, s.f, s.Vin);
        const I_mA = (wired && s.fgPower) ? sol.I * 1000 : 0;
        const ratio = (wired && s.fgPower) ? Math.min(1.5, sol.Zmag / R) : 0;
        s._scopeTraces = (wired && s.fgPower) ? buildACTraces(s.f, s.Vin, ratio, -sol.phiDeg / P.DEG, s.wave, phaseAnim) : [];
        if (!s.dmmHold) {
          s.dmmDisplay = fmt(I_mA / Math.SQRT2, 2);
          s.dmmUnit = 'mA~';
        }
        return { ...sol, I_mA, R };
      },
      metrics: (s, sim) => [
        { k: 'تردد الرنين f₀', v: fmtEng(sim.f0, 'Hz'), cls: 'warn' },
        { k: 'الممانعة |Z|', v: fmtEng(sim.Zmag, 'Ω'), cls: 'pink' },
        { k: 'التيار الكلي I', v: `${fmt(sim.I_mA, 2)} mA` },
        { k: 'معامل الجودة Q', v: fmt(sim.Q, 2) },
        { k: 'عرض النطاق BW', v: fmtEng(sim.BW, 'Hz') }
      ],
      missions: [
        { id: 'wire', text: 'وصّل دائرة التوازي بالمولد وأجهزة القياس', xp: 40, check: (s, wired) => wired },
        { id: 'dip', text: 'اعثر على قاع التيار (قمة |Z| عند f₀) وسجّل قراءة', xp: 50, check: (s, w, logs, sim) => logs.some(l => Math.abs(l.f - sim.f0) / sim.f0 < 0.15) },
        { id: 'logs5', text: 'سجّل 5 قراءات لرسم منحنى |Z| مقابل التردد', xp: 50, check: (s, w, logs) => logs.length >= 5 }
      ],
      columns: [
        { key: 'f', label: 'f (Hz)', fmt: v => fmt(v, 1) },
        { key: 'I_mA', label: 'I (mA)', fmt: v => fmt(v, 2) },
        { key: 'Z', label: '|Z| (Ω)', fmt: v => fmt(v, 1) }
      ],
      extractLog: (s, sim) => ({ f: s.f, I_mA: sim.I_mA, Z: sim.Zmag }),
      autoSweep(s) {
        const R = Math.max(s.Rbox, 50);
        const f0 = 1 / (2 * Math.PI * Math.sqrt(s.L * s.C));
        return [0.25, 0.5, 0.75, 0.9, 1.0, 1.15, 1.5, 2.5, 4.0].map(m => {
          const f = +(f0 * m).toFixed(1);
          const sol = P.rlcParallelSolve(R, s.L, s.C, f, s.Vin);
          return { f, I_mA: sol.I * 1000, Z: sol.Zmag };
        });
      },
      renderControls(host, s, update) {
        const g1 = makeCtrlGroup(host, '⚡ التردد والمصدر', 'AC');
        addSlider(g1, 'التردد f', 100, 10000, 10, s.f, v => fmtEng(v, 'Hz'), v => { s.f = v; update(); });
        addSlider(g1, 'جهد المصدر Vin', 1, 10, 0.2, s.Vin, v => `${fmt(v, 1)} V`, v => { s.Vin = v; update(); });
        const g2 = makeCtrlGroup(host, '🔀 عناصر التوازي', 'R || L || C');
        addSlider(g2, 'المقاومة R', 100, 5000, 50, s.Rbox, v => `${fmt(v, 0)} Ω`, v => { s.Rbox = v; update(); });
        addSeg(g2, 'الملف L', [{ value: 0.005, label: '5 mH' }, { value: 0.01, label: '10 mH' }, { value: 0.05, label: '50 mH' }], s.L, v => { s.L = v; update(); });
        addSeg(g2, 'المكثف C', [{ value: 1e-7, label: '0.1 µF' }, { value: 1e-6, label: '1 µF' }, { value: 4.7e-6, label: '4.7 µF' }], s.C, v => { s.C = v; update(); });
      },
      renderAnalysis(host, logs, s, sim) {
        const c1 = document.createElement('canvas'); c1.className = 'plot-canvas'; c1.height = 190;
        const c2 = document.createElement('canvas'); c2.className = 'plot-canvas'; c2.height = 160;
        host.append(c1, c2);
        const f0 = sim.f0, fmin = f0 / 8, fmax = f0 * 8;
        const zCurve = [], iCurve = [];
        for (let i = 0; i < 140; i++) {
          const ff = fmin * Math.pow(fmax / fmin, i / 139);
          const sol = P.rlcParallelSolve(sim.R, s.L, s.C, ff, s.Vin);
          zCurve.push([ff, sol.Zmag]);
          iCurve.push([ff, sol.I * 1000]);
        }
        P.renderPlot(c1, [
          { data: zCurve, color: '#2dd4bf' },
          { data: logs.map(l => [l.f, l.Z]), color: '#fbbf24', onlyPoints: true, r: 5 }
        ], { xlog: true, xlabel: 'f (Hz)', ylabel: '|Z| (Ω)', markers: [{ x: f0, y: sim.R, label: 'f₀ (Max Z)', color: '#fbbf24' }, { x: s.f, y: sim.Zmag, label: 'الآن', color: '#f472b6' }] });
        P.renderPlot(c2, [
          { data: iCurve, color: '#f472b6' },
          { data: logs.map(l => [l.f, l.I_mA]), color: '#fbbf24', onlyPoints: true, r: 5 }
        ], { xlog: true, xlabel: 'f (Hz)', ylabel: 'I (mA)', markers: [{ x: s.f, y: sim.I_mA, color: '#fbbf24' }] });
      },
      renderTheory(host) {
        host.innerHTML = `<div class="card-box"><h4>📐 رنين التوازي (Tank Circuit)</h4><div class="eq-box">Y = 1/R + j(ωC − 1/ωL)<br>f₀ = 1 / (2π√(LC))<br>Q = R√(C/L) &nbsp;|&nbsp; BW = 1 / (2πRC)</div><p class="theory-note">عند الرنين يتعاكس تيار المكثف وتيار الملف فيلغيان بعضهما في الخط الرئيسي، وتصل الممانعة الكلية إلى أقصاها <b>|Z| = R</b>.</p></div>`;
      }
    },

    /* ========================================================================
       5. MAXIMUM POWER TRANSFER
       ======================================================================== */
    {
      id: 'max-power',
      num: '05',
      icon: '⚡',
      title: 'نظرية نقل أقصى قدرة (Max Power Transfer)',
      tag: 'RL = Rs',
      summary: 'استخدم مصدر التغذية VIZ WP-704A مع صندوق المقاومات Photon كحمل متغير RL وشاهد توهج مصباح الحمل عند تطابق RL = Rs.',
      devices: ['viz', 'photon', 'rbox', 'multimeter'],
      boardLabel: 'MAX POWER TRANSFER',
      defaultState: () => ({
        vizOn: true, Vs: 12, vizMax: 24, vizShowMa: false, vizMa: 0,
        Rs: 200, rDigits: [0, 2, 0, 0], Rbox: 200,
        dmmPower: true, dmmMode: 'dc', dmmHold: false
      }),
      requiredWires: [
        { from: 'viz_pos', to: 'pb_vin', color: 0xef4444, label: 'موجب VIZ → مدخل Rs' },
        { from: 'viz_neg', to: 'pb_gnd', color: 0x111827, label: 'سالب VIZ → الأرضي' },
        { from: 'pb_mid', to: 'rbox_a', color: 0xf59e0b, label: 'خرج Rs → صندوق الحمل RL' },
        { from: 'rbox_b', to: 'pb_gnd', color: 0x111827, label: 'طرف الحمل → الأرضي' },
        { from: 'rbox_a', to: 'dmm_v', color: 0xef4444, label: 'طرف الحمل → الملتيميتر VΩ' },
        { from: 'rbox_b', to: 'dmm_com', color: 0x1e293b, label: 'الأرضي → COM' }
      ],
      computeSim(s, wired) {
        const RL = Math.max(s.Rbox, 1);
        const sol = P.maxPowerSolve(s.vizOn && wired ? s.Vs : 0, s.Rs, RL);
        s.vizMa = sol.I * 1000;
        const glow = wired && s.vizOn ? Math.min(3.0, (sol.PL / Math.max(P.maxPowerSolve(s.Vs, s.Rs, s.Rs).Pmax, 1e-6)) * 2.5) : 0;
        s._loadGlow = glow;
        if (!s.dmmHold) {
          if (s.dmmMode === 'ma') { s.dmmDisplay = fmt(sol.I * 1000, 2); s.dmmUnit = 'mA'; }
          else if (s.dmmMode === 'ohm') { s.dmmDisplay = fmt(RL, 0); s.dmmUnit = 'Ω'; }
          else { s.dmmDisplay = fmt(sol.VL, 3); s.dmmUnit = 'V'; }
        }
        return { ...sol, RL, PmaxTheo: (s.Vs * s.Vs) / (4 * s.Rs) };
      },
      metrics: (s, sim) => [
        { k: 'مقاومة الحمل RL', v: `${fmt(sim.RL, 0)} Ω`, cls: 'warn' },
        { k: 'قدرة الحمل PL', v: `${fmt(sim.PL * 1000, 2)} mW`, cls: 'pink' },
        { k: 'أقصى قدرة Pmax', v: `${fmt(sim.PmaxTheo * 1000, 2)} mW` },
        { k: 'الكفاءة η', v: `${fmt(sim.eta * 100, 1)}%` },
        { k: 'جهد الحمل VL', v: `${fmt(sim.VL, 2)} V` }
      ],
      missions: [
        { id: 'wire', text: 'وصّل مصدر VIZ ببورد Rs وصندوق المقاومات RL والملتيميتر', xp: 40, check: (s, wired) => wired },
        { id: 'match', text: 'اضبط صندوق المقاومات لتتطابق RL مع Rs (كفاءة ≈ 50%) وسجّل القراءة', xp: 50, check: (s, w, logs) => logs.some(l => Math.abs(l.RL - s.Rs) <= Math.max(15, s.Rs * 0.08)) },
        { id: 'curve', text: 'سجّل 6 قيم مختلفة للحمل RL (أقل وأكبر من Rs) لرسم منحنى القدرة', xp: 50, check: (s, w, logs) => logs.length >= 6 }
      ],
      columns: [
        { key: 'RL', label: 'RL (Ω)', fmt: v => fmt(v, 0) },
        { key: 'VL', label: 'VL (V)', fmt: v => fmt(v, 2) },
        { key: 'I_mA', label: 'I (mA)', fmt: v => fmt(v, 2) },
        { key: 'PL_mW', label: 'PL (mW)', fmt: v => fmt(v, 2) },
        { key: 'eta', label: 'η (%)', fmt: v => fmt(v, 1) }
      ],
      extractLog: (s, sim) => ({ RL: sim.RL, VL: sim.VL, I_mA: sim.I * 1000, PL_mW: sim.PL * 1000, eta: sim.eta * 100 }),
      autoSweep(s) {
        return [20, 50, 100, 150, 200, 300, 500, 800, 1200].map(rl => {
          const sol = P.maxPowerSolve(s.Vs, s.Rs, rl);
          return { RL: rl, VL: sol.VL, I_mA: sol.I * 1000, PL_mW: sol.PL * 1000, eta: sol.eta * 100 };
        });
      },
      renderControls(host, s, update) {
        const g1 = makeCtrlGroup(host, '🔋 مصدر التغذية VIZ WP-704A', 'Thevenin Source');
        addSlider(g1, 'جهد المصدر Vs', 2, 24, 0.5, s.Vs, v => `${fmt(v, 1)} V`, v => { s.Vs = v; update(); });
        addSeg(g1, 'مقاومة المصدر Rs', [{ value: 100, label: '100 Ω' }, { value: 200, label: '200 Ω' }, { value: 470, label: '470 Ω' }], s.Rs, v => { s.Rs = v; update(); });
        const g2 = makeCtrlGroup(host, '📦 مقاومة الحمل RL (صندوق Photon)', 'Load');
        addSlider(g2, 'مقاومة الحمل RL', 10, 1500, 10, s.Rbox, v => `${fmt(v, 0)} Ω`, v => {
          s.Rbox = v;
          const n = Math.round(v);
          s.rDigits = [Math.floor(n / 1000) % 10, Math.floor(n / 100) % 10, Math.floor(n / 10) % 10, n % 10];
          update();
        });
      },
      renderAnalysis(host, logs, s, sim) {
        const c1 = document.createElement('canvas'); c1.className = 'plot-canvas'; c1.height = 200;
        host.appendChild(c1);
        const rmax = Math.max(s.Rs * 5, sim.RL * 1.2, 600);
        const curve = [], eff = [];
        for (let i = 1; i <= 120; i++) {
          const r = (rmax * i) / 120;
          const sol = P.maxPowerSolve(s.Vs, s.Rs, r);
          curve.push([r, sol.PL * 1000]);
          eff.push([r, sol.eta * 100]);
        }
        P.renderPlot(c1, [
          { data: curve, color: '#2dd4bf' },
          { data: logs.map(l => [l.RL, l.PL_mW]), color: '#fbbf24', onlyPoints: true, r: 5 }
        ], { xlabel: 'RL (Ω)', ylabel: 'PL (mW)', markers: [{ x: s.Rs, y: sim.PmaxTheo * 1000, label: 'Pmax (RL=Rs)', color: '#fbbf24' }, { x: sim.RL, y: sim.PL * 1000, label: 'الآن', color: '#f472b6' }] });
      },
      renderTheory(host) {
        host.innerHTML = `<div class="card-box"><h4>📐 نظرية نقل أقصى قدرة</h4><div class="eq-box">I = Vs / (Rs + RL)<br>PL = I²·RL = Vs²·RL / (Rs + RL)²<br>Pmax عند RL = Rs → Pmax = Vs² / (4Rs) , η = 50%</div><p class="theory-note">لاحظ أن كفاءة النقل عند أقصى قدرة هي 50% فقط لأن نصف القدرة يُستهلَك في المقاومة الداخلية Rs والنصف الآخر في الحمل RL.</p></div>`;
      }
    },

    /* ========================================================================
       6. ENERGY GAP OF SEMICONDUCTORS
       ======================================================================== */
    {
      id: 'energy-gap',
      num: '06',
      icon: '🔥',
      title: 'فجوة الطاقة لأشباه الموصلات (Energy Gap)',
      tag: 'Arrhenius · Eg',
      summary: 'سخّن عينة شبه الموصل داخل الفرن الحراري، وقس تغير التيار I مع درجة الحرارة T لاستخراج فجوة الطاقة Eg من ميل أرهينيوس.',
      devices: ['viz', 'energyGap', 'multimeter'],
      defaultState: () => ({
        vizOn: true, Vs: 5.0, vizMax: 15, vizShowMa: true, vizMa: 0,
        semiMat: 'Ge', T: 310, heaterOn: true,
        dmmPower: true, dmmMode: 'ma', dmmHold: false
      }),
      requiredWires: [
        { from: 'viz_pos', to: 'eg_pos', color: 0xef4444, label: 'موجب VIZ → عينة شبه الموصل (+)' },
        { from: 'eg_neg', to: 'dmm_ma', color: 0xf59e0b, label: 'خرج العينة → الملتيميتر mA' },
        { from: 'dmm_com', to: 'viz_neg', color: 0x111827, label: 'COM الملتيميتر → سالب VIZ' }
      ],
      computeSim(s, wired) {
        const res = P.energyGapSolve(s.semiMat, s.T, (wired && s.vizOn) ? s.Vs : 0);
        const I_mA = (wired && s.vizOn) ? res.I_mA : 0;
        s.vizMa = I_mA;
        if (!s.dmmHold) {
          s.dmmDisplay = I_mA < 0.01 ? fmt(I_mA * 1000, 2) : fmt(I_mA, 3);
          s.dmmUnit = I_mA < 0.01 ? 'µA' : 'mA';
        }
        return { ...res, I_mA };
      },
      metrics: (s, sim) => [
        { k: 'درجة الحرارة T', v: `${Math.round(s.T)} K (${Math.round(s.T - 273.15)}°C)`, cls: 'warn' },
        { k: 'التيار المقاس I', v: `${fmt(sim.I_mA, 3)} mA`, cls: 'pink' },
        { k: '1000 / T', v: `${fmt(sim.invT1000, 3)} K⁻¹` },
        { k: 'ln(I)', v: isFinite(sim.lnI) && sim.I_mA > 0 ? fmt(sim.lnI, 3) : '—' },
        { k: 'Eg النظرية', v: `${sim.material.Eg} eV` }
      ],
      missions: [
        { id: 'wire', text: 'وصّل مصدر الجهد بعينة الفرن الحراري والملتيميتر', xp: 40, check: (s, wired) => wired },
        { id: 'heat', text: 'ارفع حرارة الفرن فوق 370 K وسجّل القراءة', xp: 40, check: (s, w, logs) => logs.some(l => l.T >= 370) },
        { id: 'fit', text: 'سجّل 5 درجات حرارة مختلفة لحساب فجوة الطاقة Eg تجريبياً', xp: 60, check: (s, w, logs) => logs.length >= 5 }
      ],
      columns: [
        { key: 'T', label: 'T (K)', fmt: v => fmt(v, 0) },
        { key: 'invT1000', label: '1000/T', fmt: v => fmt(v, 3) },
        { key: 'I_mA', label: 'I (mA)', fmt: v => fmt(v, 3) },
        { key: 'lnI', label: 'ln(I)', fmt: v => fmt(v, 3) }
      ],
      extractLog: (s, sim) => ({ T: Math.round(s.T), invT1000: sim.invT1000, I_mA: sim.I_mA, lnI: Math.log(Math.max(sim.I_mA, 1e-12)) }),
      autoSweep(s) {
        return [300, 325, 350, 375, 400, 425, 450].map(T => {
          const r = P.energyGapSolve(s.semiMat, T, s.Vs);
          return { T, invT1000: r.invT1000, I_mA: r.I_mA, lnI: r.lnI };
        });
      },
      renderQuickControls(host, s, update) {
        Object.entries(P.SEMICONDUCTORS).forEach(([k, m]) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'qbtn' + (s.semiMat === k ? ' on' : '');
          b.textContent = m.name;
          b.onclick = () => { s.semiMat = k; window.LabAudio.playClick(); update(); };
          host.appendChild(b);
        });
      },
      renderControls(host, s, update) {
        const g1 = makeCtrlGroup(host, '🔥 الفرن الحراري والعينة', 'Thermal Chamber');
        addSeg(g1, 'مادة شبه الموصل', Object.entries(P.SEMICONDUCTORS).map(([k, v]) => ({ value: k, label: k })), s.semiMat, v => { s.semiMat = v; update(); });
        addSlider(g1, 'درجة الحرارة T', 295, 480, 1, s.T, v => `${Math.round(v)} K (${Math.round(v - 273.15)}°C)`, v => { s.T = v; update(); });
        addSlider(g1, 'جهد الانحياز V', 1, 12, 0.5, s.Vs, v => `${fmt(v, 1)} V`, v => { s.Vs = v; update(); });
      },
      renderAnalysis(host, logs, s, sim, resultEl) {
        const c1 = document.createElement('canvas'); c1.className = 'plot-canvas'; c1.height = 195;
        host.appendChild(c1);
        const theo = [];
        for (let T = 295; T <= 480; T += 5) {
          const r = P.energyGapSolve(s.semiMat, T, s.Vs);
          theo.push([r.invT1000, r.lnI]);
        }
        const pts = logs.map(l => [l.invT1000, l.lnI]);
        const fit = P.fitArrheniusEg(logs);
        const series = [{ data: theo, color: '#60a5fa' }, { data: pts, color: '#fbbf24', onlyPoints: true, r: 5 }];
        if (fit && logs.length >= 2) {
          const xs = logs.map(l => l.invT1000);
          const x1 = Math.min(...xs), x2 = Math.max(...xs);
          series.push({ data: [[x1, fit.slope * x1 + fit.intercept], [x2, fit.slope * x2 + fit.intercept]], color: '#2dd4bf', dash: [4, 4] });
          if (resultEl) {
            resultEl.innerHTML = `✅ <b>فجوة الطاقة المحسوبة تجريبياً:</b> <span class="ltr">${fmt(fit.Eg_exp, 3)} eV</span> (المادة ${s.semiMat}: القيمة المرجعية <span class="ltr">${sim.material.Eg} eV</span>)`;
          }
        } else if (resultEl) {
          resultEl.textContent = 'سجّل قراءتين على الأقل عند درجات حرارة مختلفة لحساب Eg من ميل المستقيم.';
        }
        P.renderPlot(c1, series, { xlabel: '1000 / T (K⁻¹)', ylabel: 'ln(I)', markers: [{ x: sim.invT1000, y: sim.lnI, label: 'الآن', color: '#f472b6' }] });
      },
      renderTheory(host) {
        host.innerHTML = `<div class="card-box"><h4>📐 معادلة أرهينيوس لفجوة الطاقة</h4><div class="eq-box">I(T) ∝ exp(−Eg / 2kB·T)<br>ln(I) = C − (Eg / 2000·kB) · (1000/T)<br>Eg = −2 · kB · 1000 · Slope</div><p class="theory-note">كلما ارتفعت الحرارة تنكسر روابط تساهمية أكثر وتتحرر أزواج إلكترون-فجوة عبر الفجوة Eg، فتزداد التوصيلية والتيار أسياً.</p></div>`;
      }
    },

    /* ========================================================================
       7. LOGIC GATES TRAINER
       ======================================================================== */
    {
      id: 'logic',
      num: '07',
      icon: '🔘',
      title: 'البوابات المنطقية (Logic Gates)',
      tag: 'Digital 74xx',
      summary: 'اقلب مفاتيح الدخل A و B مباشرة على بورد البوابات ثلاثي الأبعاد، راقب إضاءة الـ LED، وأكمل جدول الحقيقة تفاعلياً.',
      devices: ['viz', 'logicBoard'],
      defaultState: () => ({
        vizOn: true, Vs: 5.0, vizMax: 10, vizShowMa: false, vizMa: 15,
        logicGate: 'AND', logicA: 0, logicB: 0,
        testedCombos: {}
      }),
      requiredWires: [
        { from: 'viz_pos', to: 'logic_vcc', color: 0xef4444, label: 'تغذية +5V → لوحة المنطق' },
        { from: 'viz_neg', to: 'logic_gnd', color: 0x111827, label: 'أرضي VIZ → GND اللوحة' }
      ],
      computeSim(s, wired) {
        const g = P.LOGIC_GATES[s.logicGate] || P.LOGIC_GATES.AND;
        let out = 0, carry = 0;
        if (s.logicGate === 'HALF_ADDER') {
          const r = g.fn(s.logicA, s.logicB);
          out = r.sum; carry = r.carry;
        } else {
          out = g.inputs === 1 ? g.fn(s.logicA) : g.fn(s.logicA, s.logicB);
        }
        s._logicOut = out;
        s._logicCarry = carry;
        s._wiredOk = wired && s.vizOn && s.Vs >= 3.0;
        if (s._wiredOk) {
          if (!s.testedCombos[s.logicGate]) s.testedCombos[s.logicGate] = {};
          const key = g.inputs === 1 ? `${s.logicA}` : `${s.logicA}${s.logicB}`;
          s.testedCombos[s.logicGate][key] = true;
        }
        return { out: s._wiredOk ? out : 0, carry: s._wiredOk ? carry : 0, gate: g, powered: s._wiredOk };
      },
      metrics: (s, sim) => [
        { k: 'البوابة المختارة', v: `${s.logicGate} (${sim.gate.ic})`, cls: 'warn' },
        { k: 'الدخل A · B', v: sim.gate.inputs === 1 ? `A=${s.logicA}` : `A=${s.logicA} , B=${s.logicB}` },
        { k: s.logicGate === 'HALF_ADDER' ? 'Sum · Carry' : 'الخرج Y', v: s.logicGate === 'HALF_ADDER' ? `S=${sim.out} C=${sim.carry}` : `Y = ${sim.out}`, cls: sim.out ? 'pink' : '' },
        { k: 'حالات مُختبرة', v: `${Object.keys(s.testedCombos[s.logicGate] || {}).length} / ${sim.gate.inputs === 1 ? 2 : 4}` }
      ],
      missions: [
        { id: 'wire', text: 'وصّل مصدر التغذية +5V باللوحة (وتأكد من ضبط الجهد ≥ 3V)', xp: 30, check: (s, wired) => wired && s.vizOn && s.Vs >= 3 },
        { id: 'all_rows', text: 'جرّب جميع حالات الدخل (00, 01, 10, 11) على مفاتيح البورد لإكمال جدول الحقيقة', xp: 60, check: (s) => {
          const g = P.LOGIC_GATES[s.logicGate]; const need = g.inputs === 1 ? 2 : 4;
          return Object.keys(s.testedCombos[s.logicGate] || {}).length >= need;
        }},
        { id: 'xor', text: 'جرّب بوابة XOR أو HALF_ADDER وسجّل قراءة', xp: 40, check: (s, w, logs) => logs.some(l => l.gate === 'XOR' || l.gate === 'HALF_ADDER') }
      ],
      columns: [
        { key: 'gate', label: 'Gate', fmt: v => v },
        { key: 'A', label: 'A', fmt: v => v },
        { key: 'B', label: 'B', fmt: v => v },
        { key: 'Y', label: 'Y', fmt: v => v }
      ],
      extractLog: (s, sim) => ({ gate: s.logicGate, A: s.logicA, B: sim.gate.inputs === 1 ? '—' : s.logicB, Y: s.logicGate === 'HALF_ADDER' ? `S:${sim.out} C:${sim.carry}` : sim.out }),
      autoSweep(s) {
        const g = P.LOGIC_GATES[s.logicGate];
        if (g.inputs === 1) return [0, 1].map(a => ({ gate: s.logicGate, A: a, B: '—', Y: g.fn(a) }));
        return [[0, 0], [0, 1], [1, 0], [1, 1]].map(([a, b]) => {
          const r = g.fn(a, b);
          return { gate: s.logicGate, A: a, B: b, Y: typeof r === 'object' ? `S:${r.sum} C:${r.carry}` : r };
        });
      },
      renderQuickControls(host, s, update) {
        Object.keys(P.LOGIC_GATES).forEach(k => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'qbtn' + (s.logicGate === k ? ' on' : '');
          b.textContent = k === 'HALF_ADDER' ? 'Half Adder' : k;
          b.onclick = () => { s.logicGate = k; window.LabAudio.playClick(); update(); };
          host.appendChild(b);
        });
      },
      renderControls(host, s, update) {
        const g1 = makeCtrlGroup(host, '🔘 اختيار البوابة والمفاتيح', 'TTL 74LSxx');
        addSeg(g1, 'البوابة المنطقية', Object.keys(P.LOGIC_GATES).map(k => ({ value: k, label: k === 'HALF_ADDER' ? 'H-Adder' : k })), s.logicGate, v => { s.logicGate = v; update(true); });
        addSeg(g1, 'المدخل A', [{ value: 0, label: '0 (LOW)' }, { value: 1, label: '1 (HIGH)' }], s.logicA, v => { s.logicA = v; update(); });
        if (P.LOGIC_GATES[s.logicGate].inputs === 2) {
          addSeg(g1, 'المدخل B', [{ value: 0, label: '0 (LOW)' }, { value: 1, label: '1 (HIGH)' }], s.logicB, v => { s.logicB = v; update(); });
        }
      },
      renderAnalysis(host, logs, s) {
        const gMeta = P.LOGIC_GATES[s.logicGate];
        const tested = s.testedCombos[s.logicGate] || {};
        const box = document.createElement('div');
        box.className = 'card-box';
        let html = `<h4>📋 جدول الحقيقة المباشر (${s.logicGate})</h4><div class="eq-box" style="margin:6px 0">${gMeta.expr}</div><div class="table-wrap"><table class="data-tbl"><tr><th>A</th>${gMeta.inputs === 2 ? '<th>B</th>' : ''}<th>${s.logicGate === 'HALF_ADDER' ? 'Sum / Carry' : 'Y'}</th><th>اختبار</th></tr>`;
        const rows = gMeta.inputs === 1 ? [[0], [1]] : [[0, 0], [0, 1], [1, 0], [1, 1]];
        rows.forEach(r => {
          const key = r.join('');
          const res = gMeta.inputs === 1 ? gMeta.fn(r[0]) : gMeta.fn(r[0], r[1]);
          const yText = typeof res === 'object' ? `${res.sum} / ${res.carry}` : res;
          const ok = !!tested[key];
          const isCur = gMeta.inputs === 1 ? (r[0] === s.logicA) : (r[0] === s.logicA && r[1] === s.logicB);
          html += `<tr${isCur ? ' style="background:rgba(45,212,191,0.12)"' : ''}><td>${r[0]}</td>${gMeta.inputs === 2 ? `<td>${r[1]}</td>` : ''}<td class="${(typeof res === 'object' ? res.sum : res) ? 'hi' : 'lo'}">${yText}</td><td>${ok ? '✅' : '⬜'}</td></tr>`;
        });
        html += '</table></div>';
        box.innerHTML = html;
        host.appendChild(box);
      },
      renderTheory(host) {
        host.innerHTML = `<div class="card-box"><h4>📐 البوابات المنطقية والدوائر التجميعية</h4><div class="eq-box">AND: A·B &nbsp;|&nbsp; OR: A+B &nbsp;|&nbsp; NAND: (A·B)̅<br>XOR: A⊕B = A·B̅ + A̅·B<br>Half Adder: Sum = A⊕B , Carry = A·B</div><p class="theory-note">تُبنى البوابات الرقمية قياسياً في عائلة 74LSxx عند جهد تغذية +5V. تضئ لمبة الخرج عند المستوى المنطقي HIGH (1).</p></div>`;
      }
    },

    /* ========================================================================
       8. COMMON BASE TRANSISTOR (NPN)
       ======================================================================== */
    {
      id: 'common-base',
      num: '08',
      icon: '🔺',
      title: 'الترانزستور بالقاعدة المشتركة (Common Base)',
      tag: 'NPN · α & β',
      summary: 'استخدم لوحة ترانزستور NPN ثلاثية الأبعاد مع جهدَي الانحياز VEE و VCB لرسم منحنيات الدخل والخرج وحساب α و β.',
      devices: ['viz', 'transistorBoard', 'multimeter'],
      defaultState: () => ({
        vizOn: true, Vs: 6.0, vizMax: 20, vizShowMa: true, vizMa: 0,
        Vee: 1.4, Vcb: 6.0, Re: 100, Rc: 1000, alpha: 0.985,
        dmmPower: true, dmmMode: 'ma', dmmHold: false
      }),
      requiredWires: [
        { from: 'viz_pos', to: 'cb_vcb', color: 0xef4444, label: 'مصدر VIZ → جهد المجمع VCB' },
        { from: 'viz_neg', to: 'cb_gnd', color: 0x111827, label: 'أرضي VIZ → القاعدة المشتركة' },
        { from: 'cb_vee', to: 'dmm_ma', color: 0x16a34a, label: 'فرع الباعث → الملتيميتر mA' },
        { from: 'dmm_com', to: 'cb_gnd', color: 0x1e293b, label: 'COM → القاعدة المشتركة' }
      ],
      computeSim(s, wired) {
        s.Vcb = s.Vs - 2.0; // Allow sweeping from -2V (Saturation) to +18V (Active) using VIZ!
        const sol = P.commonBaseSolve(wired && s.vizOn ? s.Vee : 0, s.Vcb, s.Re, s.Rc, s.alpha);
        s._cbSim = sol;
        s.vizMa = wired && s.vizOn ? sol.IC_mA : 0;
        if (!s.dmmHold) {
          if (s.dmmMode === 'dc') { s.dmmDisplay = fmt(sol.Veb, 3); s.dmmUnit = 'V'; }
          else { s.dmmDisplay = fmt(sol.IE_mA, 2); s.dmmUnit = 'mA'; }
        }
        return sol;
      },
      metrics: (s, sim) => [
        { k: 'منطقة التشغيل', v: sim.region, cls: 'warn' },
        { k: 'تيار الباعث IE', v: `${fmt(sim.IE_mA, 2)} mA` },
        { k: 'تيار المجمع IC', v: `${fmt(sim.IC_mA, 2)} mA`, cls: 'pink' },
        { k: 'جهد VEB / VCB', v: `${fmt(sim.Veb, 2)}V / ${fmt(sim.Vcb, 1)}V` },
        { k: 'α / β', v: `${fmt(sim.alpha, 3)} / ${fmt(sim.beta, 0)}` }
      ],
      missions: [
        { id: 'wire', text: 'وصّل لوحة ترانزستور NPN بمصدر VIZ والملتيميتر', xp: 40, check: (s, wired) => wired },
        { id: 'active', text: 'شغّل الترانزستور في المنطقة النشطة (VEB > 0.6V و VCB > 2V) وسجّل قراءة', xp: 40, check: (s, w, logs) => logs.some(l => l.Vcb > 2 && l.IC_mA > 1) },
        { id: 'sat', text: 'ادخل منطقة الإشباع (VCB < 0V) ولاحظ هبوط IC ثم سجّل 5 نقاط', xp: 50, check: (s, w, logs) => logs.length >= 5 && logs.some(l => l.Vcb < 0) }
      ],
      columns: [
        { key: 'Veb', label: 'VEB (V)', fmt: v => fmt(v, 3) },
        { key: 'Vcb', label: 'VCB (V)', fmt: v => fmt(v, 1) },
        { key: 'IE_mA', label: 'IE (mA)', fmt: v => fmt(v, 2) },
        { key: 'IC_mA', label: 'IC (mA)', fmt: v => fmt(v, 2) }
      ],
      extractLog: (s, sim) => ({ Veb: sim.Veb, Vcb: sim.Vcb, IE_mA: sim.IE_mA, IC_mA: sim.IC_mA }),
      autoSweep(s) {
        return [-1.5, -0.5, 0, 1, 3, 6, 10, 14].map(vcb => {
          const r = P.commonBaseSolve(s.Vee, vcb, s.Re, s.Rc, s.alpha);
          return { Veb: r.Veb, Vcb: vcb, IE_mA: r.IE_mA, IC_mA: r.IC_mA };
        });
      },
      renderControls(host, s, update) {
        const g1 = makeCtrlGroup(host, '🔺 تحكّم الانحياز (Biasing)', 'Common Base');
        addSlider(g1, 'جهد تغذية الباعث VEE', 0, 2.5, 0.05, s.Vee, v => `${fmt(v, 2)} V`, v => { s.Vee = v; update(); });
        addSlider(g1, 'جهد المجمع-القاعدة VCB', -2, 18, 0.2, s.Vcb, v => `${fmt(v, 1)} V`, v => { s.Vs = v + 2.0; update(); });
        addSlider(g1, 'معامل α', 0.92, 0.995, 0.002, s.alpha, v => fmt(v, 3), v => { s.alpha = v; update(); });
      },
      renderAnalysis(host, logs, s, sim) {
        const c1 = document.createElement('canvas'); c1.className = 'plot-canvas'; c1.height = 185;
        const c2 = document.createElement('canvas'); c2.className = 'plot-canvas'; c2.height = 165;
        host.append(c1, c2);
        // Output characteristic curves IC vs VCB
        const series = [0.9, 1.4, 2.0].map((vee, idx) => {
          const pts = [];
          for (let vcb = -1.5; vcb <= 16; vcb += 0.5) {
            pts.push([vcb, P.commonBaseSolve(vee, vcb, s.Re, s.Rc, s.alpha).IC_mA]);
          }
          return { data: pts, color: ['#60a5fa', '#2dd4bf', '#f472b6'][idx] };
        });
        series.push({ data: logs.map(l => [l.Vcb, l.IC_mA]), color: '#fbbf24', onlyPoints: true, r: 5 });
        P.renderPlot(c1, series, { xlabel: 'VCB (V)', ylabel: 'IC (mA)', markers: sim ? [{ x: sim.Vcb, y: sim.IC_mA, label: 'Q-Point', color: '#fbbf24' }] : [] });

        // Input curve IE vs VEB
        const inPts = [];
        for (let vee = 0; vee <= 2.5; vee += 0.08) {
          const r = P.commonBaseSolve(vee, 6, s.Re, s.Rc, s.alpha);
          inPts.push([r.Veb, r.IE_mA]);
        }
        P.renderPlot(c2, [
          { data: inPts, color: '#2dd4bf' },
          { data: logs.map(l => [l.Veb, l.IE_mA]), color: '#fbbf24', onlyPoints: true, r: 5 }
        ], { xlabel: 'VEB (V)', ylabel: 'IE (mA)', markers: sim ? [{ x: sim.Veb, y: sim.IE_mA, label: 'الآن', color: '#f472b6' }] : [] });
      },
      renderTheory(host) {
        host.innerHTML = `<div class="card-box"><h4>📐 الترانزستور بالقاعدة المشتركة</h4><div class="eq-box">IC = α·IE + ICBO &nbsp;|&nbsp; IE = IC + IB<br>α = IC / IE ≈ 0.98–0.995 &nbsp;|&nbsp; β = α / (1 − α)</div><p class="theory-note">القاعدة مشتركة بين الدخل والخرج. وصلة الباعث-القاعدة منحازة أمامياً، والمجمع-القاعدة عكسياً في المنطقة النشطة، لذا فإن تيار المجمع لا يعتمد تقريباً على VCB بل على IE فقط.</p></div>`;
      }
    },

    /* ========================================================================
       9. INTEGRATED CIRCUITS (NE555 / LM741 + 3D SILICON DIE)
       ======================================================================== */
    {
      id: 'ic',
      num: '09',
      icon: '🤖',
      title: 'الدوائر المتكاملة (IC · 555 · 741 · Silicon Die)',
      tag: 'IC Lab',
      summary: 'افحص الشريحة ثلاثية الأبعاد وفكك طبقات السيليكون والمعادن، ثم شغّل دائرة مؤقت NE555 أو مكبر العمليات 741 عملياً على البورد.',
      devices: ['viz', 'photon', 'icStation', 'scope'],
      boardLabel: 'IC 555 / 741 LAB',
      defaultState: () => ({
        icMode: '555',
        icExploded: false,
        vizOn: true, Vs: 9.0, vizMax: 15, vizShowMa: false, vizMa: 25,
        Ra: 10000, Rb: 22000, C555: 10e-6,
        opAmpType: 'inv', Rf: 47000, Rin: 10000, VinOp: 1.5, fOp: 500,
        scopeXY: false
      }),
      requiredWires: [
        { from: 'viz_pos', to: 'pb_vin', color: 0xef4444, label: 'تغذية VCC → شريحة IC' },
        { from: 'viz_neg', to: 'pb_gnd', color: 0x111827, label: 'أرضي GND → شريحة IC' },
        { from: 'pb_mid', to: 'scope_ch2', color: 0x2dd4bf, label: 'خرج الشريحة (Pin 3/6) → CH2' },
        { from: 'pb_vin', to: 'scope_ch1', color: 0xf472b6, label: 'إشارة المرجع / المكثف → CH1' }
      ],
      computeSim(s, wired, phaseAnim) {
        if (s.icMode === '555') {
          const sol = P.ic555Solve(s.Ra, s.Rb, s.C555, s.Vs);
          const active = wired && s.vizOn && s.Vs >= 4.5;
          // Blink 3D LED at realistic visual speed (capped if very high f)
          const tBlink = (performance.now() * 0.001) * Math.min(sol.f, 12);
          const highPhase = (tBlink % 1) < (sol.duty / 100);
          s._loadGlow = active && highPhase ? 2.8 : 0.05;

          const N = 160, vcArr = [], outArr = [];
          const dFrac = sol.duty / 100;
          for (let i = 0; i < N; i++) {
            const p = ((i / (N - 1)) * 2.5 + phaseAnim) % 1;
            if (p < dFrac) {
              const u = p / dFrac;
              vcArr.push(s.Vs * (1 / 3 + (1 / 3) * (1 - Math.exp(-3 * u)) / (1 - Math.exp(-3))));
              outArr.push(s.Vs * 0.9);
            } else {
              const u = (p - dFrac) / (1 - dFrac);
              vcArr.push(s.Vs * (2 / 3 - (1 / 3) * (1 - Math.exp(-3 * u)) / (1 - Math.exp(-3))));
              outArr.push(0);
            }
          }
          s._scopeTraces = active ? [
            { data: vcArr, color: '#f472b6', label: 'CH1: Vc' },
            { data: outArr, color: '#2dd4bf', label: 'CH2: OUT' }
          ] : [];
          return { mode: '555', ...sol, active };
        } else {
          const sol = P.ic741Solve(s.opAmpType, s.Rf, s.Rin, s.VinOp, s.Vs);
          const active = wired && s.vizOn && s.Vs >= 5;
          s._loadGlow = active ? Math.min(2.5, sol.VoutPeak / 4) : 0;
          const N = 160, vinArr = [], voutArr = [];
          for (let i = 0; i < N; i++) {
            const th = (i / (N - 1)) * Math.PI * 4 + phaseAnim * Math.PI * 2;
            const vi = s.VinOp * Math.sin(th);
            const vo = P.clamp(sol.gain * vi, -sol.Vsat, sol.Vsat);
            vinArr.push(vi);
            voutArr.push(vo);
          }
          s._scopeTraces = active ? [
            { data: vinArr, color: '#f472b6', label: 'CH1: Vin' },
            { data: voutArr, color: '#2dd4bf', label: 'CH2: Vout' }
          ] : [];
          return { mode: '741', ...sol, active };
        }
      },
      metrics: (s, sim) => sim.mode === '555' ? [
        { k: 'الشريحة النشطة', v: 'NE555 Astable', cls: 'warn' },
        { k: 'التردد f', v: fmtEng(sim.f, 'Hz'), cls: 'pink' },
        { k: 'الدورة الزمنية T', v: fmtEng(sim.T, 's') },
        { k: 'نسبة التشغيل Duty', v: `${fmt(sim.duty, 1)}%` }
      ] : [
        { k: 'الشريحة النشطة', v: 'LM741 Op-Amp', cls: 'warn' },
        { k: 'الربح Av', v: fmt(sim.gain, 2), cls: 'pink' },
        { k: 'قمة الخرج Vout', v: `${fmt(sim.VoutPeak, 2)} V` },
        { k: 'حالة التشبع', v: sim.clipped ? '⚠️ Clipping!' : 'خطي Linear' }
      ],
      missions: [
        { id: 'explode', text: 'اضغط على غلاف الشريحة ثلاثية الأبعاد لتفكيك طبقات السيليكون', xp: 40, check: (s) => !!s.icExploded },
        { id: 'wire', text: 'وصّل شريحة الـ IC بمصدر التغذية وراسم الإشارة', xp: 40, check: (s, wired) => wired },
        { id: 'log', text: 'غيّر قيم المقاومات/المكثف أو التضخيم وسجّل 3 قياسات', xp: 50, check: (s, w, logs) => logs.length >= 3 }
      ],
      columns: [
        { key: 'ic', label: 'IC', fmt: v => v },
        { key: 'param', label: 'المعامل', fmt: v => v },
        { key: 'result', label: 'الناتج', fmt: v => v }
      ],
      extractLog: (s, sim) => sim.mode === '555'
        ? { ic: 'NE555', param: `Ra=${fmtEng(s.Ra, 'Ω')}, Rb=${fmtEng(s.Rb, 'Ω')}`, result: `f=${fmtEng(sim.f, 'Hz')}, D=${fmt(sim.duty, 1)}%` }
        : { ic: 'LM741', param: `Rf=${fmtEng(s.Rf, 'Ω')}, Rin=${fmtEng(s.Rin, 'Ω')}`, result: `Av=${fmt(sim.gain, 2)}, Vo=${fmt(sim.VoutPeak, 2)}V` },
      autoSweep(s) {
        return [1e-6, 4.7e-6, 10e-6, 22e-6].map(c => {
          const r = P.ic555Solve(s.Ra, s.Rb, c, s.Vs);
          return { ic: 'NE555', param: `C=${fmtEng(c, 'F')}`, result: `f=${fmtEng(r.f, 'Hz')}, D=${fmt(r.duty, 1)}%` };
        });
      },
      renderQuickControls(host, s, update) {
        [
          ['555', 'مؤقت NE555'],
          ['741', 'مكبر عمليات LM741']
        ].forEach(([m, lbl]) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'qbtn' + (s.icMode === m ? ' on' : '');
          b.textContent = lbl;
          b.onclick = () => { s.icMode = m; window.LabAudio.playClick(); update(); };
          host.appendChild(b);
        });
        const ex = document.createElement('button');
        ex.type = 'button';
        ex.className = 'qbtn' + (s.icExploded ? ' on' : '');
        ex.textContent = s.icExploded ? 'تجميع طبقات IC' : '🔬 تفكيك طبقات IC 3D';
        ex.onclick = () => { s.icExploded = !s.icExploded; window.LabAudio.playClick(); update(); };
        host.appendChild(ex);
      },
      renderControls(host, s, update) {
        const g0 = makeCtrlGroup(host, '🤖 وضع الدائرة المتكاملة', 'IC Selection');
        addSeg(g0, 'الشريحة', [{ value: '555', label: 'NE555 Timer' }, { value: '741', label: 'LM741 Op-Amp' }], s.icMode, v => { s.icMode = v; update(true); });
        addSeg(g0, 'الشريحة ثلاثية الأبعاد', [{ value: false, label: 'مُجمّعة' }, { value: true, label: 'مُفككة الطبقات' }], s.icExploded, v => { s.icExploded = v; update(); });

        if (s.icMode === '555') {
          const g1 = makeCtrlGroup(host, '⏱️ مقاومات ومكثف المؤقت NE555', 'Astable');
          addSlider(g1, 'المقاومة Ra', 1000, 100000, 1000, s.Ra, v => fmtEng(v, 'Ω'), v => { s.Ra = v; update(); });
          addSlider(g1, 'المقاومة Rb', 1000, 100000, 1000, s.Rb, v => fmtEng(v, 'Ω'), v => { s.Rb = v; update(); });
          addSeg(g1, 'المكثف C', [{ value: 1e-6, label: '1 µF' }, { value: 4.7e-6, label: '4.7 µF' }, { value: 10e-6, label: '10 µF' }, { value: 22e-6, label: '22 µF' }], s.C555, v => { s.C555 = v; update(); });
        } else {
          const g2 = makeCtrlGroup(host, '📈 مكبر العمليات LM741', 'Op-Amp');
          addSeg(g2, 'التوصيل', [{ value: 'inv', label: 'عاكس Inverting' }, { value: 'noninv', label: 'غير عاكس Non-Inv' }], s.opAmpType, v => { s.opAmpType = v; update(); });
          addSlider(g2, 'مقاومة التغذية Rf', 1000, 100000, 1000, s.Rf, v => fmtEng(v, 'Ω'), v => { s.Rf = v; update(); });
          addSlider(g2, 'مقاومة الدخل Rin', 1000, 50000, 1000, s.Rin, v => fmtEng(v, 'Ω'), v => { s.Rin = v; update(); });
          addSlider(g2, 'إشارة الدخل Vin', 0.2, 5, 0.1, s.VinOp, v => `${fmt(v, 1)} V`, v => { s.VinOp = v; update(); });
        }
      },
      renderAnalysis(host) {
        const box = document.createElement('div');
        box.className = 'card-box';
        box.innerHTML = `
          <h4>🏭 طبقات وتصنيع الدوائر المتكاملة</h4>
          <p class="theory-note">1. <b>ركيزة السيليكون (p-substrate)</b> ← 2. <b>أكسدة SiO₂</b> ← 3. <b>الطباعة الضوئية (Photolithography)</b> ← 4. <b>النقش والتطعيم (Doping)</b> ← 5. <b>بولي سيليكون (Gate)</b> ← 6. <b>المعدنة (Metalization)</b> ← 7. <b>التغليف (DIP / SOIC / QFP / BGA)</b>.</p>`;
        host.appendChild(box);
      },
      renderTheory(host) {
        host.innerHTML = `<div class="card-box"><h4>📐 معادلات 555 و 741</h4><div class="eq-box">NE555 Astable: f = 1.44 / ((Ra + 2Rb)·C)<br>Duty = (Ra + Rb) / (Ra + 2Rb)<br>LM741 Inv: Av = −Rf / Rin &nbsp;|&nbsp; Non-Inv: Av = 1 + Rf / Rin</div><p class="theory-note">تجمع الدائرة المتكاملة ملايين الترانزستورات والمقاومات والمكثفات على رقاقة سيليكون واحدة عبر طبقات متتالية من العوازل وأشباه الموصلات والمعادن.</p></div>`;
      }
    }
  ];
})();

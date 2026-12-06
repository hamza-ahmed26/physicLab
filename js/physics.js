"use strict";

/* ============================================================================
   PHYSICS ENGINE, CIRCUIT SOLVERS & 2D CANVAS PLOTTERS
   ============================================================================ */

window.Physics = (() => {
  const DEG = 180 / Math.PI;
  const K_E = 8.617333262e-5; // Boltzmann eV/K
  const Q_E = 1.602176634e-19;

  const Cx = {
    make: (r = 0, i = 0) => ({ r, i }),
    add: (a, b) => ({ r: a.r + b.r, i: a.i + b.i }),
    sub: (a, b) => ({ r: a.r - b.r, i: a.i - b.i }),
    mul: (a, b) => ({ r: a.r * b.r - a.i * b.i, i: a.r * b.i + a.i * b.r }),
    div: (a, b) => {
      const d = b.r * b.r + b.i * b.i || 1e-300;
      return { r: (a.r * b.r + a.i * b.i) / d, i: (a.i * b.r - a.r * b.i) / d };
    },
    abs: a => Math.hypot(a.r, a.i),
    arg: a => Math.atan2(a.i, a.r)
  };

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function fmt(v, d = 3) {
    if (!isFinite(v)) return '—';
    if (v === 0) return '0';
    const a = Math.abs(v);
    if (a >= 1e5 || a < 1e-3) return v.toExponential(2);
    return (Math.round(v * 10 ** d) / 10 ** d).toString();
  }

  function fmtEng(v, unit = '') {
    if (!isFinite(v)) return '—';
    if (v === 0) return `0 ${unit}`.trim();
    const a = Math.abs(v);
    if (a >= 1e6) return `${fmt(v / 1e6, 2)} M${unit}`;
    if (a >= 1e3) return `${fmt(v / 1e3, 2)} k${unit}`;
    if (a >= 1) return `${fmt(v, 2)} ${unit}`;
    if (a >= 1e-3) return `${fmt(v * 1e3, 2)} m${unit}`;
    if (a >= 1e-6) return `${fmt(v * 1e6, 2)} µ${unit}`;
    if (a >= 1e-9) return `${fmt(v * 1e9, 2)} n${unit}`;
    return `${v.toExponential(2)} ${unit}`;
  }

  /* ---- 1) RC Filter ---- */
  function rcTransfer(f, R, C, type = 'low') {
    const w = 2 * Math.PI * Math.max(f, 1e-6);
    const Zc = { r: 0, i: -1 / (w * C) };
    const Z = { r: R, i: -1 / (w * C) };
    return type === 'low' ? Cx.div(Zc, Z) : Cx.div({ r: R, i: 0 }, Z);
  }

  /* ---- 2) RL Filter ---- */
  function rlTransfer(f, R, L, type = 'low') {
    const w = 2 * Math.PI * Math.max(f, 1e-6);
    const ZL = { r: 0, i: w * L };
    const Z = { r: R, i: w * L };
    return type === 'low' ? Cx.div({ r: R, i: 0 }, Z) : Cx.div(ZL, Z);
  }

  /* ---- 3) RLC Series ---- */
  function rlcSeriesSolve(R, L, C, f, Vin) {
    const w = 2 * Math.PI * Math.max(f, 1e-6);
    const XL = w * L;
    const XC = 1 / (w * C);
    const Z = { r: R, i: XL - XC };
    const Zmag = Cx.abs(Z);
    const I = Vin / Math.max(Zmag, 1e-9);
    const phiRad = Cx.arg(Z); // voltage leads current by phi
    const w0 = 1 / Math.sqrt(L * C);
    const f0 = w0 / (2 * Math.PI);
    const Q = (w0 * L) / Math.max(R, 1e-9);
    const BW = f0 / Math.max(Q, 1e-9);
    return { Z, Zmag, I, phiDeg: phiRad * DEG, phiRad, XL, XC, f0, Q, BW };
  }

  function simulateSeriesStep(R, L, C, V0, tEnd, N = 320) {
    const dt = tEnd / N;
    let vc = 0, i = 0;
    const pts = [[0, 0]];
    const d = (v, cur) => [cur / C, (V0 - v - R * cur) / L];
    for (let k = 1; k <= N; k++) {
      const k1 = d(vc, i);
      const k2 = d(vc + 0.5 * dt * k1[0], i + 0.5 * dt * k1[1]);
      const k3 = d(vc + 0.5 * dt * k2[0], i + 0.5 * dt * k2[1]);
      const k4 = d(vc + dt * k3[0], i + dt * k3[1]);
      vc += (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
      i += (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
      pts.push([k * dt, vc]);
    }
    return pts;
  }

  /* ---- 4) RLC Parallel ---- */
  function rlcParallelSolve(R, L, C, f, Vin) {
    const w = 2 * Math.PI * Math.max(f, 1e-6);
    const Y = { r: 1 / Math.max(R, 1e-9), i: w * C - 1 / (w * L) };
    const Z = Cx.div({ r: 1, i: 0 }, Y);
    const Zmag = Cx.abs(Z);
    const Ymag = Cx.abs(Y);
    const I = Vin * Ymag;
    const IR = Vin / R;
    const IL = Vin / (w * L);
    const IC = Vin * (w * C);
    const phiDeg = -Cx.arg(Z) * DEG;
    const w0 = 1 / Math.sqrt(L * C);
    const f0 = w0 / (2 * Math.PI);
    const Q = R * Math.sqrt(C / L);
    const BW = f0 / Math.max(Q, 1e-9);
    return { Z, Y, Zmag, Ymag, I, IR, IL, IC, phiDeg, f0, Q, BW };
  }

  /* ---- 5) Max Power Transfer ---- */
  function maxPowerSolve(Vs, Rs, RL, Xs = 0, XL = 0, ac = false) {
    const xs = ac ? Xs : 0;
    const xl = ac ? XL : 0;
    const Ztot = { r: Rs + RL, i: xs + xl };
    const Zmag = Cx.abs(Ztot);
    const I = Vs / Math.max(Zmag, 1e-9);
    const VL = I * Math.hypot(RL, xl);
    const PL = I * I * RL;
    const Psource = I * I * Rs;
    const Pmax = ac ? (Vs * Vs) / (4 * Rs) : (Vs * Vs) / (4 * Rs);
    const eta = (PL + Psource) > 0 ? PL / (PL + Psource) : 0;
    const matched = ac ? (Math.abs(RL - Rs) < 1e-3 && Math.abs(xl + xs) < 1e-3) : Math.abs(RL - Rs) < 1e-3;
    return { I, VL, PL, Pmax, eta, matched };
  }

  /* ---- 6) Energy Gap ---- */
  const SEMICONDUCTORS = {
    Ge:   { name: 'جرمانيوم Ge',       Eg: 0.66, muN: 0.39,  muP: 0.19,  Nc: 1.04e25, Nv: 6.0e24,  geom: 2.5e-4 },
    Si:   { name: 'سيليكون Si',        Eg: 1.12, muN: 0.135, muP: 0.048, Nc: 2.8e25,  Nv: 1.04e25, geom: 5.0e0  },
    GaAs: { name: 'زرنيخيد غاليوم GaAs', Eg: 1.42, muN: 0.85,  muP: 0.04,  Nc: 4.7e23,  Nv: 7.0e24,  geom: 8.0e2  },
    InSb: { name: 'أنتيمونيد إنديوم InSb', Eg: 0.17, muN: 7.7,  muP: 0.085, Nc: 4.2e22,  Nv: 8.7e24,  geom: 1.8e-6 }
  };

  function energyGapSolve(matKey, T_kelvin, Vbias) {
    const m = SEMICONDUCTORS[matKey] || SEMICONDUCTORS.Ge;
    const T = clamp(T_kelvin, 200, 650);
    const kT = K_E * T;
    const ni = Math.sqrt(m.Nc * m.Nv) * Math.exp(-m.Eg / (2 * kT));
    const sigma = Q_E * ni * (m.muN + m.muP);
    // Realistic sample conductance factor giving readable µA–mA without artificial saturation
    const I_mA = Math.max((Vbias / 5.0) * sigma * m.geom * 1e3, 1e-12);
    return { material: m, T, kT, ni, sigma, I_mA, lnI: Math.log(I_mA), invT1000: 1000 / T };
  }

  function fitArrheniusEg(points) {
    // points: [{ invT1000, lnI }]
    if (!points || points.length < 2) return null;
    let sx = 0, sy = 0, sxx = 0, sxy = 0;
    const n = points.length;
    points.forEach(p => { sx += p.invT1000; sy += p.lnI; sxx += p.invT1000 * p.invT1000; sxy += p.invT1000 * p.lnI; });
    const denom = n * sxx - sx * sx;
    if (Math.abs(denom) < 1e-12) return null;
    const slope = (n * sxy - sx * sy) / denom;
    const intercept = (sy - slope * sx) / n;
    // ln(I) = const - (Eg / 2kB) * (1/T) => d(ln I)/d(1000/T) = -Eg / (2000 * kB)
    const Eg_exp = -slope * 2000 * K_E;
    return { slope, intercept, Eg_exp };
  }

  /* ---- 7) Logic Gates ---- */
  const LOGIC_GATES = {
    AND:  { ic: '74LS08', inputs: 2, fn: (a, b) => a & b, expr: 'Y = A · B' },
    OR:   { ic: '74LS32', inputs: 2, fn: (a, b) => a | b, expr: 'Y = A + B' },
    NOT:  { ic: '74LS04', inputs: 1, fn: (a) => a ^ 1, expr: 'Y = A̅' },
    NAND: { ic: '74LS00', inputs: 2, fn: (a, b) => (a & b) ^ 1, expr: 'Y = (A · B)̅' },
    NOR:  { ic: '74LS02', inputs: 2, fn: (a, b) => (a | b) ^ 1, expr: 'Y = (A + B)̅' },
    XOR:  { ic: '74LS86', inputs: 2, fn: (a, b) => a ^ b, expr: 'Y = A ⊕ B' },
    XNOR: { ic: '74LS266', inputs: 2, fn: (a, b) => (a ^ b) ^ 1, expr: 'Y = (A ⊕ B)̅' },
    HALF_ADDER: {
      ic: 'XOR + AND', inputs: 2,
      fn: (a, b) => ({ sum: a ^ b, carry: a & b }),
      expr: 'Sum = A ⊕ B , Carry = A · B'
    }
  };

  /* ---- 8) Common Base BJT (NPN) ---- */
  function commonBaseSolve(Vee, Vcb, Re = 100, Rc = 1000, alpha = 0.985) {
    // Realistic emitter loop with series Re and silicon diode barrier:
    // Vee = IE * Re + Vt * ln(IE / Is + 1)
    const Is = 1e-13;
    const Vt = 0.02585;
    const ICBO = 2e-7; // 0.2 µA leakage
    let IE = 0;
    if (Vee > 0.05) {
      // Solve IE via damped Newton-Raphson
      IE = Math.max(1e-9, (Vee - 0.65) / Math.max(Re, 1));
      for (let it = 0; it < 20; it++) {
        const vd = Vt * Math.log(IE / Is + 1);
        const f = IE * Re + vd - Vee;
        const df = Re + Vt / (IE + Is);
        IE = Math.max(1e-12, IE - f / df);
      }
    }
    const Veb = IE > 1e-12 ? Vt * Math.log(IE / Is + 1) : Vee;
    let IC = alpha * IE + ICBO;
    let region = 'Active (نشط)';
    if (Veb < 0.52 || IE < 2e-5) {
      region = 'Cutoff (قطع)';
      IC = ICBO;
    } else if (Vcb < 0) {
      region = 'Saturation (إشباع)';
      // Collector-base forward biased reduces collected current smoothly
      const satFactor = Math.exp(clamp(Vcb / 0.14, -10, 0));
      IC = (alpha * IE + ICBO) * satFactor;
    }
    const IB = Math.max(0, IE - IC);
    const beta = alpha / (1 - alpha);
    const Vc = Vcb - IC * Rc * 0.25; // effective collector terminal indicator
    const Av = (alpha * Rc) / Math.max(Vt / Math.max(IE, 1e-4) + 5, 10);
    return {
      IE_mA: IE * 1000,
      IC_mA: IC * 1000,
      IB_uA: IB * 1e6,
      Veb,
      Vcb,
      Vc,
      alpha,
      beta,
      Av,
      region
    };
  }

  /* ---- 9) Integrated Circuits (NE555 & LM741) ---- */
  function ic555Solve(Ra, Rb, C, Vcc = 9) {
    const f = 1.44 / Math.max((Ra + 2 * Rb) * C, 1e-9);
    const T = 1 / f;
    const tHigh = 0.693 * (Ra + Rb) * C;
    const tLow = 0.693 * Rb * C;
    const duty = (tHigh / T) * 100;
    return { f, T, tHigh, tLow, duty, Vcc };
  }

  function ic741Solve(mode, Rf, Rin, VinAmp, Vcc = 12) {
    const gain = mode === 'inv' ? -(Rf / Math.max(Rin, 1)) : (1 + Rf / Math.max(Rin, 1));
    const Vsat = Vcc - 1.5;
    const VoutPeak = clamp(Math.abs(gain * VinAmp), 0, Vsat);
    const clipped = Math.abs(gain * VinAmp) > Vsat;
    return { gain, Vsat, VoutPeak, clipped };
  }

  /* ---- Canvas Helpers for Scope & Plots ---- */
  function setupCanvas(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const h = +canvas.getAttribute('height') || 180;
    const w = canvas.clientWidth || 340;
    canvas.style.height = h + 'px';
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.direction = 'ltr';
    return { ctx, w, h };
  }

  function drawScope(canvas, traces, opts = {}) {
    if (!canvas) return;
    const { ctx, w, h } = setupCanvas(canvas);
    ctx.fillStyle = '#04110b';
    ctx.fillRect(0, 0, w, h);

    // Graticule
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.13)';
    ctx.lineWidth = 1;
    const cols = 10, rows = 8;
    for (let i = 0; i <= cols; i++) {
      const x = (i / cols) * w;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let i = 0; i <= rows; i++) {
      const y = (i / rows) * h;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.28)';
    ctx.beginPath();
    ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
    ctx.stroke();

    if (opts.xy && traces.length >= 2) {
      // Lissajous X-Y Plot
      const tx = traces[0].data;
      const ty = traces[1].data;
      const maxX = Math.max(...tx.map(Math.abs), 0.1);
      const maxY = Math.max(...ty.map(Math.abs), 0.1);
      const sc = Math.max(maxX, maxY) * 1.25;
      ctx.strokeStyle = '#2dd4bf';
      ctx.shadowColor = '#2dd4bf';
      ctx.shadowBlur = 8;
      ctx.lineWidth = 2;
      ctx.beginPath();
      const n = Math.min(tx.length, ty.length);
      for (let i = 0; i < n; i++) {
        const px = w / 2 + (tx[i] / sc) * (w * 0.42);
        const py = h / 2 - (ty[i] / sc) * (h * 0.42);
        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#94a3b8';
      ctx.font = '11px monospace';
      ctx.fillText('X-Y Lissajous Mode', 8, 15);
      return;
    }

    const all = traces.flatMap(t => t.data);
    let ymin = opts.ymin ?? Math.min(...all, -0.5);
    let ymax = opts.ymax ?? Math.max(...all, 0.5);
    if (ymin === ymax) { ymin -= 1; ymax += 1; }
    const pad = (ymax - ymin) * 0.15;
    ymin -= pad; ymax += pad;

    traces.forEach(tr => {
      if (!tr.data.length) return;
      ctx.strokeStyle = tr.color;
      ctx.shadowColor = tr.color;
      ctx.shadowBlur = 7;
      ctx.lineWidth = tr.width || 2;
      ctx.beginPath();
      const n = tr.data.length;
      tr.data.forEach((v, i) => {
        const x = (i / Math.max(n - 1, 1)) * w;
        const y = h - ((v - ymin) / (ymax - ymin)) * h;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.shadowBlur = 0;
    });

    ctx.font = '10.5px monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'right';
    ctx.fillText(`+${fmt(ymax, 2)}V`, w - 6, 13);
    ctx.fillText(`${fmt(ymin, 2)}V`, w - 6, h - 5);
  }

  function renderPlot(canvas, series, opts = {}) {
    if (!canvas) return;
    const { ctx, w, h } = setupCanvas(canvas);
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    const textCol = isLight ? '#0f172a' : '#e2e8f0';
    const mutedCol = isLight ? '#64748b' : '#94a3b8';
    const gridCol = isLight ? 'rgba(15,23,42,0.08)' : 'rgba(148,163,184,0.12)';

    const padL = 62, padR = 14, padT = 18, padB = 34;
    const W = w - padL - padR, H = h - padT - padB;
    const pts = series.flatMap(s => s.data).filter(p => isFinite(p[0]) && isFinite(p[1]));
    if (!pts.length) pts.push([0, 0], [1, 1]);

    let xmin = opts.xmin ?? Math.min(...pts.map(p => p[0]));
    let xmax = opts.xmax ?? Math.max(...pts.map(p => p[0]));
    let ymin = opts.ymin ?? Math.min(...pts.map(p => p[1]));
    let ymax = opts.ymax ?? Math.max(...pts.map(p => p[1]));
    if (xmin === xmax) { xmin -= 1; xmax += 1; }
    if (ymin === ymax) { ymin -= 1; ymax += 1; }

    const xlog = !!opts.xlog;
    const x0 = xlog ? Math.log10(Math.max(xmin, 1e-6)) : xmin;
    const x1 = xlog ? Math.log10(Math.max(xmax, 1e-6)) : xmax;
    const sx = x => padL + (((xlog ? Math.log10(Math.max(x, 1e-6)) : x) - x0) / (x1 - x0 || 1)) * W;
    const sy = y => padT + H - ((y - ymin) / (ymax - ymin || 1)) * H;

    ctx.clearRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = gridCol;
    ctx.fillStyle = mutedCol;
    ctx.font = '10px monospace';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = ymin + ((ymax - ymin) * i) / 4;
      const py = sy(y);
      ctx.beginPath(); ctx.moveTo(padL, py); ctx.lineTo(padL + W, py); ctx.stroke();
      ctx.textAlign = 'right';
      ctx.fillText(fmt(y, 2), padL - 6, py + 3);
    }
    for (let i = 0; i <= 4; i++) {
      const x = xlog ? Math.pow(10, x0 + ((x1 - x0) * i) / 4) : xmin + ((xmax - xmin) * i) / 4;
      const px = sx(x);
      ctx.beginPath(); ctx.moveTo(px, padT); ctx.lineTo(px, padT + H); ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillText(fmt(x, 1), px, padT + H + 14);
    }

    ctx.strokeStyle = mutedCol;
    ctx.globalAlpha = 0.45;
    ctx.strokeRect(padL, padT, W, H);
    ctx.globalAlpha = 1;

    if (opts.xlabel) {
      ctx.fillStyle = mutedCol;
      ctx.textAlign = 'center';
      ctx.fillText(opts.xlabel, padL + W / 2, h - 5);
    }
    if (opts.ylabel) {
      ctx.save();
      ctx.translate(10, padT + H / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = 'center';
      ctx.fillText(opts.ylabel, 0, 0);
      ctx.restore();
    }

    // Series
    series.forEach(s => {
      if (!s.data.length) return;
      ctx.strokeStyle = s.color;
      ctx.fillStyle = s.color;
      ctx.lineWidth = s.width || 2;
      if (s.dash) ctx.setLineDash(s.dash);
      if (!s.onlyPoints) {
        ctx.beginPath();
        s.data.forEach((p, i) => {
          const px = sx(p[0]), py = sy(p[1]);
          i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        });
        ctx.stroke();
      }
      ctx.setLineDash([]);
      if (s.points || s.onlyPoints) {
        s.data.forEach(p => {
          ctx.beginPath();
          ctx.arc(sx(p[0]), sy(p[1]), s.r || 4, 0, Math.PI * 2);
          ctx.fill();
          if (s.onlyPoints) {
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
        });
      }
    });

    (opts.markers || []).forEach(m => {
      const px = sx(m.x), py = sy(m.y);
      ctx.fillStyle = m.color || '#fbbf24';
      ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
      if (m.label) {
        ctx.fillStyle = textCol;
        ctx.textAlign = 'left';
        ctx.fillText(m.label, Math.min(px + 7, w - 50), Math.max(py - 6, 14));
      }
    });
  }

  /* ---- 10) EIA 4-Band Resistor Color Code & Free-Circuit MNA Solver ---- */
  const COLOR_BAND_TABLE = [
    { d: 0, hex: '#111827', name: 'أسود' },
    { d: 1, hex: '#78350f', name: 'بني' },
    { d: 2, hex: '#dc2626', name: 'أحمر' },
    { d: 3, hex: '#ea580c', name: 'برتقالي' },
    { d: 4, hex: '#eab308', name: 'أصفر' },
    { d: 5, hex: '#16a34a', name: 'أخضر' },
    { d: 6, hex: '#2563eb', name: 'أزرق' },
    { d: 7, hex: '#7c3aed', name: 'بنفسجي' },
    { d: 8, hex: '#64748b', name: 'رمادي' },
    { d: 9, hex: '#f8fafc', name: 'أبيض' }
  ];

  function resistorColorBands(ohms) {
    const val = Math.max(0.1, Number(ohms) || 100);
    let exp = Math.floor(Math.log10(val)) - 1;
    let sig = Math.round(val / Math.pow(10, exp));
    if (sig >= 100) {
      sig = Math.round(sig / 10);
      exp += 1;
    }
    if (sig < 10) {
      sig = Math.min(99, Math.round(val * 10));
      exp -= 1;
    }
    const d1 = clamp(Math.floor(sig / 10), 0, 9);
    const d2 = clamp(sig % 10, 0, 9);
    let multColor;
    if (exp === -1) multColor = { hex: '#d97706', name: 'ذهبي (×0.1)' };
    else if (exp === -2) multColor = { hex: '#cbd5e1', name: 'فضي (×0.01)' };
    else multColor = COLOR_BAND_TABLE[clamp(exp, 0, 9)];

    const b1 = COLOR_BAND_TABLE[d1];
    const b2 = COLOR_BAND_TABLE[d2];
    const tol = { hex: '#d97706', name: 'ذهبي (±5%)' };
    return {
      bands: [b1.hex, b2.hex, multColor.hex, tol.hex],
      names: [b1.name, b2.name, multColor.name, tol.name],
      label: `${b1.name} · ${b2.name} · ${multColor.name}`
    };
  }

  function solveComplexLinear(A, b) {
    const n = b.length;
    if (!n) return [];
    const M = A.map((row, i) => [...row.map(c => ({ r: c.r, i: c.i })), { r: b[i].r, i: b[i].i }]);
    for (let col = 0; col < n; col++) {
      let piv = col, maxMag = Cx.abs(M[col][col]);
      for (let r = col + 1; r < n; r++) {
        const mag = Cx.abs(M[r][col]);
        if (mag > maxMag) { maxMag = mag; piv = r; }
      }
      if (piv !== col) {
        const tmp = M[col]; M[col] = M[piv]; M[piv] = tmp;
      }
      const diag = M[col][col];
      if (Cx.abs(diag) < 1e-15) continue;
      for (let r = col + 1; r < n; r++) {
        const factor = Cx.div(M[r][col], diag);
        if (Cx.abs(factor) < 1e-15) continue;
        for (let c = col; c <= n; c++) {
          M[r][c] = Cx.sub(M[r][c], Cx.mul(factor, M[col][c]));
        }
      }
    }
    const x = Array.from({ length: n }, () => ({ r: 0, i: 0 }));
    for (let r = n - 1; r >= 0; r--) {
      let sum = M[r][n];
      for (let c = r + 1; c < n; c++) {
        sum = Cx.sub(sum, Cx.mul(M[r][c], x[c]));
      }
      x[r] = Cx.abs(M[r][r]) > 1e-15 ? Cx.div(sum, M[r][r]) : { r: 0, i: 0 };
    }
    return x;
  }

  const LED_VF = { red: 1.85, yellow: 2.05, green: 2.2, blue: 3.0 };

  function solveSandboxCircuit(components, opts = {}) {
    const {
      powerOn = true,
      sourceMode = 'dc',
      dcV = 9.0,
      acV = 6.0,
      acFreq = 120
    } = opts;

    const mapNode = id => {
      if (!id) return null;
      if (id === 'sb_vn1' || id === 'sb_vn2' || id === 'sb_vn3') return 'GND';
      if (id === 'sb_vp1' || id === 'sb_vp2' || id === 'sb_vp3') return 'VCC';
      return id;
    };

    const nodeSet = new Set(['VCC']);
    for (let i = 1; i <= 15; i++) nodeSet.add(`sb_n${i}`);
    nodeSet.add('sb_prb_v');
    nodeSet.add('sb_prb_ref');
    const nodes = [...nodeSet];
    const nodeIdx = {};
    nodes.forEach((n, i) => { nodeIdx[n] = i; });
    const N = nodes.length;

    const isAC = sourceMode === 'ac';
    const w = isAC ? 2 * Math.PI * Math.max(acFreq, 1) : 0;
    const Vs = powerOn ? (isAC ? acV : dcV) : 0;
    const rSource = 0.25; // Realistic internal supply impedance

    const ledStates = components.map(() => false);

    function runMNA(withSource, testPair = null, diodesActive = null) {
      const Y = Array.from({ length: N }, () => Array.from({ length: N }, () => ({ r: 0, i: 0 })));
      const Ivec = Array.from({ length: N }, () => ({ r: 0, i: 0 }));

      const stampG = (u, v, g) => {
        const iu = u === 'GND' ? -1 : nodeIdx[u];
        const iv = v === 'GND' ? -1 : nodeIdx[v];
        if (iu >= 0) { Y[iu][iu].r += g.r; Y[iu][iu].i += g.i; }
        if (iv >= 0) { Y[iv][iv].r += g.r; Y[iv][iv].i += g.i; }
        if (iu >= 0 && iv >= 0) {
          Y[iu][iv].r -= g.r; Y[iu][iv].i -= g.i;
          Y[iv][iu].r -= g.r; Y[iv][iu].i -= g.i;
        }
      };
      const stampI = (u, v, cur) => {
        const iu = u === 'GND' ? -1 : nodeIdx[u];
        const iv = v === 'GND' ? -1 : nodeIdx[v];
        if (iu >= 0) { Ivec[iu].r += cur.r; Ivec[iu].i += cur.i; }
        if (iv >= 0) { Ivec[iv].r -= cur.r; Ivec[iv].i -= cur.i; }
      };

      // Leakage to GND so floating islands remain well-conditioned
      for (let i = 0; i < N; i++) Y[i][i].r += 1e-8;

      if (withSource) {
        const gSrc = { r: 1 / rSource, i: 0 };
        stampG('VCC', 'GND', gSrc);
        stampI('VCC', 'GND', { r: Vs / rSource, i: 0 });
      }

      if (testPair) {
        stampI(testPair.pos, testPair.neg, { r: 1, i: 0 });
      }

      components.forEach((c, idx) => {
        const u = mapNode(c.from);
        const v = mapNode(c.to);
        if (!u || !v || u === v) return;

        if (c.kind === 'wire') {
          stampG(u, v, { r: 1 / 0.04, i: 0 });
        } else if (c.kind === 'switch') {
          stampG(u, v, { r: c.closed ? 1 / 0.04 : 1e-9, i: 0 });
        } else if (c.kind === 'resistor' || c.kind === 'pot') {
          const R = Math.max(0.5, Number(c.value) || 1000);
          stampG(u, v, { r: 1 / R, i: 0 });
        } else if (c.kind === 'capacitor') {
          const C = Math.max(1e-12, Number(c.value) || 1e-5);
          if (testPair || !isAC) {
            stampG(u, v, { r: 1e-8, i: 0 });
          } else {
            stampG(u, v, { r: 1e-8, i: w * C });
          }
        } else if (c.kind === 'inductor') {
          const L = Math.max(1e-9, Number(c.value) || 0.047);
          if (testPair || !isAC) {
            stampG(u, v, { r: 1 / 0.5, i: 0 });
          } else {
            const YL = Cx.div({ r: 1, i: 0 }, { r: 0.5, i: w * L });
            stampG(u, v, YL);
          }
        } else if (c.kind === 'led') {
          const on = diodesActive && diodesActive[idx];
          if (on && !testPair) {
            const vf = LED_VF[c.ledColor || 'red'] || 2.0;
            const gOn = 1 / 14;
            stampG(u, v, { r: gOn, i: 0 });
            // Companion battery (+ at u, - at v): current entering u is +vf*gOn
            stampI(u, v, { r: vf * gOn, i: 0 });
          } else {
            stampG(u, v, { r: 1e-7, i: 0 });
          }
        }
      });

      const x = solveComplexLinear(Y, Ivec);
      const V = { GND: { r: 0, i: 0 } };
      nodes.forEach((n, i) => { V[n] = x[i]; });
      return V;
    }

    // Iterative piecewise-linear LED convergence (up to 10 passes)
    let V = runMNA(powerOn, null, ledStates);
    const hasLeds = components.some(c => c.kind === 'led');
    if (powerOn && hasLeds) {
      for (let it = 0; it < 10; it++) {
        let changed = false;
        components.forEach((c, idx) => {
          if (c.kind !== 'led') return;
          const u = mapNode(c.from), v = mapNode(c.to);
          const vf = LED_VF[c.ledColor || 'red'] || 2.0;
          const vd = (V[u]?.r || 0) - (V[v]?.r || 0);
          if (ledStates[idx]) {
            const iLed = (vd - vf) / 14;
            if (iLed <= 1e-5) { ledStates[idx] = false; changed = true; }
          } else if (vd > vf + 0.02) {
            ledStates[idx] = true; changed = true;
          }
        });
        if (!changed) break;
        V = runMNA(powerOn, null, ledStates);
      }
    }

    // Compute per-component branch voltage, current, power, thermal load
    const compResults = {};
    let totalPower = 0;
    let maxHeatRatio = 0;
    let shortCircuit = false;

    components.forEach((c, idx) => {
      const u = mapNode(c.from), v = mapNode(c.to);
      const Vu = V[u] || { r: 0, i: 0 };
      const Vv = V[v] || { r: 0, i: 0 };
      const dV = Cx.sub(Vu, Vv);
      let Icx = { r: 0, i: 0 };
      let P = 0;
      let heatRatio = 0;
      let ledBrightness = 0;
      let ledOverload = false;

      if (c.kind === 'wire') {
        Icx = Cx.mul(dV, { r: 1 / 0.04, i: 0 });
      } else if (c.kind === 'switch') {
        Icx = Cx.mul(dV, { r: c.closed ? 1 / 0.04 : 1e-9, i: 0 });
      } else if (c.kind === 'resistor' || c.kind === 'pot') {
        const R = Math.max(0.5, Number(c.value) || 1000);
        Icx = Cx.mul(dV, { r: 1 / R, i: 0 });
        const Imag = Cx.abs(Icx);
        const Irms = isAC ? Imag / Math.SQRT2 : Imag;
        P = Irms * Irms * R;
        const pRated = c.kind === 'pot' ? 0.5 : 0.25; // 1/4W standard resistor!
        heatRatio = P / pRated;
        totalPower += P;
      } else if (c.kind === 'capacitor') {
        const C = Math.max(1e-12, Number(c.value) || 1e-5);
        Icx = isAC ? Cx.mul(dV, { r: 1e-8, i: w * C }) : { r: 0, i: 0 };
      } else if (c.kind === 'inductor') {
        const L = Math.max(1e-9, Number(c.value) || 0.047);
        const YL = isAC ? Cx.div({ r: 1, i: 0 }, { r: 0.5, i: w * L }) : { r: 1 / 0.5, i: 0 };
        Icx = Cx.mul(dV, YL);
      } else if (c.kind === 'led') {
        const vf = LED_VF[c.ledColor || 'red'] || 2.0;
        if (ledStates[idx] && dV.r > vf) {
          const Idc = (dV.r - vf) / 14;
          const Ieff = isAC ? Idc * 0.5 : Idc;
          Icx = { r: Ieff, i: 0 };
          P = Ieff * vf;
          ledBrightness = clamp(Ieff / 0.020, 0, 1.4); // 20mA = nominal full brightness
          ledOverload = Idc > 0.045; // >45mA risks burnout!
          heatRatio = ledOverload ? Idc / 0.045 : 0;
          totalPower += P;
        }
      }

      if (heatRatio > maxHeatRatio) maxHeatRatio = heatRatio;

      // Signed current magnitude (+ means from -> to in DC)
      const Imag = Cx.abs(Icx);
      const Isigned = (!isAC || c.kind === 'led') ? Icx.r : Imag;
      compResults[c.id] = {
        dV_cx: dV,
        dV: isAC ? Cx.abs(dV) : dV.r,
        I_cx: Icx,
        I: Imag,
        I_signed: Isigned,
        P,
        heatRatio,
        ledBrightness,
        ledOverload,
        ledOn: ledBrightness > 0.03
      };
    });

    const VccVal = V.VCC || { r: 0, i: 0 };
    const Isource = powerOn ? Math.abs((Vs - VccVal.r) / rSource) : 0;
    const IsrcCx = powerOn ? Cx.mul(Cx.sub({ r: Vs, i: 0 }, VccVal), { r: 1 / rSource, i: 0 }) : { r: 0, i: 0 };
    const IsrcMag = Cx.abs(IsrcCx);
    if (powerOn && IsrcMag > 1.2) shortCircuit = true;

    // Equivalent Resistance seen by source (with source off, 1A test current at VCC->GND)
    const VtestSrc = runMNA(false, { pos: 'VCC', neg: 'GND' }, null);
    const ReqSource = Math.max(0, (VtestSrc.VCC?.r || 0));

    // Probe voltage and Req between sb_prb_v and sb_prb_ref (if sb_prb_ref is unconnected, ref is GND)
    const prbRefUsed = components.some(c => c.from === 'sb_prb_ref' || c.to === 'sb_prb_ref');
    const prbVUsed = components.some(c => c.from === 'sb_prb_v' || c.to === 'sb_prb_v');
    const VprbPos = V.sb_prb_v || { r: 0, i: 0 };
    const VprbNeg = prbRefUsed ? (V.sb_prb_ref || { r: 0, i: 0 }) : { r: 0, i: 0 };
    const VprobeCx = Cx.sub(VprbPos, VprbNeg);

    let ReqProbe = ReqSource;
    if (prbVUsed) {
      const refNode = prbRefUsed ? 'sb_prb_ref' : 'GND';
      const VtestPrb = runMNA(false, { pos: 'sb_prb_v', neg: refNode }, null);
      ReqProbe = Math.max(0, (VtestPrb.sb_prb_v?.r || 0) - (prbRefUsed ? (VtestPrb.sb_prb_ref?.r || 0) : 0));
    }

    // Build per-socket voltage map (including bus aliases)
    const socketVoltages = {};
    const allSockets = [
      'sb_vp1', 'sb_vp2', 'sb_vp3', 'sb_vn1', 'sb_vn2', 'sb_vn3',
      'sb_prb_v', 'sb_prb_ref'
    ];
    for (let i = 1; i <= 15; i++) allSockets.push(`sb_n${i}`);
    allSockets.forEach(sid => {
      const ln = mapNode(sid);
      const vc = V[ln] || { r: 0, i: 0 };
      socketVoltages[sid] = {
        cx: vc,
        mag: Cx.abs(vc),
        val: isAC ? Cx.abs(vc) : vc.r
      };
    });

    return {
      nodeVoltages: V,
      socketVoltages,
      compResults,
      Isource: IsrcMag,
      totalPower,
      ReqSource: ReqSource > 1e6 ? Infinity : ReqSource,
      ReqProbe: ReqProbe > 1e6 ? Infinity : ReqProbe,
      VprobeCx,
      VprobeMag: Cx.abs(VprobeCx),
      VprobeDC: VprobeCx.r,
      prbVUsed,
      prbRefUsed,
      maxHeatRatio,
      shortCircuit,
      Vs,
      isAC
    };
  }

  return {
    DEG, K_E, Q_E, Cx, clamp, lerp, fmt, fmtEng,
    rcTransfer, rlTransfer, rlcSeriesSolve, simulateSeriesStep,
    rlcParallelSolve, maxPowerSolve,
    SEMICONDUCTORS, energyGapSolve, fitArrheniusEg,
    LOGIC_GATES, commonBaseSolve, ic555Solve, ic741Solve,
    resistorColorBands, solveSandboxCircuit,
    drawScope, renderPlot
  };
})();

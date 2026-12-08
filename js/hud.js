'use strict';
// ================= HUD (ИЛС) + cockpit, drawn on 2D canvas =================
const HUD = {
  GREEN: '#72ffa0', RED: '#ff4d42', AMBER: '#ffc44d',
  init(cv) { this.cv = cv; this.ctx = cv.getContext('2d'); },
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight;
    if (this.cv.width !== Math.floor(w * dpr) || this.cv.height !== Math.floor(h * dpr)) { this.cv.width = Math.floor(w * dpr); this.cv.height = Math.floor(h * dpr); }
    this.dpr = dpr; this.W = w; this.H = h;
  },
  scr(p) {
    const r = GL.project(p); if (!r) return null;
    return { x: (r[0] * 0.5 + 0.5) * this.W, y: (0.5 - r[1] * 0.5) * this.H, d: r[2], on: Math.abs(r[0]) < 1 && Math.abs(r[1]) < 1 };
  },
  font(sz, w = 700) { return `${w} ${Math.round(sz)}px "Segoe UI",Roboto,Arial,sans-serif`; },
  mono(sz) { return `700 ${Math.round(sz)}px Consolas,"Courier New",monospace`; },
  clear() { this.resize(); const c = this.ctx; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, this.W, this.H); },

  draw(dt) {
    this.clear();
    const c = this.ctx, W = this.W, H = this.H, P = G.player;
    if (!P) return;
    const S = Input.touchUI ? Math.max(Math.min(W, H) / 720, 0.72) : Math.min(W, H) / 720; this.S = S; this.top = YSDK.safeTop ? YSDK.safeTop() : 0;
    const fp = G.view === 'fp' && !P.dead, la = G.lookAmt || 0;
    if (!P.dead) {
      if (la < 1) { c.globalAlpha = 1 - la; this.symbology(c, W, H, S, P, fp); c.globalAlpha = 1; }
      if (Input.touchUI) { c.fillStyle = 'rgba(0,10,5,0.45)'; c.beginPath(); c.arc(W - 36 * S, 92 * S + this.top, 28 * S, 0, 7); c.fill(); this.dmgDiagram(c, W - 36 * S, 90 * S + this.top, 20 * S, P); }
      else { c.fillStyle = 'rgba(0,10,5,0.45)'; c.beginPath(); c.arc(56 * S, 118 * S, 46 * S, 0, 7); c.fill(); this.dmgDiagram(c, 56 * S, 116 * S, 34 * S, P); }
      if (fp && G.cracks.length) {
        c.save(); c.strokeStyle = 'rgba(235,245,255,0.55)'; c.lineWidth = 1.3;
        for (const k of G.cracks) { const ox = k.x * W, oy = k.y * H; c.beginPath(); for (const l of k.lines) { c.moveTo(ox, oy); for (const pt of l) c.lineTo(ox + pt[0] * S, oy + pt[1] * S); } c.stroke(); c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.arc(ox, oy, 5 * S, 0, 7); c.fill(); }
        c.restore();
      }
    }
    this.texts(c, W, H, S, P);
    { const mr = this.mapRect(); if (mr && G.mapView) this.mapFrame(c, mr, S, P); }
    if (!P.dead && G.faults && G.faults.length && G.state === 'play') this.faultList(c, W, H, S);
    // vignettes
    if (G.dmgFlash > 0 || (P.hp < P.spec.hp * 0.3 && !P.dead)) {
      const a = Math.max(G.dmgFlash * 0.6, P.hp < P.spec.hp * 0.3 && !P.dead ? (0.18 + 0.12 * Math.sin(G.t * 6)) : 0);
      const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
      g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, `rgba(200,0,0,${a})`); c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
    if (!P.dead && (G.wound || 0) > 0.35) {
      const w = G.wound, pulse = 0.5 + 0.5 * Math.sin(G.t * (3 + w * 3));
      const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * (0.45 - 0.2 * w), W / 2, H / 2, Math.max(W, H) * 0.7);
      g.addColorStop(0, 'rgba(60,0,0,0)'); g.addColorStop(1, `rgba(90,0,0,${0.35 + 0.35 * w * pulse})`); c.fillStyle = g; c.fillRect(0, 0, W, H);
      if (w > 0.75) { c.fillStyle = `rgba(30,25,25,${0.12 + 0.12 * pulse})`; c.fillRect(0, 0, W, H); }
    }
    // G-force: tunnel vision and blackout
    if (!P.dead && (G.gStress > 0.25 || G.gloc > 0)) {
      const k = G.gloc > 0 ? 1 : clamp((G.gStress - 0.25) / 0.75, 0, 1), M2 = Math.max(W, H);
      const inner = M2 * (0.55 - 0.47 * k), outer = inner + M2 * (0.3 - 0.12 * k);
      c.fillStyle = `rgba(70,70,70,${0.3 * k})`; c.fillRect(0, 0, W, H);
      const g = c.createRadialGradient(W / 2, H / 2, inner, W / 2, H / 2, outer);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${0.55 + 0.45 * k})`); c.fillStyle = g; c.fillRect(0, 0, W, H);
      if (G.gloc > 0) {
        const a = G.gloc > 2.6 ? (3 - G.gloc) / 0.4 : G.gloc < 0.8 ? G.gloc / 0.8 : 1;
        c.fillStyle = `rgba(0,0,0,${clamp(a, 0, 1)})`; c.fillRect(0, 0, W, H);
        c.globalAlpha = 0.55 * clamp(a, 0, 1); c.fillStyle = '#c9d2d8'; c.font = this.font(20 * S, 800); c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(T('glocTxt'), W / 2, H / 2); c.globalAlpha = 1;
      }
    }
    // steering cursor
    if (!P.dead && Input.mode === 'mouse' && Input.locked && G.state === 'play') {
      const m = this.scr(V.madd(G.cam.pos, Input.aim, 1000));
      if (m) { c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 2; c.beginPath(); c.arc(m.x, m.y, 11 * S, 0, 7); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(m.x, m.y, 2, 0, 7); c.fill(); }
    }
    if (!P.dead && Input.mode === 'mouse' && !Input.locked && Input.mouseMoved && !Input.touchUI && G.state === 'play') {
      c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1.5;
      c.beginPath(); c.arc(Input.mx, Input.my, 9 * S, 0, Math.PI * 2); c.stroke();
      c.setLineDash([4, 6]); c.beginPath(); c.moveTo(W / 2, H / 2); c.lineTo(Input.mx, Input.my); c.stroke(); c.setLineDash([]);
    }
  },

  cockpit(c, W, H, S, P) {
    const top = H * (Input.touchUI ? 0.9 : W > H ? 0.80 : 0.84), cx = W / 2;
    const sx = G.shake * 3 * Math.sin(G.t * 50), sy = G.shake * 3 * Math.cos(G.t * 43);
    c.save(); c.translate(sx, sy);
    // windshield posts
    const post = (x0, x1, s) => {
      c.beginPath(); c.moveTo(x0, top + 5); c.lineTo(x0 + s * 9 * S, top + 5); c.quadraticCurveTo(x1 + s * 16 * S, H * 0.35, x1 + s * 20 * S, -10); c.lineTo(x1, -10); c.quadraticCurveTo(x1 - s * 4 * S, H * 0.35, x0, top + 5); c.closePath();
      c.fillStyle = '#1a1e22'; c.fill(); c.strokeStyle = 'rgba(120,135,150,0.35)'; c.lineWidth = 1.2; c.stroke();
    };
    post(W * 0.25, W * 0.1, -1); post(W * 0.75, W * 0.9, 1);
    // side canopy rails
    c.fillStyle = '#121518';
    c.beginPath(); c.moveTo(0, top - H * 0.05); c.lineTo(W * 0.06, top); c.lineTo(0, top + 20); c.fill();
    c.beginPath(); c.moveTo(W, top - H * 0.05); c.lineTo(W * 0.94, top); c.lineTo(W, top + 20); c.fill();
    // HUD combiner frame
    const hw = Math.min(W * 0.12, H * 0.2), hh = H * 0.3;
    c.strokeStyle = 'rgba(40,46,52,0.9)'; c.lineWidth = 4 * S;
    c.beginPath(); c.moveTo(cx - hw, top - H * 0.03); c.lineTo(cx - hw * 0.9, top - H * 0.03 - hh); c.moveTo(cx + hw, top - H * 0.03); c.lineTo(cx + hw * 0.9, top - H * 0.03 - hh); c.stroke();
    c.fillStyle = 'rgba(120,255,170,0.02)';
    c.beginPath(); c.moveTo(cx - hw, top - H * 0.03); c.lineTo(cx - hw * 0.9, top - H * 0.03 - hh); c.lineTo(cx + hw * 0.9, top - H * 0.03 - hh); c.lineTo(cx + hw, top - H * 0.03); c.fill();
    // dashboard
    const g = c.createLinearGradient(0, top - H * 0.05, 0, H);
    g.addColorStop(0, '#2c3238'); g.addColorStop(0.25, '#1f2328'); g.addColorStop(1, '#0f1113');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(0, H); c.lineTo(0, top + H * 0.035); c.quadraticCurveTo(W * 0.15, top, W * 0.32, top);
    c.lineTo(cx - hw - 10 * S, top); c.lineTo(cx - hw + 6 * S, top - H * 0.035); c.lineTo(cx + hw - 6 * S, top - H * 0.035); c.lineTo(cx + hw + 10 * S, top);
    c.lineTo(W * 0.68, top); c.quadraticCurveTo(W * 0.85, top, W, top + H * 0.035); c.lineTo(W, H); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(160,175,190,0.35)'; c.lineWidth = 1.5; c.stroke();
    // instruments
    const ih = H - top, r = Math.min(ih * 0.36, W * 0.055), y = top + ih * 0.52;
    const kmh = P.speed * 3.6, alt = P.p[1];
    if (!Input.touchUI) { this.dial(c, W * 0.1, y, r, kmh / 1500, Math.round(kmh), T('kmh'), S); this.attitude(c, W * 0.215, y, r, P); }
    if (!Input.touchUI) this.dmgDiagram(c, W * 0.69, y - r * 0.05, r * 0.72, P);
    if (Input.touchUI) { c.restore(); return; }
    this.dial(c, W * 0.785, y, r, (alt % 1000) / 1000, Math.round(alt), T('m'), S, alt / 10000);
    // weapon / status panel
    const px = W * 0.88, pw = Math.min(W * 0.1, 140 * S);
    c.fillStyle = '#0b0d0e'; c.strokeStyle = '#3a4148'; c.lineWidth = 1.5;
    this.rr(c, px - pw / 2, y - r, pw, r * 2, 6 * S); c.fill(); c.stroke();
    const fs = Math.max(9, r * 0.22);
    c.font = this.mono(fs); c.textAlign = 'left'; c.textBaseline = 'middle';
    const mx = P.spec.missiles, d = Math.min(pw / (mx + 1), r * 0.3);
    for (let i = 0; i < mx; i++) { c.beginPath(); c.arc(px - pw / 2 + d * (i + 0.9), y - r * 0.6, d * 0.32, 0, 7); c.fillStyle = i < P.missiles ? '#4dff88' : '#203026'; c.fill(); }
    c.fillStyle = '#9fb3a6'; c.fillText(T('flares') + ' ' + P.flares, px - pw / 2 + 6 * S, y - r * 0.15);
    const hp = P.hp / P.spec.hp;
    c.fillStyle = '#20262a'; c.fillRect(px - pw / 2 + 6 * S, y + r * 0.2, pw - 12 * S, r * 0.18);
    c.fillStyle = hp > 0.5 ? '#4dff88' : hp > 0.25 ? '#ffc44d' : '#ff4d42'; c.fillRect(px - pw / 2 + 6 * S, y + r * 0.2, (pw - 12 * S) * hp, r * 0.18);
    // warning lamps
    const lamp = (lx, txt, on, col) => {
      c.fillStyle = on ? col : '#2a1a18'; this.rr(c, lx - pw * 0.24, y + r * 0.5, pw * 0.46, r * 0.38, 3); c.fill();
      c.fillStyle = on ? '#000' : '#5a3a36'; c.font = this.font(Math.max(8, r * 0.17)); c.textAlign = 'center'; c.fillText(txt, lx, y + r * 0.69);
    };
    lamp(px - pw * 0.25, T('missileW'), G.incoming && (G.t * 6 | 0) % 2 === 0, '#ff3b30');
    lamp(px + pw * 0.25, T('pullUp'), this.lowAlt, '#ffb020');
    c.restore();
  },
  dial(c, x, y, r, frac, val, unit, S, frac2) {
    c.fillStyle = '#0b0d0e'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    c.strokeStyle = '#4a525a'; c.lineWidth = 2; c.stroke();
    c.strokeStyle = '#cfd6dc'; c.lineWidth = 1;
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i / 10 * Math.PI * 2; c.beginPath(); c.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78); c.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92); c.stroke(); }
    if (frac2 !== undefined) { const a2 = -Math.PI / 2 + frac2 * Math.PI * 2; c.strokeStyle = '#ffb020'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a2) * r * 0.45, y + Math.sin(a2) * r * 0.45); c.stroke(); }
    const a = -Math.PI / 2 + frac * Math.PI * 2;
    c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8); c.stroke();
    c.fillStyle = '#e8eef2'; c.font = this.mono(r * 0.3); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(val, x, y + r * 0.42);
    c.fillStyle = '#8a959e'; c.font = this.font(r * 0.17, 600); c.fillText(unit, x, y - r * 0.38);
  },
  attitude(c, x, y, r, P) {
    const f = P.fwd(), rt = P.right(), u = P.up();
    const pitch = Math.asin(clamp(f[1], -1, 1)), bank = Math.atan2(-rt[1], u[1]);
    c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip();
    c.translate(x, y); c.rotate(-bank);
    const off = pitch * r * 1.6;
    c.fillStyle = '#3d86c6'; c.fillRect(-r * 2, -r * 3 + off, r * 4, r * 3);
    c.fillStyle = '#7a5532'; c.fillRect(-r * 2, off, r * 4, r * 3);
    c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-r, off); c.lineTo(r, off); c.stroke();
    c.restore();
    c.strokeStyle = '#ffcf33'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - r * 0.6, y); c.lineTo(x - r * 0.2, y); c.lineTo(x - r * 0.1, y + r * 0.12); c.moveTo(x + r * 0.6, y); c.lineTo(x + r * 0.2, y); c.lineTo(x + r * 0.1, y + r * 0.12); c.stroke();
    c.strokeStyle = '#4a525a'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
  },
  radar(c, x, y, r, P, round) {
    const f = P.fwd(), psi = Math.atan2(f[0], -f[2]), range = 7000;
    const sn = Math.sin(psi), cs = Math.cos(psi);
    c.save();
    c.fillStyle = round ? 'rgba(0,20,10,0.55)' : '#03110a'; c.strokeStyle = '#2c5a3e'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke(); c.clip();
    c.strokeStyle = 'rgba(80,200,120,0.3)'; c.lineWidth = 1;
    c.beginPath(); c.arc(x, y, r * 0.5, 0, 7); c.stroke(); c.beginPath(); c.moveTo(x, y - r); c.lineTo(x, y + r); c.moveTo(x - r, y); c.lineTo(x + r, y); c.stroke();
    const sweep = (G.t * 2) % (Math.PI * 2);
    c.fillStyle = 'rgba(80,255,140,0.08)'; c.beginPath(); c.moveTo(x, y); c.arc(x, y, r, sweep - 0.5, sweep); c.fill();
    const blip = (p, col, sz) => {
      const dx = p[0] - P.p[0], dz = p[2] - P.p[2];
      const fw = dx * sn - dz * cs, rg = dx * cs + dz * sn;
      let bx = rg / range * r, by = -fw / range * r; const l = Math.hypot(bx, by);
      if (l > r * 0.95) { bx *= r * 0.95 / l; by *= r * 0.95 / l; }
      c.fillStyle = col; c.fillRect(x + bx - sz / 2, y + by - sz / 2, sz, sz);
    };
    for (const e of G.enemies) if (e.live) blip(e.p, e === G.lock.cand ? '#ffffff' : '#ff6a50', e.kind === 'bomber' ? 6 : 4);
    for (const m of G.missiles) if (!m.pl) blip(m.p, '#ffd040', 3);
    c.fillStyle = '#72ffa0'; c.beginPath(); c.moveTo(x, y - 5); c.lineTo(x - 4, y + 4); c.lineTo(x + 4, y + 4); c.fill();
    c.restore();
  },

  symbology(c, W, H, S, P, fp) {
    const col = this.GREEN, f = P.fwd(), cp = G.cam.pos;
    c.save();
    c.strokeStyle = col; c.fillStyle = col; c.lineWidth = Math.max(1.4, 1.6 * S);
    c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 2;
    const bs = this.scr(V.madd(cp, f, 2000)) || { x: W / 2, y: H / 2 };
    const cx = bs.x, cy = bs.y;
    // boresight cross
    const k = 14 * S;
    c.beginPath(); c.moveTo(cx - k * 1.6, cy); c.lineTo(cx - k * 0.5, cy); c.moveTo(cx + k * 0.5, cy); c.lineTo(cx + k * 1.6, cy); c.moveTo(cx, cy - k * 0.5); c.lineTo(cx, cy - k * 1.2); c.stroke();
    c.beginPath(); c.arc(cx, cy, 2, 0, 7); c.fill();
    // missile seeker zone
    const fovy = G.cam.fov, rz = Math.tan(0.42) / Math.tan(fovy / 2) * H / 2;
    c.globalAlpha = 0.35; c.setLineDash([6 * S, 8 * S]); c.beginPath(); c.arc(cx, cy, rz, 0, 7); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    // pitch ladder
    const hd = V.norm([f[0], 0, f[2]]); const side = V.norm(V.cross(hd, [0, 1, 0]));
    const pitchDeg = Math.asin(clamp(f[1], -1, 1)) * 180 / Math.PI;
    c.font = this.mono(11 * S); c.textBaseline = 'middle';
    c.save(); c.beginPath(); c.rect(W * 0.25, H * 0.12, W * 0.5, H * 0.62); c.clip();
    for (let a = -80; a <= 80; a += 10) {
      if (Math.abs(a - pitchDeg) > 32 || (Input.touchUI && a !== 0)) continue;
      const ar = a * Math.PI / 180;
      const dir = V.add(V.mul(hd, Math.cos(ar)), [0, Math.sin(ar), 0]);
      const cen = V.madd(cp, dir, 1000);
      const p1 = this.scr(V.madd(cen, side, -95)), p2 = this.scr(V.madd(cen, side, -30)), p3 = this.scr(V.madd(cen, side, 30)), p4 = this.scr(V.madd(cen, side, 95));
      if (!p1 || !p4 || !p2 || !p3) continue;
      if (a === 0) { const q1 = this.scr(V.madd(cen, side, -220)), q4 = this.scr(V.madd(cen, side, 220)); if (q1 && q4) { c.beginPath(); c.moveTo(q1.x, q1.y); c.lineTo(p2.x, p2.y); c.moveTo(p3.x, p3.y); c.lineTo(q4.x, q4.y); c.stroke(); } continue; }
      if (a < 0) c.setLineDash([5 * S, 4 * S]);
      c.beginPath(); c.moveTo(p1.x, p1.y); c.lineTo(p2.x, p2.y); c.moveTo(p3.x, p3.y); c.lineTo(p4.x, p4.y); c.stroke(); c.setLineDash([]);
      c.textAlign = 'right'; c.fillText(Math.abs(a), p1.x - 4, p1.y); c.textAlign = 'left'; c.fillText(Math.abs(a), p4.x + 4, p4.y);
    }
    c.restore();
    // heading tape
    if (!Input.touchUI) {
    const psi = (Math.atan2(f[0], -f[2]) * 180 / Math.PI + 360) % 360, ty = H * 0.075, tw = Math.min(W * 0.3, 300 * S);
    c.font = this.mono(12 * S); c.textAlign = 'center';
    c.beginPath();
    for (let dg = Math.floor((psi - 30) / 5) * 5; dg <= psi + 30; dg += 5) {
      const x = W / 2 + (dg - psi) / 30 * tw / 2; const big = dg % 10 === 0;
      c.moveTo(x, ty); c.lineTo(x, ty + (big ? 9 : 5) * S);
      if (dg % 30 === 0) { const v = ((dg % 360) + 360) % 360; const cd = LANG === 'ru' ? ['С', 'В', 'Ю', 'З'] : ['N', 'E', 'S', 'W']; c.fillText(v % 90 === 0 ? cd[v / 90] : String(v / 10).padStart(2, '0'), x, ty - 9 * S); }
    }
    c.stroke();
    c.beginPath(); c.moveTo(W / 2, ty + 12 * S); c.lineTo(W / 2 - 5 * S, ty + 19 * S); c.lineTo(W / 2 + 5 * S, ty + 19 * S); c.closePath(); c.fill();
    }
    // speed & altitude
    const mini = Input.touchUI, bx = mini ? Math.min(W * 0.2, 200 * S) : Math.min(W * 0.22, 260 * S), by = H * 0.42;
    c.font = this.mono(18 * S);
    const box = (x, txt, lab, al) => {
      c.strokeRect(x - 42 * S, by - 14 * S, 84 * S, 28 * S); c.textAlign = 'center'; c.fillText(txt, x, by);
      c.font = this.mono(11 * S); c.fillText(lab, x, by - 24 * S); c.font = this.mono(18 * S); void al;
    };
    box(W / 2 - bx, Math.round(P.speed * 3.6), 'V ' + T('kmh'));
    box(W / 2 + bx, Math.round(P.p[1]), 'H ' + T('m'));
    c.font = this.mono(12 * S); c.textAlign = 'center';
    const ag = P.p[1] - World.ground(P.p[0], P.p[2]);
    if (!mini) c.fillText((LANG === 'ru' ? 'Р ' : 'R ') + Math.round(ag), W / 2 + bx, by + 26 * S);
    if (!mini) c.fillText((P.thr > 0.92 ? T('ab') : (LANG === 'ru' ? 'РУД ' : 'THR ') + Math.round(P.thr * 100) + '%'), W / 2 - bx, by + 26 * S);
    c.fillStyle = G.gload > 6 ? this.RED : col; if (!mini || G.gload > 6) c.fillText('G ' + G.gload.toFixed(1), W / 2 - bx, by + (mini ? 26 : 44) * S);
    if (G.gStress > 0.03) { c.strokeRect(W / 2 - bx - 30 * S, by + 54 * S, 60 * S, 5 * S); c.fillStyle = G.gStress > 0.6 ? this.RED : this.AMBER; c.fillRect(W / 2 - bx - 30 * S, by + 54 * S, 60 * S * clamp(G.gStress, 0, 1), 5 * S); }
    c.fillStyle = col;
    // throttle bar
    if (!mini) { c.strokeRect(W / 2 - bx - 58 * S, by - 40 * S, 6 * S, 80 * S); c.fillRect(W / 2 - bx - 58 * S, by + 40 * S - 80 * S * P.thr, 6 * S, 80 * S * P.thr); }
    // weapons line
    const wy = fp ? H * 0.69 : H * 0.86;
    c.font = this.mono(13 * S); c.textAlign = 'center';
    const heatTxt = G.overheat ? T('overheat') : T('gun') + ' ' + P.ammo + ' ' + '▮'.repeat(Math.round((100 - G.heat) / 20));
    if (!mini) c.fillText(T('rocket') + ' ×' + P.missiles + '     ' + heatTxt + '     ' + T('flares') + ' ' + P.flares, W / 2, wy);
    else if (G.overheat) c.fillText(T('overheat'), W / 2, H * 0.6);
    // pipper (gun lead)
    let pipT = null, pd = 1e9;
    for (const e of G.enemies) {
      if (!e.live) continue; const d = V.dist(e.p, P.p); if (d > 1600) continue;
      if (V.dot(f, V.norm(V.sub(e.p, P.p))) < 0.85) continue;
      if (d < pd) { pd = d; pipT = e; }
    }
    if (pipT) {
      const t = pd / 1050, ap = V.add(pipT.p, V.mul(V.sub(pipT.vel, P.vel), t));
      const s = this.scr(V.add(cp, V.mul(V.norm(V.sub(ap, P.p)), 1500)));
      if (s) { c.beginPath(); c.arc(s.x, s.y, 16 * S, 0, 7); c.stroke(); c.beginPath(); c.arc(s.x, s.y, 2.5, 0, 7); c.fill(); c.font = this.mono(11 * S); c.textAlign = 'left'; c.fillText((pd / 1000).toFixed(2), s.x + 20 * S, s.y); }
    }
    // targets
    for (const e of G.enemies) {
      if (!e.live) continue;
      const s = this.scr(e.p), d = V.dist(e.p, P.p);
      const isC = e === G.lock.cand, isA = G.assist && G.assist.e === e;
      const tc = isC && G.lock.locked ? this.RED : '#ff8a6a';
      if (s && s.on) {
        const sz = Math.max(9 * S, Math.min(40 * S, 9000 / d * S)) * (e.kind === 'bomber' ? 1.6 : 1);
        c.strokeStyle = tc; c.lineWidth = Math.max(1.4, 1.5 * S);
        c.strokeRect(s.x - sz, s.y - sz, sz * 2, sz * 2);
        if (isA) { c.strokeStyle = '#ffffff'; c.lineWidth = 3; const q = sz + 6 * S, l = 8 * S; c.beginPath(); for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(s.x + dx * q, s.y + dy * (q - l)); c.lineTo(s.x + dx * q, s.y + dy * q); c.lineTo(s.x + dx * (q - l), s.y + dy * q); } c.stroke(); c.strokeStyle = tc; c.lineWidth = Math.max(1.4, 1.5 * S); }
        if (isC) {
          c.font = this.mono(11 * S); c.fillStyle = tc; c.textAlign = 'left'; c.fillText((d / 1000).toFixed(1) + T('km'), s.x + sz + 4, s.y - sz + 6 * S);
          if (G.lock.locked) {
            c.beginPath(); c.moveTo(s.x, s.y - sz * 1.7); c.lineTo(s.x + sz * 1.7, s.y); c.lineTo(s.x, s.y + sz * 1.7); c.lineTo(s.x - sz * 1.7, s.y); c.closePath(); c.stroke();
            if ((G.t * 4 | 0) % 2 === 0) { c.font = this.mono(15 * S); c.textAlign = 'center'; c.fillText(T('lock') + ' · ' + T('launch'), cx, cy + 70 * S); }
          } else {
            const pr = clamp(G.lock.t / P.spec.lock, 0, 1), rr = lerp(60, sz * 1.4, pr) * (1);
            c.beginPath(); c.arc(s.x, s.y, rr, 0, Math.PI * 2 * pr); c.stroke();
          }
        }
      } else {
        // off-screen arrow
        const rel = V.sub(e.p, cp), dx = V.dot(rel, GL.camR), dy = V.dot(rel, GL.camU);
        const ang = Math.atan2(-dy, dx), rx = W * 0.36, ry = H * 0.32;
        const ax = W / 2 + Math.cos(ang) * rx, ay = H / 2 + Math.sin(ang) * ry;
        c.save(); c.translate(ax, ay); c.rotate(ang); c.fillStyle = e.kind === 'bomber' ? this.AMBER : '#ff6a50';
        c.beginPath(); c.moveTo(12 * S, 0); c.lineTo(-6 * S, -7 * S); c.lineTo(-6 * S, 7 * S); c.closePath(); c.fill(); c.restore();
      }
    }
    // wingman marker
    for (const a of G.allies || []) {
      if (!a.live) continue; const sa = this.scr(a.p); if (!sa || !sa.on) continue;
      c.strokeStyle = '#7ec8ff'; c.fillStyle = '#7ec8ff'; c.lineWidth = 1.5; const z = 8 * S;
      c.beginPath(); c.moveTo(sa.x, sa.y - z); c.lineTo(sa.x + z, sa.y); c.lineTo(sa.x, sa.y + z); c.lineTo(sa.x - z, sa.y); c.closePath(); c.stroke();
      c.font = this.mono(11 * S); c.textAlign = 'left'; c.fillText(a.call || 'С-2', sa.x + z + 3, sa.y);
    }
    c.strokeStyle = col; c.fillStyle = col;
    // incoming missiles
    if (G.incoming) {
      for (const m of G.missiles) {
        if (m.target !== P) continue;
        const rel = V.sub(m.p, cp), dx = V.dot(rel, GL.camR), dy = V.dot(rel, GL.camU), ang = Math.atan2(-dy, dx);
        c.save(); c.translate(cx, cy); c.rotate(ang); c.fillStyle = this.RED;
        c.beginPath(); c.moveTo(110 * S, 0); c.lineTo(92 * S, -10 * S); c.lineTo(92 * S, 10 * S); c.closePath(); c.fill(); c.restore();
      }
    }
    if (G.assist && (G.t * 4 | 0) % 2 === 0) { c.font = this.mono(14 * S); c.textAlign = 'center'; c.fillStyle = '#ffffff'; c.fillText(T('onTarget'), cx, cy + 46 * S); c.fillStyle = col; }
    c.font = this.font(15 * S, 800); c.textAlign = 'center';
    G.hitTexts.forEach((h, i) => { c.globalAlpha = clamp(h.t * 2, 0, 1); c.fillStyle = h.col; c.fillText(h.txt, cx, cy + (96 + i * 20) * S); });
    c.globalAlpha = 1; c.fillStyle = col;
    // hit marker
    if (G.hitMark > 0) {
      c.strokeStyle = '#fff'; c.lineWidth = 2; const h = 10 * S, g = 5 * S;
      c.beginPath(); c.moveTo(cx - h - g, cy - h - g); c.lineTo(cx - g, cy - g); c.moveTo(cx + h + g, cy - h - g); c.lineTo(cx + g, cy - g); c.moveTo(cx - h - g, cy + h + g); c.lineTo(cx - g, cy + g); c.moveTo(cx + h + g, cy + h + g); c.lineTo(cx + g, cy + g); c.stroke();
    }
    this.lowAlt = G.lowAlt;
    if (G.nearBase || P.onGround) {
      const a = World.AB, y = World.ABH + 0.5;
      const pts = [[a[0] - 30, y, a[1] - 1300], [a[0] + 30, y, a[1] - 1300], [a[0] + 30, y, a[1] + 1300], [a[0] - 30, y, a[1] + 1300]].map(p => GL.project(p));
      if (!P.onGround && pts.every(p => p)) {
        c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.setLineDash([8, 6]); c.beginPath();
        pts.forEach((p, i) => { const x = (p[0] * 0.5 + 0.5) * W, yy = (0.5 - p[1] * 0.5) * H; i ? c.lineTo(x, yy) : c.moveTo(x, yy); }); c.closePath(); c.stroke(); c.setLineDash([]);
      }
      const d = Math.hypot(P.p[0] - a[0], P.p[2] - a[1]);
      c.font = this.font(14 * S, 800); c.textAlign = 'center'; c.fillStyle = '#ffffff';
      if (!P.onGround && !G.auto) {
        const tips = [T('runwayTxt') + ' ' + (d / 1000).toFixed(1) + ' ' + T('km')];
        tips.push(P.gear ? T('gearIsDown') : T('gearIsUp') + (Input.touchUI ? '' : ' [G]'));
        if (P.speed > 125) tips.push(T('slowDown'));
        if (!G.auto && !Input.touchUI) tips.push(T('autoHint'));
        c.fillText(tips.join('   ·   '), W / 2, H * (Input.touchUI ? 0.24 : 0.3));
        const ap = G.approach(P);
        if (ap.s > -200 && ap.s < 9000 && Math.abs(ap.lat) < 1500 && P.fwd()[2] * -ap.side > 0.5) {
          const tol = 12 + Math.max(0, ap.s) * 0.012, cue = [];
          cue.push(ap.dAlt > tol ? T('glideHi') : ap.dAlt < -tol ? T('glideLo') : T('glideOk'));
          const lt = 15 + Math.max(0, ap.s) * 0.01;
          if (ap.lat * ap.side > lt) cue.push(T('latL')); else if (ap.lat * ap.side < -lt) cue.push(T('latR'));
          c.fillStyle = Math.abs(ap.dAlt) <= tol ? '#7dffa0' : '#ffd27a';
          c.font = this.font(16 * S, 800);
          c.fillText(cue.join('   '), W / 2, H * (Input.touchUI ? 0.24 : 0.3) + 24 * S);
        }
      } else if (G.service > 0 && !G.serviced) {
        const pw = 260 * S, k = clamp(G.service / 8, 0, 1);
        c.fillText(T('serviceTxt') + ' ' + Math.round(k * 100) + '%', W / 2, H * 0.3);
        c.strokeStyle = '#fff'; c.strokeRect(W / 2 - pw / 2, H * 0.3 + 14 * S, pw, 8 * S); c.fillRect(W / 2 - pw / 2, H * 0.3 + 14 * S, pw * k, 8 * S);
      } else if (G.serviced) c.fillText(T('readyTxt'), W / 2, H * 0.3);
      else c.fillText(T('brakeTxt'), W / 2, H * 0.3);
    }
    c.restore();
  },

  texts(c, W, H, S, P) {
    c.save();
    c.textBaseline = 'middle'; c.shadowColor = 'rgba(0,0,0,0.7)'; c.shadowBlur = 4;
    // top-left status
    c.translate(0, this.top || 0);
    c.font = this.font(15 * S); c.textAlign = 'left'; c.fillStyle = '#fff';
    if (Input.touchUI) c.font = this.font(13 * S);
    c.fillText(Input.touchUI ? T('wave') + ' ' + G.wave + ' · ' + G.score + ' · ' + T('enemies') + ' ' + G.enemies.filter(e => e.live).length + '' : T('wave') + ' ' + G.wave + '   ' + T('score').toUpperCase() + ' ' + G.score + '   ' + T('kills').toUpperCase() + ' ' + G.kills, 16 * S, 22 * S);
    c.textAlign = 'right'; const alive = G.enemies.filter(e => e.live).length; if (Input.touchUI) c.textAlign = 'left';
    if (!Input.touchUI) c.fillText(T('enemies') + ': ' + alive, W - 16 * S, 22 * S);
    c.translate(0, -(this.top || 0));
    if (!P.dead) {
      const big = (txt, y, col) => { c.font = this.font(26 * S, 800); c.textAlign = 'center'; c.fillStyle = col; c.fillText(txt, W / 2, y); };
      if (G.incoming) {
        if ((G.t * 5 | 0) % 2 === 0) big(T('missileW') + '!', H * 0.17, this.RED);
        let nd = 1e9; for (const m of G.missiles) if (m.target === P) nd = Math.min(nd, V.dist(m.p, P.p));
        if (nd < 5000) { c.font = this.font(14 * S, 800); c.fillStyle = nd < 2500 ? '#ffd24a' : '#ffb0a0'; c.fillText((nd / 1000).toFixed(1) + ' ' + T('km') + (nd < 2500 ? '  ·  ' + T('mslHint') : ''), W / 2, H * 0.17 + 26 * S); }
      }
      if (this.lowAlt && (G.t * 4 | 0) % 2 === 0) big(T('pullUp') + '!', H * 0.22, this.AMBER);
      if (G.outT > 0) big(T('bounds'), H * 0.27, this.AMBER);
      if (G.autoPull) big(T('autoPull'), H * 0.27, this.AMBER);
      if (G.auto || G.autoTO) {
        const au = G.auto, ph = !au ? T('apTO') : au.ph === 'climb' ? T('apClimb') : au.ph === 'entry' ? T('apEntry') + ' · ' + ((au.dist || 0) / 1000).toFixed(1) + ' ' + T('km') : T('apFinal') + ' · ' + Math.max(0, G.approach(P).s / 1000).toFixed(1) + ' ' + T('km');
        c.font = this.font(15 * S, 800); c.textAlign = 'center'; c.fillStyle = '#7dffa0'; c.fillText('⟲ ' + T('apTag') + ': ' + ph + (Input.touchUI ? '' : '   [L]'), W / 2, Input.touchUI ? H * 0.585 : H * 0.125 + (this.top || 0));
      }
      if (G.critical && (G.t * 3 | 0) % 2 === 0) { big(T('ejectHud') + (Input.touchUI ? '' : '  [J]'), H * 0.33, this.RED); }
      if (G.onTail && !G.cobra && G.cobraCD <= 0 && (G.t * 2.5 | 0) % 2 === 0) big(T('tailHud') + (Input.touchUI ? '' : '  [B]'), H * 0.39, this.AMBER);
    } else {
      c.font = this.font(30 * S, 800); c.textAlign = 'center'; c.fillStyle = this.RED;
      c.fillText(G.deathCause === 'crash' ? T('crashed') : G.deathCause === 'eject' ? T('ejectedHud') : G.deathCause === 'pilot' ? T('pilotDead') : T('shot'), W / 2, H * 0.3);
    }
    // radio
    if (Radio.cur) {
      const it = Radio.cur, ri = it.v.who === 'ri', txt = Radio.text(it);
      const a = clamp(it.t * 6, 0, 1) * clamp((it.dur - it.t) * 3, 0, 1);
      c.globalAlpha = a; c.font = this.font(16 * S, 800);
      const tag = ri ? (LANG === 'ru' ? 'РИ' : 'VWS') : (LANG === 'ru' ? 'РП' : 'GND');
      if (Input.touchUI) c.font = this.font(13 * S, 800);
      const tw = c.measureText(txt).width, pw = tw + 64 * S, py = (Input.touchUI ? 62 * S : 89 * S) + (this.top || 0);
      c.shadowBlur = 0; c.fillStyle = 'rgba(5,10,14,0.72)'; this.rr(c, W / 2 - pw / 2, py - 15 * S, pw, 30 * S, 8 * S); c.fill();
      c.fillStyle = ri ? '#ffb020' : '#56c8ff'; this.rr(c, W / 2 - pw / 2 + 5 * S, py - 10 * S, 40 * S, 20 * S, 5 * S); c.fill();
      c.fillStyle = '#081016'; c.font = this.font(12 * S, 900); c.textAlign = 'center'; c.fillText(tag, W / 2 - pw / 2 + 25 * S, py + 1);
      c.font = this.font((Input.touchUI ? 13 : 16) * S, 800); c.fillStyle = ri ? '#ffd27a' : '#bfe9ff'; c.textAlign = 'left'; c.fillText(txt, W / 2 - pw / 2 + 52 * S, py + 1);
      c.globalAlpha = 1; c.shadowBlur = 4;
    }
    // messages
    c.font = this.font(16 * S, 800); c.textAlign = 'center';
    if (Input.touchUI) c.font = this.font(13 * S, 800);
    (Input.touchUI ? G.msgs.slice(-2) : G.msgs).forEach((m, i) => { c.globalAlpha = clamp(m.t * 2, 0, 1); c.fillStyle = m.col; c.fillText(m.text, W / 2, H * (Input.touchUI ? 0.66 : 0.6) + i * 20 * S); });
    c.globalAlpha = 1;
    // banner
    if (G.bannerT > 0) {
      const a = clamp(G.bannerT * 1.5, 0, 1) * clamp((4.6 - G.bannerT) * 3, 0, 1);
      c.globalAlpha = a; c.fillStyle = '#fff'; c.font = this.font(44 * S, 900); c.fillText(G.banner, W / 2, H * 0.34);
      if (G.banner2) { c.font = this.font(16 * S, 600); c.fillStyle = '#dfe8ef'; this.wrap(c, G.banner2, W / 2, H * 0.34 + 40 * S, Math.min(W * 0.8, 640 * S), 22 * S); }
      c.globalAlpha = 1;
    }
    c.restore();
  },
  wrap(c, text, x, y, mw, lh) {
    const words = text.split(' '); let line = '', yy = y;
    for (const w of words) { const t = line ? line + ' ' + w : w; if (c.measureText(t).width > mw && line) { c.fillText(line, x, yy); line = w; yy += lh; } else line = t; }
    if (line) c.fillText(line, x, yy);
  },
  hitRect() {
    if (!G.hitCam) return null;
    const W = innerWidth, H = innerHeight, S = Math.min(W, H) / 720;
    if (Input.touchUI) return { x: W - 212, y: 112, w: 200, h: 104 };
    return { x: W - 330 * S - 16, y: H * 0.47, w: 330 * S, h: 190 * S };
  },
  hitFrame(c, r, S) {
    const hc = G.hitCam, e = hc.e, a = clamp(hc.t, 0, 1);
    c.save(); c.globalAlpha = a; c.shadowBlur = 0;
    c.clearRect(r.x, r.y, r.w, r.h);
    c.strokeStyle = '#14181c'; c.lineWidth = 6; c.strokeRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6);
    c.strokeStyle = 'rgba(255,140,110,0.7)'; c.lineWidth = 1.2; c.strokeRect(r.x, r.y, r.w, r.h);
    const fs = Math.max(10, 12 * S);
    c.font = this.font(fs, 800); c.textBaseline = 'top'; c.textAlign = 'left'; c.fillStyle = '#ffb8a0';
    c.fillText(T('hitCam') + ' · ' + T(e.kind === 'bomber' ? 'eBomber' : e.kind === 'drone' ? 'eDrone' : 'eFighter'), r.x + 6, r.y + 5);
    c.textBaseline = 'bottom'; c.fillStyle = '#ffffff';
    const dead = !e.live;
    c.fillText(dead ? T('destroyed') : (hc.txt || (hc.hits.length + ' ' + T('hitsN'))), r.x + 6, r.y + r.h - 5);
    c.textAlign = 'right'; c.fillStyle = dead ? '#ff6050' : '#9fe0b0';
    c.fillText(Math.max(0, Math.round(e.hp / e.spec.hp * 100)) + '%', r.x + r.w - 6, r.y + r.h - 5);
    c.restore();
  },
  faultList(c, W, H, S) {
    const F = G.faults, x = 16 * S, y0 = Input.touchUI ? 132 : H * 0.3, fs = Math.max(10, 13 * S), lh = fs * 1.75;
    c.save(); c.shadowBlur = 0; c.font = this.font(fs, 800); c.textBaseline = 'middle'; c.textAlign = 'left';
    c.fillStyle = 'rgba(255,220,200,0.75)'; c.fillText(T('faults'), x, y0 - lh * 0.8);
    F.forEach((f, i) => {
      const y = y0 + i * lh, sev = f[3], on = sev < 3 || (G.t * 3 | 0) % 2 === 0;
      const w = c.measureText(f[2]).width + 16;
      c.fillStyle = sev >= 2 ? (on ? 'rgba(200,30,25,0.85)' : 'rgba(80,10,10,0.6)') : 'rgba(190,120,10,0.8)';
      this.rr(c, x, y - lh * 0.4, w, lh * 0.8, 5); c.fill();
      c.fillStyle = '#fff'; c.fillText(f[2], x + 8, y + 1);
    });
    c.restore();
  },
  mapRect() {
    const W = innerWidth, H = innerHeight, S = Math.min(W, H) / 720, P = G.player;
    if (!P || P.dead || G.state !== 'play' || Main.paused || (G.lookAmt || 0) > 0.3) return null;
    if (Input.keys.Tab || (Input.touchUI && Main.mapOn)) { const w = Math.min(W * 0.82, 1050 * S), h = Math.min(H * 0.74, w * 0.6); return { x: (W - w) / 2, y: (H - h) / 2 + 18 * S, w, h, big: true }; }
    if (G.view === 'fp') return G.mfdRect;
    if (Input.touchUI) return null;
    const w = Math.min(W * 0.3, 320 * S), h = w * 0.62; return { x: W - w - 12 * S, y: 100 * S, w, h };
  },
  mapFrame(c, r, S, P) {
    c.save(); c.shadowBlur = 0;
    if (r.big) { c.fillStyle = 'rgba(0,6,5,0.6)'; c.fillRect(0, 0, innerWidth, r.y); c.fillRect(0, r.y + r.h, innerWidth, innerHeight); c.fillRect(0, r.y, r.x, r.h); c.fillRect(r.x + r.w, r.y, innerWidth, r.h); }
    c.clearRect(r.x, r.y, r.w, r.h);
    if (!r.mfd) { c.strokeStyle = '#14181c'; c.lineWidth = 7 * S; c.strokeRect(r.x - 3.5 * S, r.y - 3.5 * S, r.w + 7 * S, r.h + 7 * S); }
    c.strokeStyle = 'rgba(110,255,160,0.55)'; c.lineWidth = 1.2; c.strokeRect(r.x, r.y, r.w, r.h);
    const mv = G.mapView, fs = Math.max(10, (r.big ? 14 : 11) * S);
    const pr = wp => {
      const q = mv.toM(wp), m = mv.vp, x = m[0] * q[0] + m[4] * q[1] + m[8] * q[2] + m[12], y = m[1] * q[0] + m[5] * q[1] + m[9] * q[2] + m[13], w = m[3] * q[0] + m[7] * q[1] + m[11] * q[2] + m[15];
      if (w <= 0.1) return null; const sx = r.x + (x / w * 0.5 + 0.5) * r.w, sy = r.y + (0.5 - y / w * 0.5) * r.h;
      return sx > r.x + 4 && sx < r.x + r.w - 4 && sy > r.y + 4 && sy < r.y + r.h - 4 ? [sx, sy] : null;
    };
    c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip();
    c.font = this.font(fs, 800); c.textAlign = 'left'; c.textBaseline = 'middle';
    for (const e of G.enemies) {
      if (!e.live) continue; const q = pr(e.p); if (!q) continue;
      const dy = Math.round(e.p[1] - P.p[1]), txt = (dy > 0 ? '▲+' : dy < 0 ? '▼' : '') + dy + (r.big ? '  ' + (V.dist(e.p, P.p) / 1000).toFixed(1) + T('km') : '');
      c.fillStyle = 'rgba(0,0,0,0.55)'; const tw = c.measureText(txt).width; c.fillRect(q[0] + 8 * S, q[1] - fs * 0.65, tw + 6, fs * 1.3);
      c.fillStyle = e.kind === 'bomber' ? '#ffd040' : e.ai.role === 'attack' ? '#ff6a5a' : '#ffae80'; c.fillText(txt, q[0] + 11 * S, q[1]);
      if (e === G.lock.cand) { c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.arc(q[0], q[1], 9 * S, 0, 7); c.stroke(); }
    }
    const qp = pr(P.p);
    if (qp) { const t = Math.round(P.p[1]) + ' ' + T('m'); c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(qp[0] + 8 * S, qp[1] - fs * 0.65, c.measureText(t).width + 6, fs * 1.3); c.fillStyle = '#7dffa0'; c.fillText(t, qp[0] + 11 * S, qp[1]); }
    if (r.mfd) { c.restore(); return; }
    c.fillStyle = 'rgba(160,255,200,0.85)'; c.font = this.font(fs * 0.9, 800); c.textBaseline = 'top';
    c.fillText((LANG === 'ru' ? 'КАРТА 3D · ' : '3D MAP · ') + (r.big ? 9 : 6) + ' ' + T('km'), r.x + 6, r.y + 5);
    if (!r.big && !Input.touchUI) { c.textAlign = 'right'; c.fillText(T('mapHint'), r.x + r.w - 6, r.y + 5); }
    c.restore();
  },
  scanner(c, x, y, w, P, big) {
    const range = big ? 9000 : 6500, rx = w / 2, ry = w * 0.2;
    const f = P.fwd(), psi = Math.atan2(f[0], -f[2]), sn = Math.sin(psi), cs = Math.cos(psi);
    c.save(); c.shadowBlur = 0;
    const g = c.createRadialGradient(x, y, 0, x, y, rx);
    g.addColorStop(0, 'rgba(20,70,45,0.6)'); g.addColorStop(1, 'rgba(4,22,13,0.8)');
    c.fillStyle = g; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill();
    c.strokeStyle = 'rgba(110,255,160,0.6)'; c.lineWidth = 1.2; c.stroke();
    c.strokeStyle = 'rgba(110,255,160,0.22)';
    for (const k of [1 / 3, 2 / 3]) { c.beginPath(); c.ellipse(x, y, rx * k, ry * k, 0, 0, 7); c.stroke(); }
    c.beginPath(); c.moveTo(x - rx, y); c.lineTo(x + rx, y); c.moveTo(x, y - ry); c.lineTo(x, y + ry); c.stroke();
    c.fillStyle = 'rgba(110,255,160,0.08)'; c.beginPath(); c.moveTo(x, y); c.lineTo(x - rx * 0.75, y - ry * 0.66); c.lineTo(x + rx * 0.75, y - ry * 0.66); c.closePath(); c.fill();
    const items = [];
    const add = (p, col, sz, kind, ref) => {
      const dx = p[0] - P.p[0], dz = p[2] - P.p[2], dy = p[1] - P.p[1];
      let fw = dx * sn - dz * cs, rg = dx * cs + dz * sn; const l = Math.hypot(fw, rg) / range; let out = false;
      if (l > 1) { fw /= l; rg /= l; out = true; }
      items.push({ bx: x + rg / range * rx, by: y - fw / range * ry, h: clamp(dy / 2500, -1, 1) * w * 0.2, col, sz, kind, out, ref, d: Math.hypot(dx, dz, dy) });
    };
    const S2 = big ? 1.6 : 1;
    for (const e of G.enemies) if (e.live) add(e.p, e.kind === 'bomber' ? '#ffd040' : e.ai.role === 'attack' ? '#ff4d42' : '#ff9a5a', (e.kind === 'bomber' ? 7 : e.kind === 'drone' ? 4 : 5.5) * S2, e.kind, e);
    for (const m of G.missiles) if (!m.pl && m.target === P) add(m.p, '#ffe14d', 3 * S2, 'msl');
    items.sort((a, b) => a.by - b.by);
    for (const it of items) {
      c.globalAlpha = it.out ? 0.5 : 1; c.strokeStyle = it.col; c.fillStyle = it.col; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(it.bx, it.by); c.lineTo(it.bx, it.by - it.h); c.stroke();
      c.beginPath(); c.ellipse(it.bx, it.by, 3 * S2, 1.3 * S2, 0, 0, 7); c.fill();
      const ty = it.by - it.h, z = it.sz; c.beginPath();
      if (it.kind === 'msl') c.arc(it.bx, ty, z, 0, 7);
      else if (it.h >= 0) { c.moveTo(it.bx, ty - z); c.lineTo(it.bx - z, ty + z * 0.7); c.lineTo(it.bx + z, ty + z * 0.7); }
      else { c.moveTo(it.bx, ty + z); c.lineTo(it.bx - z, ty - z * 0.7); c.lineTo(it.bx + z, ty - z * 0.7); }
      c.closePath(); c.fill();
      if (it.ref && it.ref === G.lock.cand) { c.strokeStyle = '#fff'; c.beginPath(); c.arc(it.bx, ty, z + 4, 0, 7); c.stroke(); }
      if (big && it.kind !== 'msl') { c.font = this.font(12, 700); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText((it.d / 1000).toFixed(1), it.bx + z + 4, ty); }
    }
    c.globalAlpha = 1;
    c.fillStyle = '#72ffa0'; c.beginPath(); c.moveTo(x, y - 7 * S2); c.lineTo(x - 5 * S2, y + 4 * S2); c.lineTo(x, y + 2 * S2); c.lineTo(x + 5 * S2, y + 4 * S2); c.closePath(); c.fill();
    c.fillStyle = 'rgba(180,255,200,0.85)'; c.font = this.font(Math.max(9, Math.min(13, w * 0.045)), 700); c.textBaseline = 'bottom';
    c.textAlign = 'right'; c.fillText(range / 1000 + ' ' + T('km'), x + rx, y - ry - 2);
    if (!big && !Input.touchUI) { c.textAlign = 'left'; c.fillText(T('mapHint'), x - rx, y - ry - 2); }
    c.restore();
  },
  dmgDiagram(c, x, y, sz, P) {
    const u = sz / 6;
    const col = m => {
      if ((m === 'wl' && P.lost.l) || (m === 'wr' && P.lost.r)) return null;
      if ((m === 'eng' || m === 'fuel') && P.fire > 0 && (G.t * 6 | 0) % 2) return '#ff7a1a';
      const f = P.mod[m] / P.mmax[m];
      return f <= 0 ? '#4a5056' : f < 0.35 ? '#ff4d42' : f < 0.7 ? '#ffc44d' : 'rgba(77,255,136,0.85)';
    };
    const poly = (pts, m) => { const cl = col(m); if (!cl) return; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(x + p[0] * u, y + p[1] * u) : c.moveTo(x + p[0] * u, y + p[1] * u)); c.closePath(); c.fillStyle = cl; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.65)'; c.lineWidth = 1; c.stroke(); };
    poly([[-0.8, -1.2], [-5.6, 2.4], [-5.6, 3.2], [-0.8, 2.6]], 'wl');
    poly([[0.8, -1.2], [5.6, 2.4], [5.6, 3.2], [0.8, 2.6]], 'wr');
    poly([[-0.8, 3.7], [-3, 5.4], [-3, 6], [0, 5.3], [3, 6], [3, 5.4], [0.8, 3.7]], 'tail');
    poly([[0, -5.6], [0.8, -4.2], [0.8, -2.4], [-0.8, -2.4], [-0.8, -4.2]], 'ck');
    poly([[-0.8, -2.4], [0.8, -2.4], [0.95, 1], [-0.95, 1]], 'fuel');
    poly([[-0.95, 1], [0.95, 1], [0.85, 4.2], [-0.85, 4.2]], 'eng');
    if (P.leak) { c.fillStyle = '#bfe0ff'; c.beginPath(); c.arc(x + 2.2 * u, y + 3.6 * u, 1.6, 0, 7); c.arc(x + 2.8 * u, y + 4.4 * u, 1.3, 0, 7); c.fill(); }
    c.font = this.font(Math.max(9, u * 1.5), 800); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = P.fire > 0 ? '#ff7a1a' : 'rgba(200,220,210,0.7)';
    const wnd = 1 - P.mod.ck / P.mmax.ck;
    c.fillText(P.fire > 0 ? T('fireTxt') + (P.ext > 0 ? (Input.touchUI ? '' : ' [N]') : '') : wnd > 0.35 ? T('woundShort') : Math.max(0, Math.round(P.hp / P.spec.hp * 100)) + '%', x, y + 7.4 * u);
  },
  rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); },
};

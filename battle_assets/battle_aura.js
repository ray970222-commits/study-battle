// 從身體散發的特效：火舌和薄霧沿著每一格身體的輪廓冒出來，留在原地被甩在後面，再慢慢散掉。
// 圖：vfx/<name>_flame.webp、_mist.webp（各 4×2 格，根部在格子下緣中間）、_burst.webp（3 格）、_rock.webp（4 格）
// manifest 的動作要有 edge：每格輪廓點 [x, y, 往外的方向角度×100, …]；角色的 breathe 設定強弱
(() => {
  const K = 0.4, TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), ease = (x) => x * x * (3 - 2 * x);
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const cache = {}, pic = (src) => cache[src] ||= Object.assign(new Image(), { src });
  class BodyAura {
    constructor(base, w, h) {
      this.w = w; this.h = h; this.live = []; this.fire = 0; this.owe = { flame: 0, mist: 0, rock: 0 }; this.t = 0;
      this.img = Object.fromEntries(['flame', 'mist', 'burst', 'rock'].map((n) => [n, pic(`${base}_${n}.webp`)]));
      const mk = (k) => { const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); return c; };
      this.back = mk(K); this.front = mk(K); this.lit = mk(K / 5); this.soft = mk(K / 14);
    }
    // edge：這一格的輪廓；off：身體現在的位移；level：{fire, mist} 0～1
    step(dt, edge, off, level) {
      this.t += dt;
      this.fire += (level.fire - this.fire) * Math.min(1, dt * (level.fire > this.fire ? 9 : 3.6)); // 燒起來快，熄得慢
      const f = this.fire, v = this.was ? [(off[0] - this.was[0]) / Math.max(dt, 0.008), (off[1] - this.was[1]) / Math.max(dt, 0.008)] : [0, 0];
      this.was = off; this.edge = edge; this.off = off;
      // 風：身體往前衝時火往後倒，停下來才慢慢立起來
      const W = this.wind ||= [0, 0], q = Math.min(1, dt * 7); for (const i of [0, 1]) W[i] += (Math.max(-1.3, Math.min(1.3, -v[i] / 520)) - W[i]) * q;
      const sp = Math.hypot(v[0], v[1]), wind = sp > 40 ? Math.min(1, sp / 900) : 0;
      if (edge?.length && dt > 0) {
        this.owe.flame += dt * f * (34 + 46 * wind); this.owe.mist += dt * level.mist * 19 * (calm ? 0.4 : 1); this.owe.rock += dt * Math.max(0, f - 0.5) * 9;
        for (const kind of ['mist', 'flame', 'rock']) while (this.owe[kind] >= 1) { this.owe[kind]--; if (this.live.length < 96) this.emit(kind, edge, off, v, wind, f); }
      }
      for (const p of this.live) {
        p.age += dt; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.spin * dt;
      }
      this.live = this.live.filter((p) => p.age < p.life);
    }
    emit(kind, E, off, v, wind, f) {
      // 背側和上緣冒得多，肚子下面少，才像往上燒
      let i, ny; for (let n = 0; n < 5; n++) { i = Math.floor(Math.random() * (E.length / 3)) * 3; ny = Math.sin(E[i + 2] / 100); if (Math.random() < 0.55 - ny * 0.45) break; }
      const x = E[i] + off[0], y = E[i + 1] + off[1], nx = Math.cos(E[i + 2] / 100), front = kind === 'flame' ? Math.random() < 0.1 : kind === 'rock' && Math.random() < 0.4;
      let dx = nx * 0.75 - (v[0] / 900) * 1.6, dy = ny * 0.6 - 0.75 * (1 - wind * 0.6) - (v[1] / 900) * 1.2; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      const cell = Math.floor(rnd(0, kind === 'rock' ? 4 : 8)), base = { kind, cell, front, x, y, age: 0 };
      if (kind === 'flame') { const s = rnd(26, 58) * (0.55 + 0.6 * f) * (front ? 0.7 : 1), sp = rnd(26, 80); this.live.push({ ...base, x: x - dx * s * 0.16, y: y - dy * s * 0.16, vx: dx * sp, vy: dy * sp, a: Math.atan2(dy, dx) + Math.PI / 2 + rnd(-0.22, 0.22), spin: rnd(-0.7, 0.7), s, life: rnd(0.3, 0.6), drag: 1.5, g: -60, o: rnd(0.6, 1) * Math.min(1, f * 1.6), flip: Math.random() < 0.5 }); }
      else if (kind === 'mist') { const s = rnd(64, 122), sp = rnd(7, 18); this.live.push({ ...base, x: x - dx * s * 0.25, y: y - dy * s * 0.25, vx: dx * sp, vy: dy * sp, a: Math.atan2(dy, dx) + Math.PI / 2 + rnd(-0.5, 0.5), spin: rnd(-0.25, 0.25), s, life: rnd(1.6, 2.8), drag: 0.5, g: -5, o: rnd(0.7, 0.95), flip: Math.random() < 0.5 }); }
      else { const sp = rnd(60, 150); this.live.push({ ...base, vx: dx * sp, vy: dy * sp - 40, a: rnd(0, TAU), spin: rnd(-5, 5), s: rnd(12, 26), life: rnd(0.5, 0.9), drag: 0.6, g: 260, o: 1 }); }
    }
    // 打中：光環張開、火焰炸開、星塵餘光
    burst(x, y) { [[1, 190, 0.34, 0], [0, 150, 0.42, 0.02], [2, 230, 0.75, 0.05]].forEach(([cell, s, life, wait]) => this.live.push({ kind: 'burst', cell, x, y, vx: 0, vy: 0, a: rnd(0, TAU), spin: 0.4, s, life, age: -wait, drag: 0, g: 0, o: 1, front: cell === 0 })); }
    // 貼著身體燒的火：每個輪廓點都有一條火舌，一波一波從頭往尾巴流過去
    sheath(c) {
      const E = this.edge, f = this.fire, im = this.img.flame, W = this.wind; if (!E?.length || f < 0.03 || !im.naturalWidth) return false;
      const q = im.naturalWidth / 4, hx = E.reduce((m, v, i) => (i % 3 ? m : Math.min(m, v)), 1e9); c.globalCompositeOperation = 'lighter';
      for (let i = 0, j = 0; i < E.length; i += 3, j++) {
        const nx = Math.cos(E[i + 2] / 100), ny = Math.sin(E[i + 2] / 100), up = 0.62 - ny * 0.38; // 上緣旺、肚子下面弱
        let dx = nx * 0.6 + 0.18 + W[0] * 1.2, dy = ny * 0.5 - 0.7 + W[1] * 0.6; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
        for (let k = 0; k < (up > 0.5 ? 2 : 1); k++) { // 肚子下面一條就夠
          const h = Math.abs(Math.sin(j * 12.9898 + k * 78.233) * 43758.5453) % 1, ph = this.t * (2.7 + h * 1.1) + h + k * 0.5 - (E[i] - hx) / 210, n = Math.floor(ph), u = ph - n, r = Math.abs(Math.sin((j + 1) * (n + 7.3) * 1.7 + k) * 9301.7) % 1;
          if (u < 0.05 || u > 0.95) continue; // 幾乎看不到的不畫，省電
          const s = (58 + 78 * r) * (0.35 + 0.8 * f) * up * (0.62 + 0.5 * u) * K, a = Math.atan2(dy, dx) + Math.PI / 2 + (r - 0.5) * 0.5 + Math.sin(this.t * 9 + j) * 0.09, C = Math.cos(a), S = Math.sin(a), m = r > 0.5 ? -0.86 : 0.86, g = Math.floor(r * 7.99);
          c.globalAlpha = Math.min(1, f * 1.5) * Math.sin(Math.PI * u) * (0.55 + 0.45 * up);
          c.setTransform(C * m, S * m, -S, C, (E[i] + this.off[0]) * K, (E[i + 1] + this.off[1]) * K);
          c.drawImage(im, (g % 4) * q, Math.floor(g / 4) * q, q, q, -s / 2, -s * (0.8 - u * 0.14), s, s);
        }
      }
      return true;
    }
    paint(c, front) {
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'copy'; c.globalAlpha = 1; c.fillStyle = 'transparent'; c.fillRect(0, 0, 1, 1); let any = !front && this.sheath(c);
      for (const kind of ['mist', 'burst', 'flame', 'rock']) {
        const im = this.img[kind]; if (!im.complete || !im.naturalWidth) continue;
        c.globalCompositeOperation = kind === 'rock' || kind === 'mist' ? 'source-over' : 'lighter';
        const cols = { burst: 3 }[kind] || 4, q = im.naturalWidth / cols;
        for (const p of this.live) {
          if (p.kind !== kind || !!p.front !== front || p.age < 0) continue; any = true;
          const u = p.age / p.life, grow = kind === 'flame' ? 0.45 + 0.75 * ease(Math.min(1, u * 2.2)) : kind === 'mist' ? 0.6 + 0.7 * u : kind === 'burst' ? 0.35 + 0.95 * (1 - (1 - u) ** 3) : 1;
          c.globalAlpha = p.o * (front ? 0.75 : 1) * (kind === 'mist' ? Math.sin(Math.PI * u) : kind === 'burst' ? (1 - u) ** 1.3 : Math.min(1, u * 9) * ease(Math.min(1, (1 - u) * 1.6)));
          const s = p.s * grow * K, root = kind === 'flame' || kind === 'mist' ? 0.9 : 0.5, C = Math.cos(p.a), S = Math.sin(p.a), fx = p.flip ? -1 : 1;
          c.setTransform(C * fx, S * fx, -S, C, p.x * K, p.y * K); // 根部貼著身體，往外長
          c.drawImage(im, (p.cell % cols) * q, Math.floor(p.cell / cols) * q, q, q, -s / 2, -s * root, s, s);
        }
      }
      c.setTransform(1, 0, 0, 1, 0, 0); return any;
    }
    // 畫好的火（從原圖拆出來的）：前後兩格一直互相融接、比身體慢半拍，火舌一波一波往上流，再一圈一圈往外散
    blaze(sheet, u, head, dt, on) {
      if (!sheet || !sheet[0]?.ready) { this.slow = null; const F = this.art; if (F) { F.on *= Math.exp(-dt / 0.13); F.at = [F.at[0], F.at[1] - 26 * dt]; if (F.on < 0.03) this.art = null; } return; } // 招式結束後，剩下的火慢慢飄散
      const m = sheet[0].meta, s = this.slow ||= [...head], q = 1 - Math.exp(-dt / 0.055);
      for (const i of [0, 1]) { s[i] += (head[i] - s[i]) * q; s[i] = head[i] + Math.max(-18, Math.min(18, s[i] - head[i])); }
      const x = Math.max(0, Math.min(m.frames - 1, u - 0.5)), a = Math.floor(x), w = ease(x - a);
      this.lvl = (this.art ? this.lvl : 0) + (on - (this.art ? this.lvl : 0)) * Math.min(1, dt * 11); this.art = { sheet, m, a, w, on: this.lvl, at: [...s] };
    }
    flow(ctx) {
      const F = this.art; if (!F || F.on < 0.02) return; const { m, a, w, at } = F, KF = 0.7;
      const cv = this.big ||= [0].map(() => { const c = document.createElement('canvas'); c.width = Math.round(this.w * KF); c.height = Math.round(this.h * KF); return c; });
      const old = this.flowed, keep = old && !old.skip && old.a === a; this.flowed = { a, skip: keep, at: keep ? old.at : at };
      if (!keep) F.sheet.forEach((e, n) => {
        const c = cv[n].getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv[n].width, cv[n].height); if (!e?.ready) return;
        const H = n ? m.fh : 13; // 後層切成一條一條左右擺，波往上走，看起來像在燒
        for (const [k, al] of w > 0.01 ? [[a, Math.min(1, (1 - w) * 1.7)], [Math.min(a + 1, m.frames - 1), Math.min(1, w * 1.7)]] : [[a, 1]]) {
          const h = m.path[k], X = at[0] - h[0] + m.ox + this.ox, Y = at[1] - h[1] + m.oy + this.oy, sx = (k % m.cols) * m.fw, sy = Math.floor(k / m.cols) * m.fh; c.globalAlpha = al;
          for (let y = 0; y < m.fh; y += H) {
            const g = Math.min(H, m.fh - y), sway = n || calm ? 0 : Math.sin(y * 0.052 + this.t * 11) * 3.4 + Math.sin(y * 0.117 + this.t * 17) * 1.5;
            const y0 = Math.round((Y + y) * KF), y1 = Math.round((Y + y + g) * KF); c.drawImage(e.img, sx, sy + y, m.fw, g, (X + sway) * KF, y0, m.fw * KF, y1 - y0); // 對齊整數，接縫才不會有橫線
          }
        }
      });
      const o = this.flowed.at, dx = at[0] - o[0], dy = at[1] - o[1], cx = at[0] + this.ox + 90, cy = at[1] + this.oy + 90;
      ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.globalAlpha = 0.13 * F.on; ctx.drawImage(cv[0], dx, dy, this.w, this.h); // 火光照在身體上
      ctx.globalCompositeOperation = 'destination-over'; ctx.globalAlpha = F.on; ctx.drawImage(cv[0], dx, dy, this.w, this.h);
      if (!calm) for (const i of [0, 0.5]) { // 往外散開的火
        const v = (this.t * 1.7 + i) % 1, z = 1 + 0.17 * v; ctx.globalAlpha = F.on * 0.42 * Math.sin(Math.PI * v) ** 1.2;
        ctx.setTransform(z, 0, 0, z, cx * (1 - z), cy * (1 - z) - 12 * v); ctx.drawImage(cv[0], dx, dy, this.w, this.h);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.restore();
    }
    // ctx 裡已經有身體：先把火光染到身體邊緣，火畫到身體後面，只有少量繞到前面
    draw(ctx) {
      this.flow(ctx);
      // 特效每兩次更新才重畫一次，中間那次跟著身體平移，省一半運算
      const b = this.back.getContext('2d'), a = this.front.getContext('2d'), O = this.off || [0, 0], old = this.done, keep = old && !old.skip && old.edge === this.edge, any = keep ? old.any : this.paint(b, false), over = keep ? old.over : this.paint(a, true);
      const dx = keep ? O[0] - old.at[0] : 0, dy = keep ? O[1] - old.at[1] : 0; this.done = { any, over, edge: this.edge, at: keep ? old.at : O, skip: keep };
      ctx.save(); ctx.imageSmoothingQuality = 'medium';
      if (any) {
        if (!keep) {
        const l = this.lit.getContext('2d'); l.globalCompositeOperation = 'copy'; l.drawImage(this.back, 0, 0, this.lit.width, this.lit.height);
        const o = this.soft.getContext('2d'); o.globalCompositeOperation = 'copy'; o.drawImage(this.lit, 0, 0, this.soft.width, this.soft.height);
        b.globalCompositeOperation = 'destination-over'; b.globalAlpha = 0.75; b.drawImage(this.soft, 0, 0, this.back.width, this.back.height); } // 火外圍一圈柔光，邊緣才不會硬
        ctx.globalCompositeOperation = 'source-atop'; ctx.globalAlpha = 0.16 + 0.14 * Math.min(1, this.fire); ctx.drawImage(this.lit, dx, dy, this.w, this.h);
        ctx.globalCompositeOperation = 'destination-over'; ctx.globalAlpha = 1; ctx.drawImage(this.back, dx, dy, this.w, this.h);
      }
      if (over) { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.drawImage(this.front, dx, dy, this.w, this.h); }
      ctx.restore();
    }
  }
  window.BodyAura = BodyAura;
})();

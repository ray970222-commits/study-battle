/**
 * BattleQuizController - Modular Pokémon Battle Mode for GSAT Vocab PWA
 * Integrates:
 *   1) 角色與數值：battle_assets/characters/*.js（合成 characters.js），圖檔 v8_webp/manifest.json
 *   2) Claude's 14-Skill WebGL BattleVFXEngine (battle_assets/battle_vfx.js)
 *   3) Claude's 7-Arena Physics BattleStageBG v10 (battle_assets/stage_bg/battle-stage-bg.js)
 */
(function () {
  'use strict';

  const ASSET_BASE = 'battle_assets/';
  // 角色、BOSS、數值都登記在 battle_assets/characters/，這裡只有共用的對戰流程
  const REG = window.BattleCharacters;
  if (!REG) return; // 角色檔沒載到時不開對戰，一般測驗照常
  const { RULES } = REG;
  const P_MAX = RULES.hp, P_MAX_MEGA = RULES.hpEvolved, MEGA_COMBO = RULES.evolveCombo;
  const PLAYERS = REG.list.filter((c) => c.role === 'player');
  const OPENER = REG.list.find((c) => c.role === 'opener');
  const FIRSTS = Object.fromEntries(REG.list.filter((c) => c.role === 'mid').map((c) => [c.id, c])); // 第一關小 BOSS，跟超夢輪替
  const FINALS = REG.list.filter((c) => c.role === 'final');
  const PLAYER = Object.fromEntries(PLAYERS.map((c) => [c.id, c]));
  const BOSSES = Object.fromEntries(FINALS.map((c) => [c.id, c]));
  const FIGHTERS = Object.assign({}, ...PLAYERS.map((c) => c.forms)); // 每個型態一筆：皮卡丘、披風皮卡丘…
  const MEGA = Object.fromEntries(PLAYERS.filter((c) => c.evolve).map((c) => [c.id, c.evolve])); // 誰能進化、進化成誰
  // 有好幾種進化的角色，每場開打先隨機決定這場進化成誰，只下載那一隻的圖。?evo=umbreon 可以指定
  const pickEvolution = (id) => { const c = PLAYER[id]; if (!c.alts) return; const b = new URLSearchParams(location.search).get('evo'); MEGA[id] = c.alts.find((e) => e.to === b) || c.alts[Math.floor(Math.random() * c.alts.length)]; };
  // 圖檔名稱 → 呼吸和淡接的設定
  // 我方的大畫布：true 是標準大小，也可以寫 [寬, 高, 左邊多留, 上面多留]
  const bigCanvas = (b) => { if (!b) return ' width="384" height="384"'; if (!b.length) return ' class="big" width="532" height="496"'; const [w, h, x, y] = b, p = (v) => (v / 3.84).toFixed(3) + '%'; return ` class="big" width="${w}" height="${h}" style="width:${p(w)};height:${p(h)};left:-${p(x)};top:-${p(y)}"`; };
  const SKIN = { ...FIGHTERS, ...Object.fromEntries([OPENER, ...Object.values(FIRSTS), ...FINALS].map((c) => [c.char, c])) };
  // BOSS 輪流出現：每一輪每隻各一次，順序隨機，跨輪也不會連兩場一樣。順序記在裝置裡，關掉再開會接著輪
  const turnOf = (key, ids) => { // 回傳 { left: 這一輪還沒出場的, last: 上一場的 }
    let t = turnOf[key]; try { t = JSON.parse(localStorage.getItem('bm-turn-' + key)) || t; } catch {}
    const last = t?.last, left = Array.isArray(t?.left) ? t.left.filter((id) => ids.includes(id)) : [];
    if (!left.length) {
      left.push(...ids); const swap = (i, j) => { [left[i], left[j]] = [left[j], left[i]]; }, any = (n) => Math.floor(Math.random() * n);
      for (let i = left.length - 1; i > 0; i--) swap(i, any(i + 1));
      if (left.length > 1 && left[0] === last) swap(0, 1 + any(left.length - 1));
    }
    return keepTurn(key, { left, last });
  };
  const keepTurn = (key, t) => { turnOf[key] = t; try { localStorage.setItem('bm-turn-' + key, JSON.stringify(t)); } catch {} return t; };
  const useTurn = (key, ids) => { const t = turnOf(key, ids), id = t.left[0]; keepTurn(key, { left: t.left.slice(1), last: id }); return id; };
  // 測試用：網址加 ?boss=darkrai 可以指定，指定時不算進輪流。最終 BOSS 真的上場才算輪過（見 _enterFinal）
  const FINAL_IDS = FINALS.filter((c) => !c.variant).map((c) => c.id); // 變異型態（variant）不進輪流，只會從本尊變過去
  const pickBoss = () => { const b = new URLSearchParams(location.search).get('boss'); return BOSSES[b]?.variant?.of || (BOSSES[b] ? b : turnOf('final', FINAL_IDS).left[0]); };
  // 這一場會不會變異：開打時就決定，沒抽中就不下載牠的圖。?boss=本尊 一定不變，?boss=變異型態 一定變
  const pickVariant = (id) => { const c = FINALS.find((x) => x.variant?.of === id), b = new URLSearchParams(location.search).get('boss'); return c && (b === c.id || (!BOSSES[b] && Math.random() < c.variant.odds)) ? c.id : null; };
  // 第一關：超夢和小 BOSS 輪流。?first=mewtwo 可以指定。回傳 undefined＝超夢
  const pickFirst = () => { const b = new URLSearchParams(location.search).get('first'), all = [OPENER.id, ...Object.keys(FIRSTS)]; if (b === OPENER.id || all.length < 2) return undefined; if (FIRSTS[b]) return b; const id = useTurn('first', all); return id === OPENER.id ? undefined : id; };

  // 戰鬥提示的共用句子。跟著出招的角色走：角色檔有寫 ja，在日文網站就用日文
  const WORDS = {
    zh: {
      use: (who, mv, crit) => `${who}使出「${mv}」！${crit ? '會心一擊！' : ''}`,
      finish: '終結一擊！', crit: '會心一擊！', hit: '命中！', stand: (p) => `羈絆反擊！傷害 +${p}%！`,
      power: (p) => `攻擊 +${p}%`, guardOn: (a, k) => `${a}：還能撐住 ${k} 次`, guardOff: (a) => `${a}：已用完`, evolved: '超級進化！',
      combo: (k, short, tag) => `${k} 連擊${short ? '' : ' COMBO'}${tag ? '・' + tag : ''}！`, healed: (a, k) => `${a}！回復 ${k} HP`,
      special: '終結技！', late: '時間到！', struck: '受到反擊！', enter: (b) => `最終 BOSS「${b}」現身！`, rest: '回復體力',
    },
    ja: {
      use: (who, mv, crit) => `${who}の ${mv}！${crit ? ' きゅうしょに あたった！' : ''}`,
      finish: 'とどめの いちげき！', crit: 'きゅうしょに あたった！', hit: 'めいちゅう！', stand: (p) => `きずなの はんげき！ダメージ +${p}%！`,
      power: (p) => `こうげき +${p}%`, guardOn: (a, k) => `${a}：あと ${k}かい たえられる`, guardOff: (a) => `${a}：つかいきった`, evolved: 'しんかした！',
      combo: (k, short, tag) => `${k}れんぞく${short ? '' : ' COMBO'}${tag ? '・' + tag : ''}！`, healed: (a, k) => `${a}！HPが ${k} かいふく`,
      special: 'ひっさつわざ！', late: 'じかんぎれ！', struck: 'はんげきを うけた！', enter: (b) => `さいごの ボス「${b}」が あらわれた！`, rest: 'たいりょく かいふく',
    },
  };
  // 選角圖放在 battle_assets/cards/<角色代號>.webp；還沒有圖的角色先顯示圖示
  const cardArt = (c) => `<span class="bm-icon">${c.card.icon}</span><img src="${ASSET_BASE}cards/${c.id}.webp" alt="" width="512" height="512" onerror="this.remove()">`;
  const words = (c) => WORDS[c.lang] || WORDS.zh;
  const fill = (s, k) => s.replace('{n}', k);
  const plus = (k) => Math.round((k - 1) * 100); // 1.5 倍 → +50%

  const BARRIER = OPENER.barrier;
  const maxHp = (st) => (st.megaDone && !st.megaPending ? P_MAX_MEGA : P_MAX);
  const guardsOf = (id) => Math.max(0, ...[id, MEGA[id]?.to].map((f) => FIGHTERS[f]?.endure?.times || 0));
  const auraOf = (st) => FIGHTERS[st.fighter].endure;
  const lastStand = (st) => auraOf(st)?.lastStand && st.pHp === 1; // 沒寫 lastStand 的角色只撐住、不加攻擊

  const ARENA_LABELS = [
    ['volcano', '🌋 火山'],
    ['stadium', '⚡ 競技場'],
    ['cosmic',  '🔮 遺跡'],
    ['forest',  '🌲 森林'],
    ['canal',   '🌊 水都'],
    ['snow',    '❄️ 冰湖'],
    ['desert',  '🏜️ 神殿'],
  ];

  let MANIFEST = null;
  const SHEET_CACHE = {}, STALE = {};

  async function ensureManifest() {
    if (MANIFEST) return MANIFEST;
    try {
      const r = await fetch(ASSET_BASE + 'v8_webp/manifest.json');
      if (r.ok) MANIFEST = await r.json();
    } catch {}
    return MANIFEST;
  }

  function loadSheet(charId, moveId) {
    const key = charId + '_' + moveId;
    if (SHEET_CACHE[key]) return SHEET_CACHE[key];
    const meta = MANIFEST && MANIFEST[charId] && MANIFEST[charId][moveId];
    if (!meta) return null;
    // 好幾招共用同一張圖時，只載入一次
    const twin = Object.values(SHEET_CACHE).find((e) => e.meta.file === meta.file);
    if (twin) { const e = { img: twin.img, meta, get ready() { return twin.ready; } }; SHEET_CACHE[key] = e; return e; }
    const img = new Image();
    img.src = ASSET_BASE + meta.file + (STALE[meta.file] ? '?r=' + STALE[meta.file] : ''); // 換網址才不會又拿到同一張舊圖
    const entry = { img, meta, ready: false };
    // 先解壓縮完才算準備好，出招那一刻才不會頓一下
    img.onload = () => {
      // 圖和設定不是同一版（格線對不上）：不要畫出來，設定和圖都重抓
      if (img.naturalWidth && (img.naturalWidth !== meta.cols * meta.fw || img.naturalHeight !== meta.rows * meta.fh)) {
        setTimeout(async () => {
          try { const r = await fetch(ASSET_BASE + 'v8_webp/manifest.json', { cache: 'reload' }); if (r.ok) MANIFEST = await r.json(); } catch {}
          STALE[meta.file] = (STALE[meta.file] || 0) + 1; for (const k of Object.keys(SHEET_CACHE)) if (SHEET_CACHE[k].meta.file === meta.file) delete SHEET_CACHE[k];
        }, 4000);
        return;
      }
      (img.decode ? img.decode() : Promise.resolve()).catch(() => {}).then(() => { entry.ready = true; }); };
    img.onerror = () => { setTimeout(() => { delete SHEET_CACHE[key]; }, 5000); }; // 斷線時隔 5 秒再試
    SHEET_CACHE[key] = entry;
    return entry;
  }

  const sheetMs = (c, s, or) => MANIFEST?.[c]?.[s]?.dur?.reduce((a, b) => a + b, 0) || or; // 一個動作總共幾毫秒
  function preloadFighter(charId, boss, first, mutant) {
    if (!MANIFEST) return;
    // 分批載入：先抓開打就會用到的，終結技、倒地、進化等前一批好了再抓
    const evo = MEGA[charId]?.to, pal = FIGHTERS[evo]?.clone?.char, chars = [charId, first, evo, boss, mutant, pal].filter(Boolean);
    // 換角色時放掉上一隻的圖，手機記憶體才不會一直累積
    for (const k of Object.keys(SHEET_CACHE)) if (!chars.some((c) => k.startsWith(c + '_'))) delete SHEET_CACHE[k];
    const late = (c, m) => c === evo || c === boss || c === mutant || c === pal || m === 'finisher' || m === 'ko' || m === MEGA[charId]?.sheet;
    const all = chars.flatMap((c) => Object.keys(MANIFEST[c] || {}).map((m) => [c, m]));
    const wait = all.filter(([c, m]) => !late(c, m)).sort((a, b) => (b[1] === 'idle') - (a[1] === 'idle')).map(([c, m]) => {
      const e = loadSheet(c, m);
      return e.ready ? null : new Promise((ok) => { e.img.addEventListener('load', ok, { once: true }); e.img.addEventListener('error', ok, { once: true }); });
    });
    Promise.all(wait).then(() => all.filter(([c, m]) => late(c, m)).forEach(([c, m]) => loadSheet(c, m))).then(() => Object.values(FIGHTERS[evo]?.moves || {}).forEach((mv) => mv.aura && window.BattleVFXEngine?.preload?.(mv.aura[0]))); // 出招的景（月亮、花海）也先載好
  }

  // 每個場地的光：[亮邊顏色, 亮邊強度, 光從哪邊來(1 右 / -1 左), 暗面顏色]
  const LIGHT = {
    volcano: ['255,176,92', 0.75, 1, '40,8,24'],
    stadium: ['214,232,255', 0.7, 1, '14,18,48'],
    cosmic: ['206,170,255', 0.75, -1, '22,8,54'],
    forest: ['255,244,190', 0.65, -1, '10,34,30'],
    canal: ['255,250,226', 0.65, 1, '14,40,66'],
    snow: ['196,255,232', 0.7, 1, '12,30,60'],
    desert: ['255,204,128', 0.75, 1, '58,24,30'],
  };
  const OFF = {};
  const offs = (w, h) => OFF[w + 'x' + h] ||= [0, 1].map(() => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; });
  // 依角色輪廓打光：迎光面加亮邊、背光面和下半身加暗，看起來比較有厚度
  function shade(cv, ctx, arenaId) {
    const [rim, power, dir, dark] = LIGHT[arenaId] || LIGHT.stadium;
    const [offA, offB] = offs(cv.width, cv.height);
    const a = offA.getContext('2d'), b = offB.getContext('2d'), W = cv.width, S = cv.height;
    a.globalCompositeOperation = 'copy'; a.drawImage(cv, 0, 0);
    const edge = (dx, dy, color, alpha, op) => {
      b.globalCompositeOperation = 'copy'; b.globalAlpha = 1; b.drawImage(offA, 0, 0);
      b.globalCompositeOperation = 'destination-out'; b.drawImage(offA, dx, dy);
      b.globalCompositeOperation = 'source-in'; b.fillStyle = `rgb(${color})`; b.fillRect(0, 0, W, S);
      ctx.globalCompositeOperation = op; ctx.globalAlpha = alpha; ctx.drawImage(offB, 0, 0);
    };
    ctx.save();
    for (const d of [10, 18]) edge(dir * d, -d * 0.45, dark, 0.1, 'source-atop');
    const g = ctx.createLinearGradient(0, S - 211, 0, S - 19);
    g.addColorStop(0, `rgba(${dark},0)`); g.addColorStop(1, `rgba(${dark},0.24)`);
    ctx.globalCompositeOperation = 'source-atop'; ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(0, 0, W, S);
    edge(-dir * 2, 1.6, rim, power * 0.8, 'source-atop');
    ctx.restore();
  }

  // 待機呼吸（角色檔的 breath）：t 一次呼吸幾秒；up 吸氣（第 2 格）、dn 吐氣（第 3 格）做到幾成；deep 每幾次來一次深呼吸
  const breathAt = {}; // 每個角色呼吸到哪裡（換題重畫畫面時接著呼吸）

  class SpritePlayer {
    constructor(canvasEl, charId) {
      this.cv = canvasEl;
      this.charId = charId;
      this.moveId = 'idle';
      this.frame = 0;
      this.loop = true;
      this.holdLast = false;
      this.onDone = null;
      this.gear = -1;
      this._gearA = 1;
      this.px = canvasEl.width > 384 ? 36 : 0; this.py = canvasEl.width > 384 ? 100 : 0; // 大畫布左邊、上面多留的空間
      this.buffers();
    }
    // 換成寬畫布（光束要能伸到玩家面前）
    // canvas 第五個寫 true：照畫布大小自己算位置，不用另外寫樣式
    widen([w, h, px, py, own]) { this.cv.width = w; this.cv.height = h; this.px = px; this.py = py; this.cv.classList.add('wide'); if (own || this.own) { const p = (v) => (v / 3.84).toFixed(3) + '%', s = this.cv.style; [s.width, s.height, s.left, s.top] = own ? [p(w), p(h), p(-px), p(-py)] : ['', '', '', '']; this.own = own; } this.shownId = null; this.buffers(); }
    buffers() {
      const canvasEl = this.cv;
      [this.prev, this.last, this.tmp] = [0, 1, 2].map(() => { const c = document.createElement('canvas'); c.width = canvasEl.width; c.height = canvasEl.height; return c; });
      this.mix = 0; this.mixT = 0.16;
      this.rest = 'idle'; // 沒出招時的姿勢
    }
    narrow() { if (this.px || this.cv.width !== 384) { this.widen([384, 384, 0, 0]); this.cv.classList.remove('wide'); } } // 從寬畫布換回一般大小
    setChar(charId) { this.charId = charId; }
    // 頭的路線（manifest 的 path：每格頭的位置）：格與格之間連續移動，到轉折點會自然慢下來，不會衝過頭
    headAt(P, u) {
      const n = P.length, x = Math.min(n - 1, Math.max(0, u - 0.5)), i = Math.min(n - 2, Math.floor(x)), f = x - i; if (n < 2) return P[0];
      const tan = (k, a) => { if (k < 1 || k > n - 2) return 0; const d = P[k][a] - P[k - 1][a], e = P[k + 1][a] - P[k][a]; return d * e <= 0 ? 0 : 2 * d * e / (d + e); };
      return [0, 1].map((a) => P[i][a] * (1 + 2 * f) * (1 - f) ** 2 + tan(i, a) * f * (1 - f) ** 2 + P[i + 1][a] * f * f * (3 - 2 * f) + tan(i + 1, a) * f * f * (f - 1));
    }
    burn(kind, wait, last) { this.heat = { kind, t: -wait, last }; }
    // 疊一段爆炸圖在自己身上（不影響動作）
    overlay(charId, moveId) { this.over = { e: loadSheet(charId, moveId), f: 0 }; }
    drawOver(ctx, dt) {
      const o = this.over, m = o?.e?.meta; if (!m || !o.e.ready) return;
      o.f += dt * 1000 / m.dur[Math.min(m.frames - 1, Math.floor(o.f))];
      const k = Math.floor(o.f); if (k >= m.frames) { this.over = null; return; }
      const put = () => ctx.drawImage(o.e.img, (k % m.cols) * m.fw, Math.floor(k / m.cols) * m.fh, m.fw, m.fh, m.ox + this.px, m.oy + this.py, m.fw, m.fh);
      if (!m.front) { ctx.globalAlpha = 0.78; put(); ctx.globalAlpha = 1; return; } // 留一點透明，看得到被打的角色
      // front：爆炸畫在角色後面，前面只留淡淡一層，被打的角色一直看得到
      ctx.save(); ctx.globalCompositeOperation = 'destination-over'; put(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = m.front; put(); ctx.restore();
    }
    // 身體散發的特效（角色的 breathe）：跟身體分開畫，所以會自己流動、被甩在後面
    flare(ctx, dt, m, idx) {
      const B = SKIN[this.charId]?.breathe; if (!B || !window.BodyAura) { this.aura = null; return; }
      if (this.aura?.w !== this.cv.width || this.aura.of !== this.charId) { this.aura = new window.BodyAura(ASSET_BASE + 'vfx/' + B.art, this.cv.width, this.cv.height); this.aura.of = this.charId; }
      const h = m.path?.[idx], off = h ? [this.head[0] - h[0] + this.px, this.head[1] - h[1] + this.py] : [this.px, this.py], id = this.moveId, L = B.fire?.[id];
      if (B.hit?.[id] === idx && this.lit !== idx) this.aura.burst(this.head[0] + this.px, this.head[1] + this.py + 20);
      this.lit = idx;
      this.aura.step(dt, m.edge?.[idx] || m.edge?.[0], off, { fire: (Array.isArray(L) ? L[idx] : L) || 0, mist: B.mist?.[id] ?? 0 });
      // art：這一招用畫好的火（<動作>_fire），數字是每格的濃度
      const D = B.art2?.[id], n = D && Math.min(D.length - 1, Math.max(0, this.frame - 0.5)), i = Math.floor(n);
      this.aura.ox = this.px; this.aura.oy = this.py;
      this.aura.blaze(D && [loadSheet(this.charId, id + '_fire')], this.frame, this.head || [0, 0], dt, D ? D[i] + ((D[i + 1] ?? D[i]) - D[i]) * (n - i) : 0);
      this.aura.draw(ctx);
    }
    scorch(ctx, dt) {
      const h = this.heat; if (!h) return;
      h.t += dt; if (h.t < 0) return; if (h.t > h.last) { this.heat = null; return; }
      const p = h.t / h.last, on = Math.min(1, p * 8) * Math.min(1, (1 - p) * 3), S = 384;
      const [glow, hot, char] = { fire: ['255,96,10', '255,214,110', '46,10,4'], blue: ['20,110,255', '170,232,255', '4,12,52'], bolt: ['255,206,40', '255,255,230', '40,34,70'], shadow: ['176,60,255', '240,190,255', '20,6,44'] }[h.kind];
      const flick = h.kind === 'bolt' ? (Math.sin(h.t * 62) > 0 ? 1 : 0.35) : 0.72 + 0.28 * Math.sin(h.t * 31) * Math.sin(h.t * 17 + 1);
      const box = SKIN[this.charId]?.girth ? [-this.px, -this.py, this.cv.width, this.cv.height] : [0, 0, S, S]; // 身體特別寬的，整張畫布都上色，才不會有切邊
      ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.translate(this.px, this.py);
      ctx.fillStyle = `rgba(${char},${(0.42 * on).toFixed(3)})`; ctx.fillRect(...box);
      // 火光從下往上、一塊一塊晃動
      const g = ctx.createLinearGradient(0, S, 0, S * 0.2);
      g.addColorStop(0, `rgba(${hot},${(0.42 * on * flick).toFixed(3)})`); g.addColorStop(0.35, `rgba(${glow},${(0.2 * on * flick).toFixed(3)})`); g.addColorStop(1, `rgba(${glow},${(0.03 * on).toFixed(3)})`);
      ctx.fillStyle = g; ctx.fillRect(...box);
      for (let i = 0; i < 5; i++) {
        const x = S * (0.3 + 0.1 * i + 0.07 * Math.sin(h.t * 9 + i * 2)), y = S * (0.95 - ((h.t * 1.5 + i * 0.23) % 1) * 0.75), q = ctx.createRadialGradient(x, y, 0, x, y, 52);
        q.addColorStop(0, `rgba(${hot},${(0.3 * on).toFixed(3)})`); q.addColorStop(1, `rgba(${glow},0)`); ctx.fillStyle = q; ctx.fillRect(x - 52, y - 52, 104, 104);
      }
      ctx.restore();
    }
    play(moveId, { loop = false, holdLast = false, onDone = null, onFrame = null } = {}) {
      this.onFrame = onFrame; // 播到某一格時通知，手機掉格也不會漏
      this.fired = -1;
      if (this.moveId !== moveId && moveId === 'idle' && this.shownId) delete breathAt[this.charId]; // 出完招從第 1 格開始呼吸
      this.moveId = moveId;
      this.frame = 0;
      this.loop = loop;
      this.holdLast = holdLast;
      this.onDone = onDone;
      const c = this.prev.getContext('2d'); c.globalCompositeOperation = 'copy'; c.drawImage(this.last, 0, 0); this.mix = 1; const B = SKIN[this.charId]?.blend; this.mixT = B?.to?.[moveId] ?? SKIN[this.shownBy]?.blend?.from?.[this.shownId] ?? B?.all ?? 0.16;
      this.from = this.head; // 上一個動作結束時頭的位置，換動作時從那裡接過去
      loadSheet(this.charId, moveId);
    }
    step(dt) {
      const cv = this.cv;
      if (!cv) return;
      const ctx = cv.getContext('2d');
      const entry = loadSheet(this.charId, this.moveId);
      // 新招式還沒載好：保留上一格畫面，不清空，角色才不會消失
      if (!entry || !entry.ready) return;
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.imageSmoothingQuality = 'high';
      const m = entry.meta;
      if (this.hold > 0) { this.hold -= dt; dt = 0; } // 卡幀
      this.frame += m.dur ? dt * 1000 / m.dur[Math.min(m.dur.length - 1, Math.floor(this.frame))] : dt * m.fps;
      let idx = Math.floor(this.frame);
      if (idx >= m.frames) {
        if (this.loop) {
          this.frame = this.frame % m.frames;
          idx = Math.floor(this.frame);
        } else if (this.holdLast) {
          idx = m.frames - 1;
          this.frame = m.path ? m.frames - 0.001 : idx; // 有 path 的停在最後一格的尾端，前一格才會完全消掉
        } else {
          const cb = this.onDone;
          this.onDone = null;
          this.play(this.rest, { loop: true });
          if (cb) cb();
          return this.step(0);
        }
      }
      this.clock = (this.clock || 0) + dt;
      const head = m.path ? this.headAt(m.path, this.frame) : null, join = head && this.from && this.mix > 0 ? this.mix ** 2 * (3 - 2 * this.mix) : 0, gap = join ? [this.from[0] - head[0], this.from[1] - head[1]] : [0, 0];
      this.head = head && [head[0] + gap[0] * join, head[1] + gap[1] * join];
      const draw = (k) => { const h = m.path && (m.path[k] || m.path[0]); ctx.drawImage(entry.img, (k % m.cols) * m.fw, Math.floor(k / m.cols) * m.fh, m.fw, m.fh, m.ox + this.px + (h ? this.head[0] - h[0] : 0), m.oy + this.py + (h ? this.head[1] - h[1] : 0), m.fw, m.fh); };
      // 分格動作（最終 BOSS）：換到下一格時短短融接，不會一張一張跳
      if (m.dur && !m.path && idx !== this.shown && (this.frame > 0.001 || m.cyc) && this.moveId === this.shownId) { const c = this.prev.getContext('2d'); c.globalCompositeOperation = 'copy'; c.drawImage(this.last, 0, 0); this.mix = 1; this.mixT = m.keys ? 0.02 : m.cut?.includes(idx) ? 0.028 : m.mix ? m.mix : this.moveId === 'nap' ? 0.45 : Math.min(0.085, Math.max(0.035, m.dur[idx] * 0.00062)); }
      this.shown = idx; this.shownId = this.moveId; this.shownBy = this.charId;
      if (this.onFrame) { const f = this.onFrame; while (this.fired < idx && this.onFrame === f) { const i = ++this.fired, n = m.keys ? m.keys.indexOf(i) : i; if (n >= 0) f(n); } } // 補過中間格的圖：只在原本的關鍵格通知
      let bob = 0;
      if (this.moveId === 'idle' || this.moveId === this.rest) {
        // 呼吸：吸氣 1→2，吐氣 2→3，再從第 4 格回到第 1 格。頭和手到兩端會自然變慢，腳底不動
        const c = this.charId, B = m.breath && SKIN[c]?.breath, w = breathAt[c] ||= { p: 0, n: 0 };
        const deep = !B || !B.deep || w.n % B.deep === B.deep - 1;
        w.p += dt / (B ? (deep && B.dt) || B.t : 4);
        if (w.p >= 1) { w.p %= 1; w.n++; }
        // swell：1→2→3→4 只有吸氣、吐氣兩段
        const y = m.swell ? (1 - Math.cos(w.p * Math.PI * 2)) / 2 : Math.sin(w.p * Math.PI * 2), N = m.breath;
        let k = m.cyc || this.moveId === 'nap' ? idx : 0; // cyc：1→2→3→4 照順序播
        if (B) {
          const j = Math.round(Math.abs(y) * (deep ? 1 : y > 0 ? B.up : B.dn) * N);
          k = m.swell ? (w.p < 0.5 || !j || j === N ? j : 2 * N - j) : y >= 0 || !j ? j : w.p < 0.75 || j === N ? N + j : 3 * N - j;
        }
        bob = (m.float || 0) * (1 + y) / 2;
        const foot = m.oy + m.fh - 3 + this.py, mid = 192 + this.px, q = B ? 0.4 : 1;
        ctx.save(); ctx.translate(mid, foot - bob); ctx.scale(1 - y * 0.004 * q, 1 + y * 0.011 * q); ctx.translate(-mid, -foot);
        draw(k); ctx.restore();
      } else if (m.path?.length > 1) {
        // 換格前後各一小段：舊的先留著，新的疊上來再淡掉舊的，身體不會透明
        const u = this.frame, b = Math.round(u), w = m.cut?.includes(b) ? 0.14 : m.tight?.includes(b) ? 0.22 : m.soft?.includes(b) ? 0.5 : 0.34, q = b > 0 && b < m.frames ? (u - b + w) / (2 * w) : -1;
        if (q > 0 && q < 1) { ctx.globalAlpha = Math.min(1, (1 - q) * 2); draw(b - 1); ctx.globalAlpha = Math.min(1, q * 2); draw(b); ctx.globalAlpha = 1; } else draw(idx);
      } else draw(idx);
      // 光罩算在這一格裡一起融接，換動作時盾才不會閃斷
      const ward = this.shield && SKIN[this.charId]?.barrier;
      if (ward && !ward.ownShield.includes(this.moveId)) {
        const e = loadSheet(this.charId, ward.shield), o = e?.meta;
        if (e?.ready) ctx.drawImage(e.img, this.shield === 'cracked' ? o.fw : 0, 0, o.fw, o.fh, o.ox + this.px, o.oy + this.py, o.fw, o.fh);
      }
      // 換動作的瞬間，把上一個姿勢融接過來，不會硬切
      if (this.mix > 0) {
        const p = this.mix = Math.max(0, this.mix - dt / this.mixT), t = this.tmp.getContext('2d');
        if (SKIN[this.charId]?.blend?.solid) { // 兩格姿勢差很多時：新的先疊上去、舊的再淡掉，身體不會透明
          t.globalCompositeOperation = 'copy'; t.globalAlpha = Math.min(1, p * 2); t.drawImage(this.prev, gap[0] * (join - 1), gap[1] * (join - 1));
          t.globalCompositeOperation = 'source-over'; t.globalAlpha = Math.min(1, (1 - p) * 2); t.drawImage(cv, 0, 0);
        } else {
          t.globalCompositeOperation = 'copy'; t.globalAlpha = 1 - p; t.drawImage(cv, 0, 0);
          t.globalCompositeOperation = 'lighter'; t.globalAlpha = p; t.drawImage(this.prev, 0, 0);
        }
        ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(this.tmp, 0, 0);
      }
      // 記住沒打光的樣子，給下一次融接用
      const k = this.last.getContext('2d'); k.globalCompositeOperation = 'copy'; k.drawImage(cv, 0, 0);
      shade(cv, ctx, window.battleQuiz?.resolveArenaId());
      this.scorch(ctx, dt);
      const M = this.gear >= 0 && SKIN[this.charId]?.morph, gearSheets = M?.gear;
      if (gearSheets) {
        const gp = M.gearPose?.[this.moveId]?.[idx];
        const targetA = this.moveId === 'ko' ? 0 : (gp && gp.length >= 4 ? gp[3] : (!M.gearPose && this.moveId === 'crit' && idx >= 2 && idx <= 5 ? 0 : 1));
        const da = targetA - this._gearA;
        if (da) this._gearA += Math.sign(da) * Math.min(Math.abs(da), dt * 9);
        if (this._gearA > 0.01) {
          const [pvx, pvy] = M.gearPivot || [192, 192];
          const putG = (sh, op) => {
            const ge = loadSheet(this.charId, sh), gm = ge?.meta;
            if (!ge?.ready || !gm || this.gear >= gm.frames) return;
            ctx.save(); ctx.globalCompositeOperation = op; ctx.globalAlpha = this._gearA;
            if (gp && (gp[0] || gp[1] || gp[2])) {
              ctx.translate(pvx + this.px + gp[0], pvy + this.py - bob + gp[1]);
              if (gp[2]) ctx.rotate(gp[2] * Math.PI / 180);
              ctx.translate(-(pvx + this.px), -(pvy + this.py - bob));
            }
            ctx.drawImage(ge.img, (this.gear % gm.cols) * gm.fw, Math.floor(this.gear / gm.cols) * gm.fh, gm.fw, gm.fh, gm.ox + this.px, gm.oy + this.py - bob, gm.fw, gm.fh);
            ctx.restore();
          };
          putG(gearSheets[1], 'source-over');
          putG(gearSheets[0], 'destination-over');
        }
      }
      const G = SKIN[this.charId]?.gene;
      if (G?.halo && this.moveId !== 'ko') {
        const he = loadSheet(this.charId, G.halo), hm = he?.meta;
        if (he?.ready && hm) {
          this.haloA = ((this.haloA || 0) + (matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : dt * 0.32)) % 6.283185;
          ctx.save(); ctx.globalCompositeOperation = 'destination-over'; ctx.globalAlpha = 0.72;
          ctx.translate(hm.ox + hm.fw / 2 + this.px, hm.oy + hm.fh / 2 + this.py); ctx.rotate(this.haloA);
          ctx.drawImage(he.img, 0, 0, hm.fw, hm.fh, -hm.fw * 0.625, -hm.fh * 0.625, hm.fw * 1.25, hm.fh * 1.25);
          ctx.restore();
        }
      }
      this.flare(ctx, dt, m, idx);
      this.drawOver(ctx, dt);
    }
  }

  // Lightweight Web Audio SFX
  let audioCtx = null;
  function getAudio() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return audioCtx;
    } catch { return null; }
  }
  function tone(type, f1, f2, dur, vol, delay = 0) {
    const c = getAudio(); if (!c) return;
    const now = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f1, now); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), now + dur);
    g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(g).connect(c.destination); o.start(now); o.stop(now + dur);
  }
  function noise(dur, vol, f1, f2) { // 揮爪的風聲、爆裂聲
    const c = getAudio(); if (!c) return;
    const n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain();
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    s.buffer = b; q.type = 'bandpass'; q.Q.value = 0.9; q.frequency.setValueAtTime(f1, c.currentTime); q.frequency.exponentialRampToValueAtTime(f2, c.currentTime + dur);
    g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur); s.connect(q).connect(g).connect(c.destination); s.start();
  }
  const SFX = {
    swing() { noise(0.22, 0.2, 500, 2600); },
    rip() { noise(0.34, 0.34, 3200, 240); tone('sawtooth', 300, 60, 0.3, 0.13); tone('sine', 120, 34, 0.45, 0.2); },
    hit(isBlue, isBoss) {
      if (isBoss) { tone('sine', 540, 140, 0.42, 0.14); return; }
      tone('sawtooth', isBlue ? 520 : 420, isBlue ? 160 : 120, 0.34, 0.11, 0.05);
      tone('sine', 160, 42, 0.38, 0.16, 0.15);
    },
    thud() { tone('sine', 120, 45, 0.18, 0.14); noise(0.12, 0.08, 700, 160); },
    shatter() { noise(0.22, 0.14, 5200, 1800); [1900, 2500, 3100].forEach((f, i) => tone('triangle', f, f * 0.6, 0.16, 0.05, i * 0.04)); },
    charge() { tone('sine', 180, 620, 0.9, 0.09); tone('triangle', 260, 880, 0.9, 0.05, 0.1); },
    mega() { [330, 440, 554, 659, 880].forEach((f, i) => tone('triangle', f, f * 1.04, 0.24, 0.1, i * 0.1)); },
  };

  // 左上角進化石裡的能量：外圈沿著環慢慢流，球裡的液體輕輕起伏，標誌固定不動。跟著角色的畫面更新一起畫，每秒最多 30 次
  // 座標是 mega_gem.webp 一格 192×192 裡的位置；arc＝這一階段外圈亮到幾度；surf＝液面 [x, y]；speed＝液體快慢
  // mega_gem_flow.webp 是把標誌和液體拆開的圖（tools/gem_flow.mjs 產生），每格 88×88，對應 (52, 52) 開始的範圍
  const GEM = { cx: 95.5, ring: [51.5, 64.5], ball: 43.5, turn: 13.75, back: 17.5, speed: 0.8, stages: {
    1: { arc: 119, wave: 3.2, surf: [[52, 112], [61, 117], [97, 125], [119, 101], [140, 78]] },
    2: { arc: 238.5, wave: 3.2, surf: [[52, 99], [77, 107], [101, 109], [125, 95], [140, 78]] },
    3: { arc: 360, glow: 0.32 },
  } };
  class GemFlow {
    constructor(el) {
      this.el = el; this.t = 0; this.wait = 0; this.n = 0; this.fade = 0;
      if (!el || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
      const cv = document.createElement('canvas'); cv.width = cv.height = 192; el.appendChild(cv);
      this.ctx = cv.getContext('2d'); [this.img, this.flow] = ['mega_gem', 'mega_gem_flow'].map((f) => { const i = new Image(); i.src = `${ASSET_BASE}v8_webp/${f}.webp`; return i; });
    }
    step(dt) {
      this.t += dt; this.wait += dt;
      if (!this.ctx || this.wait < 0.028 || [this.img, this.flow].some((i) => !i.complete || !i.naturalWidth)) return;
      const c = this.ctx, n = +this.el.dataset.n || 0, S = GEM.stages[n], { cx, ring, ball } = GEM, R = Math.PI / 180;
      if (n !== this.n) { this.n = n; this.fade = 0; c.clearRect(0, 0, 192, 192); }
      this.fade = Math.min(1, this.fade + this.wait * 3); this.wait = 0;
      if (!S) return;
      c.clearRect(0, 0, 192, 192);
      const spin = (deg, k = 1) => { c.translate(cx, cx); c.rotate(deg * R); c.scale(k, k); c.drawImage(this.img, 576, 0, 192, 192, -cx, -cx, 192, 192); };
      // 外圈：把集滿那張圖的彩色能量慢慢轉，只露出已經亮的那一段
      c.save(); c.globalAlpha = this.fade; c.beginPath();
      if (S.arc < 360) { c.arc(cx, cx, ring[1], -87 * R, (S.arc - 90) * R); c.arc(cx, cx, ring[0], (S.arc - 90) * R, -87 * R, true); } else { c.arc(cx, cx, ring[1], 0, 7); c.moveTo(cx + ring[0], cx); c.arc(cx, cx, ring[0], 0, 7, true); }
      c.clip(); spin(this.t * 360 / GEM.turn); c.restore();
      c.save(); c.globalAlpha = this.fade; c.beginPath(); c.arc(cx, cx, ball, 0, 7); c.clip();
      if (S.surf) { // 球：一直條一直條畫，只推液面和它上面 18 以內的地方，再上面的標誌和反光都不動
        const end = 140, t = this.t * GEM.speed; let k = 0;
        c.drawImage(this.flow, (n - 1) * 88, 0, 88, 88, 52, 52, 88, 88);
        for (let x = 52; x < 140; x += 4) {
          while (k < S.surf.length - 2 && x > S.surf[k + 1][0]) k++;
          const [ax, ay] = S.surf[k], [bx, by] = S.surf[k + 1], y = Math.round(ay + (by - ay) * Math.min(1, Math.max(0, (x - ax) / (bx - ax))));
          const to = y + S.wave * (0.65 * Math.sin(x * 0.075 - t * 2.4) + 0.35 * Math.sin(x * 0.13 + t * 1.7));
          const u = (n - 1) * 88 + x - 52, top = Math.max(56, y - 18);
          c.drawImage(this.flow, u, top - 52, 4, y - top, x, top, 4, to - top); c.drawImage(this.flow, u, y - 52, 4, end - y, x, to, 4, end - to);
        }
        c.drawImage(this.flow, (n + 1) * 88, 0, 88, 88, 52, 52, 88, 88); // 標誌蓋在液體上，不跟著晃
      } else { // 集滿：球裡加一圈反方向的流光
        c.save(); c.globalAlpha = this.fade * S.glow; spin(-this.t * 360 / GEM.back, ball / ring[1]); c.restore();
        const soft = c.createRadialGradient(cx, cx, 35, cx, cx, 41); soft.addColorStop(0, 'transparent'); soft.addColorStop(1, '#000');
        c.globalAlpha = 1; c.globalCompositeOperation = 'destination-in'; c.fillStyle = soft; c.fillRect(48, 48, 95, 95); // 內緣淡出，看不出交界
        c.globalCompositeOperation = 'destination-out'; c.drawImage(this.flow, 352, 0, 88, 88, 52, 52, 88, 88); // 流光不掃過標誌
      }
      c.restore();
    }
  }
  class BattleQuizController {
    constructor() {
      this.prefs = { enabled: true, fighter: (PLAYERS.find((c) => c.default) || PLAYERS[0]).id, scene: 'auto' };
      this.state = null;
      this.pSprite = null;
      this.mSprite = null;
      this.vfx = null;
      this.stageBg = null;
      this.rafId = 0;
      this.lastTs = 0;
      this.timerRaf = 0;
      this.timers = [];
      this.qStartMs = 0;
      this.qLimitSec = 10;
      this.ratio = 1;
      this.onTimeoutCb = null;
      ensureManifest();
    }

    // 各網站可以用 battleQuiz.limits 設定每種題型的秒數
    timeLimitFor(kind) { return Math.round((this.limits?.[kind] || (kind === 'mean' ? 10 : 30)) * (this.state?.dream || 1) * 10) / 10; } // 噩夢會讓時間變短

    renderSetupMarkup() {
      return `
      <fieldset style="margin-top:4px">
        <legend>寶可夢動漫對戰模式</legend>
        <div class="row" role="radiogroup">
          <button type="button" class="btn" role="radio" aria-checked="${this.prefs.enabled}" data-bm-on="1">⚔️ 開啟對戰（含倒數與特效）</button>
          <button type="button" class="btn" role="radio" aria-checked="${!this.prefs.enabled}" data-bm-on="0">📖 一般純文字測驗</button>
        </div>
        ${this.prefs.enabled ? `
        <div class="bm-fighter-grid" role="group" aria-label="選擇出戰角色">
${PLAYERS.map((c) => `
          <button type="button" class="bm-f-card" aria-haspopup="dialog" aria-current="${this.prefs.fighter === c.id}" aria-label="${c.forms[c.id].name}" data-bm-f="${c.id}">${cardArt(c)}</button>`).join('')}
        </div>
        <dialog class="bm-info" aria-labelledby="bmInfoName"></dialog>
        <div class="bm-dl"><button type="button" class="btn" data-bm-dl>檢查對戰素材…</button><span data-bm-dlt role="status"></span></div>
` : ''}
      </fieldset>`;
    }

    // 先把對戰素材存進手機，之後用行動數據玩就不用再下載
    async _offline(btn, txt) {
      if (!btn) return;
      const box = btn.parentNode, sw = navigator.serviceWorker;
      if (!sw || !window.caches) { box.hidden = true; return; }
      if (this.dl) { this.dl.show = (t, off) => { txt.textContent = t; btn.disabled = off; btn.textContent = '下載中'; }; this.dl.show(this.dl.t, true); return; }
      btn.disabled = true;
      try {
        const H = JSON.parse((await (await fetch('sw.js', { cache: 'no-store' })).text()).match(/const H=(\{.*?\})/)[1]);
        const base = new URL('./', location.href).href, all = Object.keys(H).filter((f) => /^(battle_assets\/(?!v6_sheets)|d\/|index\.|phrases)/.test(f));
        const missing = async () => { const c = await caches.open(window.BATTLE_CACHE || 'gsat-vocab'), has = new Set((await c.keys()).map((r) => r.url)); return all.filter((f) => !has.has(base + f + '?h=' + H[f])); };
        const done = () => { btn.hidden = true; txt.textContent = '✓ 對戰素材已存在這台裝置，用行動數據玩不用再下載'; };
        let need = await missing();
        if (!need.length) return done();
        btn.disabled = false; btn.textContent = '先下載對戰素材';
        txt.textContent = need.length > all.length * 0.6 ? '約 37 MB，建議用 Wi-Fi' : `還有 ${need.length} 個檔案沒下載`;
        btn.onclick = async () => {
          const D = this.dl = { t: '', show: (t, off) => { txt.textContent = t; btn.disabled = off; } };
          const say = (t, off = true) => { D.t = t; D.show(t, off); };
          btn.textContent = '下載中'; say('準備中…');
          navigator.storage?.persist?.().catch(() => {});
          await sw.ready;
          if (!sw.controller) await new Promise((r) => { sw.addEventListener('controllerchange', r, { once: true }); setTimeout(r, 3000); });
          const n = need.length; let ok = 0, bad = 0; // 由 sw.js 核對內容後存起來
          const work = async () => {
            for (let f; (f = need.pop());) {
              try { const u = base + f + '?h=' + H[f], r = await fetch(u); if (r.status !== 200) throw 0; await r.arrayBuffer(); ok++; } catch (e) { bad++; }
              say(`${Math.round((ok + bad) / n * 100)}%`);
            }
          };
          await Promise.all([work(), work(), work(), work()]);
          this.dl = null;
          const b = document.querySelector('[data-bm-dl]'), t = document.querySelector('[data-bm-dlt]');
          if (b) await this._offline(b, t);
          if (bad && t) t.textContent = `有 ${bad} 個檔案沒下載成功，再按一次會接著下載`;
        };
      } catch (e) { box.hidden = true; }
    }

    bindSetup(container, rerenderFn) {
      this._offline(container.querySelector('[data-bm-dl]'), container.querySelector('[data-bm-dlt]'));
      container.querySelectorAll('[data-bm-on]').forEach((b) => {
        b.onclick = () => { this.prefs.enabled = b.dataset.bmOn === '1'; rerenderFn(); };
      });
      container.querySelectorAll('[data-bm-f]').forEach((b) => {
        b.onclick = () => this._info(container, b.dataset.bmF);
      });
    }

    // 點角色圖跳出介紹，按「選牠出戰」才換角色
    _info(container, id) {
      const box = container.querySelector('.bm-info'), c = PLAYERS.find((x) => x.id === id), [moves, up] = c.card.moves.split('｜');
      box.innerHTML = `
        <div class="bm-info-in">
          <div class="bm-info-art">${cardArt(c)}</div>
          <h2 class="bm-info-name" id="bmInfoName">${c.forms[id].name}</h2>
          <span class="bm-f-tag">${c.card.tag}</span>
          <p>${moves}</p>${up ? `<p>${up}</p>` : ''}
          <p class="bm-f-trait">${c.card.trait}</p>
          <div class="bm-info-act"><button type="button" class="btn" data-bm-close>返回</button><button type="button" class="btn main" data-bm-pick>選牠出戰</button></div>
        </div>`;
      box.querySelector('[data-bm-close]').onclick = () => box.close();
      box.querySelector('[data-bm-pick]').onclick = () => {
        this.prefs.fighter = id;
        container.querySelectorAll('[data-bm-f]').forEach((b) => b.setAttribute('aria-current', String(b.dataset.bmF === id)));
        box.close();
      };
      box.onclick = (e) => { if (e.target === box) box.close(); }; // 點視窗外面也會關
      box.showModal();
    }

    startSession(kind) {
      this.destroy(); this.asking = null; this.best = 0; // best＝這場最高連擊
      if (!this.prefs.enabled) { this.state = null; return; }
      setTimeout(getAudio, 60); // 先啟動音效，第一次打中才不會頓一下
      // 每一場隨機換場地，不會連續兩場一樣
      const others = ARENA_LABELS.map(([id]) => id).filter((id) => id !== this.scene);
      this.scene = others[Math.floor(Math.random() * others.length)];
      this.height = 0;
      const first = pickFirst(), lead = FIRSTS[first] || OPENER; pickEvolution(this.prefs.fighter);
      this.state = {
        fighter: this.prefs.fighter,
        pHp: P_MAX, mHp: lead.hp, mMax: lead.hp, combo: 0,
        stage: 1, veil: false, rage: false, lastBoss: '', boss: pickBoss(), dream: 0, fury: false,
        megaDone: false, megaPending: false,
        guard: guardsOf(this.prefs.fighter),
        barrier: null, barrierHits: 0, barrierUsed: false, // 念力屏障：null／intact／cracked
        kind, lastMove: '',
        ...(first && { first, entering: true }), // 第一關不是超夢時才有
      };
      const mutant = pickVariant(this.state.boss); if (mutant) this.state.mutant = mutant;
      if (mutant && BOSSES[mutant].field) setTimeout(() => ['smoke', 'nebula', 'stars', 'ground'].forEach((n) => { new Image().src = `${ASSET_BASE}vfx/${BOSSES[mutant].field}_${n}.webp`; }), 6000); // 氣場的圖先載好
      ensureManifest().then(() => this.state && preloadFighter(this.prefs.fighter, this.final.char, this.first.char, BOSSES[this.state.mutant]?.char));
    }

    resolveArenaId() { return this.scene || 'stadium'; }

    mountInto(hostEl, kind) {
      if (!this.prefs.enabled || !this.state || !hostEl) return;
      this.state.kind = kind;
      const f = FIGHTERS[this.state.fighter];
      const pPct = Math.max(0, this.state.pHp / maxHp(this.state) * 100);
      const mPct = Math.max(0, this.state.mHp / this.state.mMax * 100);
      const limit = this.timeLimitFor(kind);

      let shell = hostEl.querySelector('#bmWrap');
      if (shell && !this.pSprite) { shell.remove(); shell = null; } // 切到別的分頁再回來：重新搭一次
      if (!shell) {
        hostEl.insertAdjacentHTML('afterbegin', `
        <div class="bm-wrap" id="bmWrap">
          <div class="bm-arena" id="bmArena">
            <div class="bm-hud">
              <div id="bmPCard"><span><b id="bmPName">${f.name}</b> <i id="bmPHpN">${this.state.pHp}</i></span><div class="bm-hp-track"><div class="bm-hp-ghost" id="bmPHpG" style="width:${pPct}%"></div><div class="bm-hp-fill" id="bmPHpF" style="width:${pPct}%"></div></div><span class="bm-gem" id="bmMegaGauge" role="img"><i></i><i></i><i></i><i></i></span></div>
              <div><span><i id="bmMHpN">${this.state.mHp}</i> <b id="bmMName">${this.bossName}</b></span><div class="bm-hp-track"><div class="bm-hp-ghost" id="bmMHpG" style="width:${mPct}%"></div><div class="bm-hp-fill" id="bmMHpF" style="width:${mPct}%"></div></div></div>
            </div>
            <div class="bm-dark" id="bmDark"></div>
            <div class="bm-trait" id="bmTrait" hidden></div>
            <div class="bm-ward" id="bmWard" hidden></div>
            <div class="bm-btag" id="bmBTag" hidden></div>
            <div class="bm-dream" id="bmDream" hidden></div>
            <div id="bmComboSlot"></div>
            <div class="bm-fighter left" id="bmLeftF"><div class="bm-shadow"></div><canvas id="bmPCanvas"${bigCanvas(PLAYER[this.prefs.fighter].bigCanvas)}></canvas></div>
            <div class="bm-fighter right" id="bmRightF"><div class="bm-shadow"></div><canvas id="bmMCanvas" width="384" height="384"></canvas></div>
          </div>
          <div class="bm-line">
            <div class="bm-timer"><div class="bm-timer-fill" id="bmTFill"></div><i style="left:33.33%"></i><i style="left:66.66%"></i><p><span id="bmTHint">${f.moves.crit.hint}</span><b id="bmTNum">${Math.ceil(limit)} 秒</b></p></div>
            <div id="bmResult" hidden></div>
          </div>
        </div>`);

        const arena = document.getElementById('bmArena');
        this.pSprite = new SpritePlayer(document.getElementById('bmPCanvas'), this.state.fighter);
        if (this.state.morph) { const mc = FIGHTERS[this.state.fighter]?.morph?.cases?.[this.state.morph.id]; if (mc?.gear !== undefined) this.pSprite.gear = mc.gear; }
        const room = PLAYER[this.prefs.fighter].bigCanvas; if (room?.length) [, , this.pSprite.px, this.pSprite.py] = room;
        this.mSprite = new SpritePlayer(document.getElementById('bmMCanvas'), this.foe.char);
        this.gemFlow = new GemFlow(document.getElementById('bmMegaGauge'));
        if (this.foe.canvas) this.mSprite.widen(this.foe.canvas);
        this._size();
        if (this.state.rage) this.mSprite.rest = this.rageRest;
        if (this.state.nap) this.mSprite.rest = 'nap';
        this._syncShield();
        this.pSprite.play(this.state.pHp <= 0 ? 'ko' : 'idle', { loop: this.state.pHp > 0, holdLast: this.state.pHp <= 0 });
        this.mSprite.play(this.state.mHp <= 0 ? 'ko' : this.state.barrier || this.state.nap ? this.mSprite.rest : 'idle', { loop: this.state.mHp > 0, holdLast: this.state.mHp <= 0 });
        if (this.state.entering) { delete this.state.entering; this.mSprite.play('enter'); }
        this._cloneUI();

        this.vfx?.destroy();
        this.vfx = window.BattleVFXEngine ? new window.BattleVFXEngine(arena) : null;
        this.initStageBgIfReady();

        this._startLoop();
        if (this.asking) this.startQuestionTimer(...this.asking);
      }
      this.applyArena();
      this._updateUI();
    }

    // 答題前呼叫：把螢幕剩下的高度給對戰畫面。同一場只縮不放，畫面才不會忽大忽小
    fit(bodyEl, typed) {
      const arena = document.getElementById('bmArena');
      if (!arena || !bodyEl) return;
      bodyEl.classList.remove('tight');
      const max = innerWidth > 700 ? 340 : 250, room = () => innerHeight - (bodyEl.getBoundingClientRect().bottom + scrollY - arena.offsetHeight) - 8;
      let h = typed ? 132 : room();
      if (!typed && h < 150) { bodyEl.classList.add('tight'); h = room(); }
      h = Math.round(Math.max(typed ? 132 : 128, Math.min(max, h, this.height || max)));
      if (Math.abs(h - (this.height || 0)) < 2) return;
      this.height = h; arena.style.height = h + 'px';
    }
    // 倒數那一列在答題後變成結果和「下一題」
    showResult(html) {
      const r = document.getElementById('bmResult'), t = document.querySelector('.bm-timer');
      if (!r || !t) return; r.hidden = !html; t.hidden = !!html; r.innerHTML = html || '';
    }

    initStageBgIfReady() {
      const arena = document.getElementById('bmArena');
      if (!arena || !window.BattleStageBG) return;
      if (this.stageBg) return;
      this.stageBg = new window.BattleStageBG(arena, { assets: ASSET_BASE + 'stage_bg/assets/' });
      this.applyArena();
    }

    // 腳底跟著背景的地面走：畫面變扁時背景會多裁掉上下，平台位置會移動
    _ground() {
      const arena = document.getElementById('bmArena'), lf = document.getElementById('bmLeftF'), rf = document.getElementById('bmRightF');
      if (!arena || !lf || !rf) return;
      const w = arena.clientWidth, h = arena.clientHeight, canal = this.stageBg?.arena === 'canal';
      if (!w || !h) return;
      const fit = Math.min(1, (h / w) * (16 / 9)), up = canal ? Math.max(3, h * (0.5 - 0.28 / fit)) : 0;
      lf.style.bottom = canal ? `${up.toFixed(1)}px` : h < 170 ? '4px' : '10px'; rf.style.bottom = canal ? `${up.toFixed(1)}px` : h < 170 ? '5px' : '14px';
      // 手機畫面扁、角色變小時，往中間靠一點才會站在平台上
      const near = (el) => { const side = h < 170 && w < 700 ? Math.max(0, w * 0.21 - el.offsetWidth / 2) : 0; return side > 16 ? `${side.toFixed(1)}px` : ''; };
      lf.style.left = near(lf); rf.style.right = near(rf); this._fieldFit();
    }

    // field：BOSS 自己散發的氣場。身邊最黑、往外慢慢暈開，場景跟著變暗，星雲繞著牠慢慢轉
    _field() {
      const st = this.state, F = this.final, arena = document.getElementById('bmArena');
      const on = !!F.field && st.stage === 2 && !this.between && st.mHp > 0;
      let e = this.fieldEl; if (e && !e.isConnected) e = this.fieldEl = null;
      if (!on) { if (!(F.field && st.stage === 2 && e?.classList.contains('on') && this.mSprite && this.mSprite.moveId !== 'ko')) e?.classList.remove('on'); return; } // 最後一擊打中、倒下時才散開（_fieldStep）
      if (!e && arena) {
        arena.insertAdjacentHTML('beforeend', `<div class="bm-field ${F.field}" id="bmField" aria-hidden="true"><i class="veil"></i><div class="core" id="bmFieldCore"><i class="dusk"></i><i class="smoke" id="bmFieldA"></i><i class="neb" id="bmFieldB"></i><i class="star" id="bmFieldC"></i><i class="ember"></i><i class="void"></i></div><i class="ground"></i></div>`);
        e = this.fieldEl = document.getElementById('bmField'); this.fieldSpin = ['A', 'B', 'C'].map((k) => document.getElementById('bmField' + k)); void e?.offsetWidth;
      }
      if (!e) return;
      this._fieldFit(); e.classList.add('on'); e.classList.toggle('deep', this.mSprite?.rest === 'rage');
    }
    _fieldFit() { // 圓心對準 BOSS 的身體中間
      const e = this.fieldEl, rf = e?.isConnected && document.getElementById('bmRightF'); if (!rf) return;
      e.style.setProperty('--fx', `${rf.offsetLeft + rf.offsetWidth * 0.44}px`); e.style.setProperty('--fy', `${rf.offsetTop + rf.offsetHeight * 0.56}px`); e.style.setProperty('--fw', `${rf.offsetWidth}px`); e.style.setProperty('--ff', `${rf.offsetTop + rf.offsetHeight * 0.97}px`);
    }
    _fieldStep(dt) {
      if (this.state?.mHp <= 0 && this.mSprite?.moveId === 'ko') this.fieldEl.classList.remove('on'); // 跟角色用同一個節奏更新，站著等答題時不會多耗電
      if (!this.fieldEl?.isConnected || !this.fieldEl.classList.contains('on') || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
      const v = this.fieldV = (this.fieldV ?? 1) + ((this.fieldEl.classList.contains('surge') ? 5 : 1) - (this.fieldV ?? 1)) * Math.min(1, dt * 3), t = this.fieldT = (this.fieldT || 0) + dt * v;
      [-2.2, 3.4, 1.5].forEach((w, i) => { const b = 1 + 0.03 * Math.sin(t * (0.7 + i * 0.23) + i * 2); this.fieldSpin[i].style.transform = `rotate(${(t * w).toFixed(2)}deg) scale(${b.toFixed(4)})`; });
    }

    // 運河場景的地面比較高，巨大的對手要再小一點，頭才不會頂到血條
    // [對手, 我方] 的大小：我方自己的 size，再乘上特別巨大的對手讓我方縮小的倍率
    sizes() { const [foe, me] = this.foe.size || [1, 1]; return [foe, +(me * (PLAYER[this.prefs.fighter].size || 1)).toFixed(3)]; }
    _size() {
      const low = this.foe.size && this.resolveArenaId() === 'canal', [foe, me] = this.sizes().map((v, i) => low ? +(v * [0.9, 0.94][i]).toFixed(3) : v), put = (id, v) => { const e = document.getElementById(id); if (e && (v !== 1 || e.dataset.size)) { e.dataset.size = v; e.style.setProperty('--size', v); } };
      put('bmRightF', foe); put('bmLeftF', me);
    }

    // 巨大的對手登場：鏡頭先推近，再拉遠到裝得下牠；我方在拉遠的時候變小，背景和兩邊角色用同一條曲線
    _pullBack() {
      const arena = document.getElementById('bmArena'), els = ['bmLeftF', 'bmRightF'].map((id) => document.getElementById(id));
      const box = (e) => [e.offsetLeft + e.offsetWidth / 2, e.offsetTop + e.offsetHeight, e.offsetWidth], was = els.every(Boolean) && els.map(box);
      this._size(); this._ground();
      if (!arena || !was || !els[0].animate || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
      const IN = 480, ALL = 1900, NEAR = this.resolveArenaId() === 'canal' ? 0.06 : 0.14, W = arena.clientWidth / 2, H = arena.clientHeight / 2, ease = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * k * (k * (k * 6 - 15) + 10); };
      const back = (t) => ease((t - IN) / (ALL - IN)), zoom = (t) => 1 + NEAR * (t < IN ? ease(t / IN) : 1 - back(t));
      els.forEach((e, i) => {
        const to = box(e), from = i ? to : was[0], frames = Array.from({ length: 39 }, (_, n) => {
          const t = ALL * n / 38, z = zoom(t), k = back(t), at = (a) => from[a] + (to[a] - from[a]) * k;
          return { translate: `${(W + (at(0) - W) * z - to[0]).toFixed(2)}px ${(H + (at(1) - H) * z - to[1]).toFixed(2)}px`, scale: String(at(2) / to[2] * z) };
        });
        e.animate(frames, { duration: ALL });
      });
      this.stageBg?.zoomBy?.(zoom, ALL);
    }

    applyArena() {
      const id = this.resolveArenaId();
      if (this.stageBg) this.stageBg.setArena(id);
      const arena = document.getElementById('bmArena');
      this._footObs?.disconnect(); this._ground();
      if (arena && window.ResizeObserver) { this._footObs = new ResizeObserver(() => this._ground()); this._footObs.observe(arena); }
    }

    _startLoop() {
      cancelAnimationFrame(this.rafId);
      this.lastTs = performance.now();
      let slow = 1 / 60, seen = 0, raf = this.lastTs, busyAt = 0;
      const loop = (now) => {
        if (!document.getElementById('bmArena')) return;
        this.rafId = requestAnimationFrame(loop);
        const gap = Math.min(0.05, Math.max(0.001, (now - raf) / 1000)); raf = now;
        // 省電：出招時每秒畫 60 次，站著等答題時 30 次就夠順，手機比較不燙
        const act = (s) => s && (s.hold > 0 || s.over || s.heat || (s.moveId !== 'idle' && s.moveId !== s.rest && !(s.holdLast && s.moveId === s.shownId && s.frame >= (loadSheet(s.charId, s.moveId)?.meta.frames || 1) - 1)));
        if (act(this.pSprite) || act(this.mSprite) || act(this.cSprite) || this.vfx?.active) busyAt = now;
        const fps = now - busyAt < 250 ? 60 : 30;
        if (this.stageBg) this.stageBg.fps = fps;
        if (now - this.lastTs < 1000 / fps - 5) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
        // 手機跑不動時，自動降低背景解析度，讓動作保持順
        slow = slow * 0.97 + gap * 0.03;
        if (++seen > 150 && slow > 1 / 40 && this.stageBg && (this.stageBg.maxScale || 2.25) > 1.5) { this.stageBg.maxScale = (this.stageBg.maxScale || 2.25) > 2 ? 2 : 1.5; this.stageBg.resize?.(); seen = 0; slow = 1 / 60; }
        this.lastTs = now;
        this.pSprite?.step(dt);
        this.cSprite?.step(dt);
        this.mSprite?.step(dt);
        this.gemFlow?.step(dt);
        if (this.fieldEl) this._fieldStep(dt);
      };
      this.rafId = requestAnimationFrame(loop);
    }

    startQuestionTimer(kind, onTimeout) {
      this.asking = [kind, onTimeout]; // 這一題還沒答，切走再回來要接著倒數
      this.stopTimer();
      if (!this.prefs.enabled || !this.state) return;
      if (this.between && this._evolveBusy()) { // 很快就按下一題：先把進化看完，倒數先不走
        this.state.waitFinal = true; this.ratio = 1; this._updateTimerUI(this.timeLimitFor(kind), 1);
        this._later(() => this.startQuestionTimer(kind, onTimeout), 200); return;
      }
      if (this.state.stage === 2 && this.introEnd > performance.now()) { // BOSS 還在變異：播完才開始倒數
        this.ratio = 1; this._updateTimerUI(this.timeLimitFor(kind), 1);
        this._later(() => this.startQuestionTimer(kind, onTimeout), this.introEnd - performance.now() + 20); return;
      }
      if (this.between) {
        this._clearTimers(); this._enterFinal(); this.ratio = 1; this._updateTimerUI(this.timeLimitFor(kind), 1);
        this._later(() => this.startQuestionTimer(kind, onTimeout), 1500); return;
      }
      this.qLimitSec = this.timeLimitFor(kind);
      this.qStartMs = performance.now();
      this.ratio = 1;
      this.onTimeoutCb = onTimeout;
      let shown = 0;
      const tick = () => {
        if (!this.state || !document.getElementById('bmTFill')) return;
        const elapsed = (performance.now() - this.qStartMs) / 1000;
        const left = Math.max(0, this.qLimitSec - elapsed);
        this.ratio = left / this.qLimitSec;
        if (left <= 0 || elapsed - shown > 0.045) { shown = elapsed; this._updateTimerUI(left, this.ratio); }
        if (left <= 0) {
          this.stopTimer();
          const cb = this.onTimeoutCb; this.onTimeoutCb = null;
          if (cb) cb();
          return;
        }
        this.timerRaf = requestAnimationFrame(tick);
      };
      this.timerRaf = requestAnimationFrame(tick);
    }

    stopTimer() { cancelAnimationFrame(this.timerRaf); this.timerRaf = 0; }

    _updateTimerUI(leftSec, r) {
      const f = FIGHTERS[this.state.fighter];
      const fill = document.getElementById('bmTFill'), num = document.getElementById('bmTNum'), hint = document.getElementById('bmTHint');
      if (fill) { fill.style.transform = `scaleX(${r.toFixed(4)})`; fill.className = 'bm-timer-fill' + (r <= 0.33 ? ' danger' : r <= 0.66 ? ' mid' : ''); }
      const sec = Math.ceil(leftSec) + ' 秒';
      if (num && num.textContent !== sec) num.textContent = sec;
      const mc = this.state.morph && f.morph?.cases?.[this.state.morph.id];
      if (hint) hint.textContent = r > 0.66 ? (this.state.nap && this.foe.nap.text.hint) || this._airHint(true) || mc?.skill?.hint || f.moves.crit.hint : this._bossHint(r > 0.33) || (r > 0.33 ? f.moves.med.hint : f.moves.light.hint);
    }

    // 氣閘（半血前，快答沒有加成）、德爾塔氣流（半血後，連對不夠就減傷）的提醒
    _airHint(quick) {
      const st = this.state, F = this.final; if (st.stage !== 2) return '';
      if (!st.rage) return quick && F.airlock ? F.airlock.text.slow : '';
      const D = F.delta; if (!D) return '';
      return st.combo < D.combo ? fill(D.text.slow, D.combo - st.combo) : quick ? D.text.open : '';
    }

    // 答得不夠快會吃虧的 BOSS，倒數條改成提醒（mid：中速區，否則是慢速區）
    _bossHint(mid) {
      const st = this.state, F = this.final; if (st.stage !== 2) return '';
      if (!mid && st.veil) return F.veil.text.slow;
      const air = this._airHint(false); if (air) return air;
      if (!mid && st.rage && F.doom) return F.doom.text.slow;
      if (!mid && F.recoil) return F.recoil.text.slow;
      return st.rage && F.evade ? F.evade.text.slow : '';
    }

    _later(fn, ms) { const id = setTimeout(fn, ms); this.timers.push(id); return id; }
    _clearTimers() { this.timers.forEach(clearTimeout); this.timers = []; }

    // 玩家按得很快時，先把上一題收乾淨：沒打中的不再打、進化直接完成、字樣和放大效果拿掉
    _flush() {
      if (this.state?.healing) { this.state.healing = 0; this._updateUI(); }
      if (this.state?.mHealing) { this.state.mHealing = 0; this._updateUI(); }
      this._clearTimers();
      this.pending = null;
      this.flying?.cancel(); this.flying = null;
      this.flying2?.cancel(); this.flying2 = null;
      if (this.pSprite) { this.pSprite.onFrame = null; this.pSprite.hold = 0; }
      const arena = document.getElementById('bmArena');
      arena?.querySelectorAll('.bm-ko').forEach((e) => e.remove());
      arena?.classList.remove('finisher-p', 'finisher-m', 'mega-cin');
      this.evolving?.();
      // 該進化但動畫還沒開始就換題：直接換成進化型態，不讓這次進化消失
      this._syncShield(true);
      if (this.state?.nap && this.mSprite && this.mSprite.rest !== 'nap') { this.mSprite.rest = 'nap'; this.mSprite.play('nap', { loop: true }); } // 還沒演到睡著就換題
      const st = this.state, G = st?.megaDue && !st.megaDone && MEGA[st.fighter];
      if (G) {
        Object.assign(st, { megaDone: true, megaPending: false, fighter: G.to });
        st.pHp = Math.min(maxHp(st), st.pHp + RULES.evolveHeal);
        this._applyEvoTraits(st, G, false);
        this.pSprite?.setChar(G.to); this.pSprite?.play('idle', { loop: true });
        this._banner(G.line, G.bar); this._updateUI();
      }
      if (st) st.megaDue = 0;
      this._mutate(true); // 變異還沒播就換題：直接變好
      this._dreamUI(); this._cloneUI();
    }
    // 讓超夢的站姿和光罩跟目前的屏障狀態一致
    _syncShield(now) {
      const st = this.state, m = this.mSprite;
      if (!st || !m || st.stage !== 1 || m.charId !== OPENER.char || !BARRIER) return;
      m.shield = st.barrier; m.rest = BARRIER.pose[st.barrier] || 'idle';
      if (now && st.mHp > 0 && m.moveId !== m.rest && ['idle', 'guard', 'crack', 'barrier'].includes(m.moveId)) m.play(m.rest, { loop: true });
    }
    // 打瞌睡（角色檔的 nap）：睡著、回血，睡到下一題答完。數值在 onAnswer 就算好了，這裡只負責演出
    _sleep() {
      const st = this.state, m = this.mSprite, N = this.foe.nap;
      if (!st?.nap || !m || m.rest === 'nap') return;
      if (this._evolveBusy()) { this._later(() => this._sleep(), 200); return; } // 我方正在進化，等播完再睡
      const gain = () => { const n = st.mHealing; if (!n) return; st.mHealing = 0; this._pop(80, 13, `+${n} HP`, N.text.name, 'heal'); this._updateUI(); };
      m.rest = 'nap'; m.heat = null;
      this._banner(N.text.sleep, 'heal'); this._updateUI();
      m.play('sleep', { onFrame: (i) => { if (i === N.healAt) gain(); } });
      this._later(gain, 1400); // 圖沒載到也照樣回血
    }
    _openBarrier() {
      const st = this.state, m = this.mSprite;
      if (!st || !m || st.stage !== 1 || !st.barrier || m.rest !== 'idle') return; // 已經開好了
      if (this._evolveBusy()) { this._later(() => this._openBarrier(), 200); return; } // 我方正在進化，等播完再開盾
      m.rest = BARRIER.pose[st.barrier];
      this._banner(BARRIER.text.open, 'guard');
      m.play('barrier', { loop: false, onFrame: (i) => { if (i === 3) SFX.charge(); if (i === 6) { m.shield = st.barrier; this._updateUI(); } } });
      this._later(() => { m.shield = st.barrier; this._updateUI(); }, 1000);
    }
    // 破盾動畫：第 2 格爆裂，配碎盾聲、小震動和卡幀
    _crash(at) {
      this.mSprite?.play('break', { loop: false, onFrame: (i) => {
        if (this.mSprite) this.mSprite.heat = null; // 火焰的焦黑染色不要染到水晶碎片
        if (i === 1) { if (this.mSprite) this.mSprite.mix = 0; SFX.shatter(); this._thud(); for (const m of [this.pSprite, this.mSprite]) if (m) m.hold = 0.045; }
        at(i);
      } });
    }
    // 破盾圖還沒載到時：短暫閃光加六角碎片
    _shatter(big) {
      const rf = document.getElementById('bmRightF'); if (!rf) return;
      const box = document.createElement('div'); box.className = 'bm-shards' + (big ? ' big' : '');
      box.innerHTML = '<b></b>' + Array.from({ length: big ? 18 : 11 }, (_, i, n = big ? 18 : 11) => {
        const a = i / n * Math.PI * 2 + (i % 3) * 0.2, r = (big ? 78 : 56) + (i * 7 % 5) * 5, c = 9 + (i * 5 % 4) * 3;
        return `<i style="left:${50 + Math.cos(a) * 34}%;top:${50 + Math.sin(a) * 34}%;width:${c}%;--x:${(Math.cos(a) * r).toFixed(0)}px;--y:${(Math.sin(a) * r).toFixed(0)}px;--r:${(i % 2 ? 1 : -1) * (90 + i * 13)}deg"></i>`;
      }).join('');
      rf.appendChild(box); setTimeout(() => box.remove(), 900);
      SFX.shatter();
    }
    // 正要進化或進化中；超過 7 秒就不等了，避免卡住
    _evolveBusy() {
      const st = this.state, t = performance.now();
      return !!(st && ((st.megaDue && t - st.megaDue < 7000) || (st.megaPending && t - (st.evoAt || 0) < 7000)));
    }

    _pop(xPct, yPct, numText, label, cls) {
      const arena = document.getElementById('bmArena'); if (!arena) return;
      const el = document.createElement('div');
      el.className = 'bm-pop ' + cls;
      el.style.left = xPct + '%'; el.style.top = yPct + '%';
      el.innerHTML = `<span class="n">${numText}</span><span class="l">${label}</span>`;
      arena.appendChild(el);
      this._later(() => el.remove(), 1200);
    }
    _banner(text, extra = '') {
      const arena = document.getElementById('bmArena'); if (!arena) return;
      arena.querySelectorAll('.bm-banner').forEach((x) => x.remove());
      const b = document.createElement('div');
      b.className = 'bm-banner' + (extra ? ' ' + extra : '');
      b.textContent = text;
      arena.appendChild(b);
      this._later(() => b.remove(), 1500);
    }
    _koStamp(text, cls = '') {
      const arena = document.getElementById('bmArena'); if (!arena) return;
      const s = document.createElement('div');
      s.className = 'bm-ko' + (cls ? ' ' + cls : '');
      s.textContent = text;
      arena.appendChild(s);
      setTimeout(() => s.remove(), 1400);
    }

    _updateUI() {
      if (!this.state) return;
      const st = this.state, f = FIGHTERS[st.fighter];
      const pPct = Math.max(0, (st.pHp - (st.healing || 0)) / maxHp(st) * 100), mPct = Math.max(0, (st.mHp - (st.mHealing || 0)) / st.mMax * 100);
      const pf = document.getElementById('bmPHpF'), pg = document.getElementById('bmPHpG'), pn = document.getElementById('bmPHpN');
      const mf = document.getElementById('bmMHpF'), mg = document.getElementById('bmMHpG'), mn = document.getElementById('bmMHpN');
      if (pf) { pf.style.width = pPct + '%'; pf.className = 'bm-hp-fill' + (pPct <= 25 ? ' low' : pPct <= 55 ? ' warn' : ''); }
      if (pg) pg.style.width = pPct + '%';
      if (pn) pn.textContent = Math.max(0, st.pHp - (st.healing || 0));
      if (mf) { mf.style.width = mPct + '%'; mf.className = 'bm-hp-fill' + (mPct <= 25 ? ' low' : mPct <= 55 ? ' warn' : ''); }
      if (mg) mg.style.width = mPct + '%';
      if (mn) mn.textContent = Math.max(0, st.mHp - (st.mHealing || 0));
      const pName = document.getElementById('bmPName');
      if (pName) pName.textContent = f.name;
      const mName = document.getElementById('bmMName'); if (mName) mName.textContent = this.bossName;
      const cs = document.getElementById('bmComboSlot');
      const own = MEGA[this.prefs.fighter], evolved = st.megaDone && !st.megaPending;
      if (cs) cs.innerHTML = st.combo >= 2 ? `<div class="bm-combo${f.comboClass ? ' ' + f.comboClass : ''}">${words(f).combo(st.combo, own?.brief && evolved, evolved && own.tag)}</div>` : '';
      this._gem();
      const wd = document.getElementById('bmWard'), shown = this.mSprite?.shield;
      if (wd) { wd.hidden = !shown; if (shown) { wd.className = 'bm-ward ' + shown; wd.innerHTML = `<b></b>${BARRIER.text[shown]}`; } }
      const bt = document.getElementById('bmBTag'), tag = st.mHp > 0 && this.foe.tag, on = st.rage || !!st.nap;
      if (bt) { bt.hidden = !tag; if (tag) { bt.textContent = tag[on ? 1 : 0]; bt.classList.toggle('on', on); } }
      document.getElementById('bmRightF')?.classList.toggle(this.final.glow || 'night', !!tag && this.mSprite?.rest === 'rage');
      document.getElementById('bmRightF')?.classList.toggle('gone', !!tag === false && st.stage === 2 && !!this.final.tag);
      this._dreamUI(); this._joltUI();
      if (this.final.field || this.fieldEl) this._field();
      const tr = document.getElementById('bmTrait');
      if (tr) {
        const aura = auraOf(st), W = words(f), C = f.clone, S = f.shelter, M = f.morph || FIGHTERS[MEGA[st.fighter]?.to]?.morph;
        tr.hidden = !aura && !C && !S && !M;
        if (C) { // 水分身：還能召喚或在場時亮著，被打掉後變暗
          tr.className = 'bm-trait' + (st.clone !== 'gone' ? ' on' : '');
          tr.setAttribute('aria-label', st.clone === 'gone' ? C.off : st.clone ? C.on : C.ready);
          tr.innerHTML = `<b>${C.icon}</b>`;
        } else if (S) { // 月光守護：回血還沒用掉時亮著
          tr.className = 'bm-trait moon' + (st.sheltered ? '' : ' on');
          tr.setAttribute('aria-label', st.sheltered ? S.off : S.on);
          tr.innerHTML = `<b>${S.icon}</b>`;
        } else if (M) { // 變身：進化前顯示待命，進化後顯示複製到的 BOSS 特性
          const mc = st.morph && (M.cases[st.morph.id] || M.cases.mewtwo);
          const on = !!(mc && (st.morph.left !== undefined ? st.morph.left > 0 : st.morph.kind === 'waterPower' ? st.pHp > maxHp(st) / 2 : true));
          tr.className = 'bm-trait' + (on ? ' on' : '');
          tr.setAttribute('aria-label', mc ? (on ? mc.ready : mc.off || mc.ready) : M.ready);
          tr.innerHTML = `<b>${mc ? mc.icon : M.icon}</b>${on ? `<em>${mc.short}</em>` : ''}`;
        } else if (aura) {
          tr.className = 'bm-trait' + (st.guard > 0 ? ' on' : '');
          tr.setAttribute('aria-label', st.guard > 0 ? W.guardOn(aura.name, st.guard) : W.guardOff(aura.name));
          tr.innerHTML = `<b>${aura.icon}</b>${lastStand(st) ? `<em>${W.power(plus(aura.lastStand))}</em>` : ''}`;
        }
      }
    }

    // 噩夢狀態：畫面邊緣和倒數條變紫，標出時間少幾成
    _dreamUI() {
      const d = this.state?.pHp > 0 && this.state.dream, el = document.getElementById('bmDream');
      if (el) { el.hidden = !d; if (d) el.innerHTML = `<b>${fill(this.final.dream.text.screen, Math.round((1 - d) * 100))}</b>`; }
      document.querySelector('.bm-timer')?.classList.toggle('dream', !!d);
    }
    // 震盪狀態：畫面上方標出下一次答對不算連對
    _joltUI() {
      const st = this.state, old = document.getElementById('bmJolt'), on = st?.jolt && st.pHp > 0;
      if (!on) { old?.remove(); return; }
      if (old) return;
      const el = document.createElement('div'); el.id = 'bmJolt'; el.className = 'bm-jolt'; el.textContent = this.foe.moves[st.jolt].jolt.screen;
      document.getElementById('bmArena')?.appendChild(el);
    }
    // 分身（角色檔的 clone）：用自己的一套圖站在本體旁邊。state.clone：沒有值＝還沒召喚、on＝在場、gone＝被打掉，整場不再出現
    _clone() {
      const lf = document.getElementById('bmLeftF'), C = this.state && FIGHTERS[this.state.fighter].clone;
      if (this.cSprite || !C || !lf) return this.cSprite;
      lf.insertAdjacentHTML('beforeend', '<div class="bm-clone" id="bmClone"><div class="bm-shadow"></div><canvas id="bmCCanvas" class="big" width="532" height="496"></canvas></div>');
      this.cSprite = new SpritePlayer(document.getElementById('bmCCanvas'), C.char);
      return this.cSprite;
    }
    _cloneBox(lf) { return document.getElementById('bmClone') || lf; } // 擋招時，BOSS 的特效打在分身身上
    // 讓畫面上的分身跟目前狀態一致（換題、重搭畫面時）
    _cloneUI() {
      const st = this.state, s = this.cSprite;
      if (st?.clone === 'on') { if (s) { s.onFrame = null; s.hold = 0; } else this._clone()?.play('idle', { loop: true }); return; }
      if (!s) return;
      if (s.moveId === 'guard') this._cloneBreak(true); // 擋到一半就換題：直接碎掉
      else if (s.moveId !== 'shatter' || !loadSheet(s.charId, 'shatter')?.ready) this._cloneOff();
    }
    _cloneOff() {
      const c = this.cSprite?.charId; this.cSprite = null; document.getElementById('bmClone')?.remove();
      if (c && this.state?.clone === 'gone') for (const k of Object.keys(SHEET_CACHE)) if (k.startsWith(c + '_')) delete SHEET_CACHE[k]; // 不會再用到，放掉記憶體
    }
    _cloneSummon(C) {
      this.state.clone = 'on';
      this._later(() => { this._clone()?.play('summon'); SFX.charge(); }, 200);
      this._later(() => this._banner(C.line, 'clone'), 950);
    }
    // 分身跟著出同一招，晚一點點打中，跳自己的傷害數字
    _cloneStrike(C, id, mv, dmg, rf, last) {
      const s = this._clone(), hits = C.hits[id], end = hits[hits.length - 1], body = MANIFEST?.[this.state.fighter]?.[mv.sheet]?.dur, fly = C.shot?.[id] !== undefined && mv.shot && body ? body.slice(mv.shot[1], mv.shot[2]).reduce((a, b) => a + b, 0) : 0; let done = false;
      const land = () => { if (done) return; done = true; if (dmg > 0) this._pop(63, 27, `-${dmg}`, C.name, mv.pop); };
      this._later(() => s?.play(id, { onFrame: (i) => {
        if (i === C.shot?.[id]) this._shoot(this.state.fighter, mv, document.getElementById('bmClone'), rf, undefined, 'flying2');
        if (hits.includes(i)) { s.hold = C.stop[id]; if (!last && this.mSprite) this.mSprite.hold = 0.04; SFX.hit(true, false); }
        if (i === end) { if (fly) this._later(land, fly); else land(); } // 丟出去的要飛到才算
      } }), C.delay);
      this._later(land, C.delay + 900); // 圖沒載到也照樣跳數字
    }
    // 站到前面擋，被打中的那一刻碎掉
    _cloneGuard() {
      this.state.clone = 'gone'; const s = this._clone(); if (!s) return;
      document.getElementById('bmClone')?.classList.add('front'); s.hold = 0; s.play('guard', { loop: true });
    }
    _cloneBreak(quiet) {
      const s = this.cSprite, C = s && FIGHTERS[this.state.fighter].clone; if (!s) return;
      const n = (MANIFEST?.[s.charId]?.shatter?.frames || 1) - 1;
      s.play('shatter', { holdLast: true, onFrame: (i) => { if (i === n) this._cloneOff(); } }); // 最後一格是空的，播到就收掉
      s.frame = C.breakAt; s.fired = C.breakAt - 1;
      this._later(() => { if (this.cSprite === s) this._cloneOff(); }, 1500);
      if (quiet) return;
      SFX.shatter(); this._pop(28, 10, '0', C.guard, 'blue'); this._banner(C.guardLine, 'clone');
    }
    // 玩家倒下。進化後用進化型態自己的倒地圖
    _faint() {
      // 角色檔的 ko：thud 第幾格著地，配落地聲和小震動
      const K = FIGHTERS[this.state?.fighter]?.ko, thud = K ? (i) => { if (i === K.thud) { SFX.thud(); this._thud(); } } : null;
      this.pSprite?.play('ko', { holdLast: true, onFrame: thud });
      // 第一隻 BOSS 會先把人舉起再摔下，從往前撲那格接，才不會像落地兩次
      if (K && this.foe === OPENER && this.pSprite) { this.pSprite.frame = K.lifted; this.pSprite.fired = K.lifted - 1; }
    }
    // 左上角的進化石：連對 0～3 題亮幾段；進化後一直滿著
    _gem() {
      const el = document.getElementById('bmMegaGauge'), st = this.state;
      if (!el || !st) return;
      const n = st.megaDone ? 3 : Math.min(MEGA_COMBO, st.combo), old = el.dataset.n;
      el.classList.toggle('mega', st.megaDone && !st.megaPending);
      if (old === String(n)) return;
      el.dataset.n = n;
      el.setAttribute('aria-label', st.megaDone ? '已進化' : `連對 ${n} 題，連對 ${MEGA_COMBO} 題進化`);
      if (old === undefined) return;
      const fx = n < old ? 'dim' : n === 3 ? 'full' : 'bump';
      el.classList.remove('dim', 'full', 'bump'); void el.offsetWidth; el.classList.add(fx);
    }
    _triggerMega() {
      const st = this.state;
      const G = MEGA[st?.fighter];
      if (!G || st.megaDone) return;
      st.megaDone = true; st.megaPending = true; st.megaDue = 0; st.evoAt = performance.now();
      document.querySelectorAll('#bmArena .bm-ko').forEach((e) => e.remove());
      const arena = document.getElementById('bmArena'), lf = document.getElementById('bmLeftF');
      if (G.flash) SFX.charge(); else SFX.mega();
      this._banner(G.line, G.bar);
      arena?.classList.add('mega-cin');
      this.stageBg?.setCameraFocus(-0.65, 0.08);
      if (!G.flash) this.vfx?.triggerSkill('transform_burst', lf, null, 1700);
      this.pSprite?.setChar(G.from || st.fighter);
      const done = () => {
        if (!st.megaPending) return;
        this.evolving = null; st.megaPending = false;
        st.fighter = G.to;
        st.pHp = Math.min(maxHp(st), st.pHp + RULES.evolveHeal);
        this._applyEvoTraits(st, G, true);
        this.pSprite?.setChar(G.to);
        this.pSprite?.play('idle', { loop: true });
        arena?.classList.remove('mega-cin');
        this.stageBg?.setCameraFocus(0, 0);
        this._updateUI();
      };
      this.evolving = done;
      this._later(done, G.pre ? 5000 : 6500); // 圖載不到也能完成進化
      let shone = false;
      const shine = () => {
        if (shone) return; shone = true;
        if (G.flash) { SFX.mega(); this.vfx?.triggerSkill(G.skill || 'solar_flare', lf, null, 900); }
        this.stageBg?.burst();
        this._koStamp(G.stamp ? G.tag + '！' : G.tag + '!', G.stamp || (G.flash ? 'mega sun' : 'mega'));
        this._pop(...(G.popAt || [32, 15]), `+${RULES.evolveHeal} HP`, G.gain || words(FIGHTERS[G.to]).evolved, G.pop);
      };
      // 皮卡丘：進化光芒爆發的那一格才放音效和閃光
      const evolve = () => this.pSprite?.play(G.sheet, { loop: false, onDone: done, onFrame: G.flash ? (i) => { if (i === G.flash) shine(); } : null });
      if (G.pre) this.pSprite?.play(G.pre, { loop: false, onDone: evolve }); else evolve();
      this._later(shine, G.at);
    }

    onAnswer(ok, isTimeout = false) {
      this.stopTimer(); this.asking = null;
      if (!this.prefs.enabled || !this.state) return null;
      this._flush();
      this.dash?.cancel(); this.dash = null; document.getElementById('bmDark')?.classList.remove('on');
      if (this.between) { this._enterFinal(); this._mutate(true); }
      const st = this.state;
      if (st.rage && this.mSprite) this.mSprite.rest = this.rageRest;
      // 小 BOSS 睡著時：這一題答完就會醒，不管對錯
      const N = st.nap && this.foe.nap; if (N) { delete st.nap; if (this.mSprite) this.mSprite.rest = 'idle'; }
      const arena = document.getElementById('bmArena'), lf = document.getElementById('bmLeftF'), rf = document.getElementById('bmRightF');
      if (!arena || !lf || !rf) return null;

      if (ok) {
        const streak = st.combo; // 這一題之前已經連對幾題
        const woke = !!st.dream; st.dream = 0; this._dreamUI();
        const J = st.jolt && this.foe.moves[st.jolt].jolt; if (J) { delete st.jolt; this._joltUI(); } else this.best = Math.max(this.best || 0, ++st.combo);
        this._gem();
        if (J) this._later(() => this._pop(50, 13, J.wake, J.wakeSub, 'sand'), 350);
        if (woke) this._later(() => this._pop(30, 34, this.final.dream.text.wake, this.final.dream.text.wakeSub, 'heal'), 350);
        const tier = this.ratio > 0.66 ? 'crit' : this.ratio > 0.33 ? 'med' : 'light';
        const f = FIGHTERS[st.fighter], W = words(f), V = this.final.veil?.text;
        const M = f.morph, mc = M && st.morph && (M.cases[st.morph.id] || M.cases.mewtwo);
        const baseMv = tier === 'crit' && mc?.skill ? { ...f.moves[tier], ...mc.skill } : f.moves[tier];
        // BOSS 的 airlock：半血前，快速答對的傷害跟中速一樣
        const A = st.stage === 2 && !st.rage && tier === 'crit' && this.final.airlock, baseDmg = A ? f.moves.med.dmg : baseMv.dmg;
        // BOSS 的 delta：半血後固定減傷，已經連對夠多題才能穿透
        const air = st.stage === 2 && st.rage && this.final.delta, slow = st.stage === 2 && st.rage && tier === 'light' && this.final.doom, thin = air && streak < air.combo ? 1 - air.cut : slow ? 1 - slow.cut : 1; // doom：半血後，慢速答對的傷害變少
        // 最終 BOSS 的偽裝會擋下第一擊；答得太慢（最弱那級）打不破，也不扣血
        const veiled = st.stage === 2 && st.veil, blocked = veiled && tier === 'light', veil = veiled && !blocked;
        // 主角光環：剩 1 HP 時，每一擊都 +50%；變身複製吼吼鯨：半血以上攻擊 +15%
        const boost = (lastStand(st) ? f.endure.lastStand : 1) * (st.morph?.kind === 'waterPower' && st.pHp > maxHp(st) / 2 ? mc.val : 1);
        // 念力屏障：快速直接貫穿並反噬，中慢速減半、打兩下才破
        const shielded = st.stage === 1 && !!st.barrier, pierce = shielded && tier === 'crit', slap = N && tier === 'crit'; // slap：快速答對，趁睡著打醒
        const raw = Math.round(baseDmg * boost * thin), hitDmg = slap ? Math.round(raw * N.bonus) : !shielded ? raw : pierce ? raw + BARRIER.backlash : Math.round(raw * BARRIER.weak);
        // BOSS 的 evade：半血後，中速和慢速有機率被閃掉；快速必中。連對照算
        const E = st.stage === 2 && st.rage && tier !== 'crit' && this.final.evade, dodged = !!E && Math.random() < E.odds;
        // 分身在場：跟本體各打一次。破盾的反噬只算一次；被閃掉時兩邊都落空
        const C = f.clone, pal = C && st.clone === 'on', own = blocked || dodged ? 0 : veil ? Math.round(this.final.veil.dmg * boost) : hitDmg;
        const biteBoss = st.morph?.kind === 'nightmare' && !blocked && !dodged ? Math.round(st.mMax * mc.val) : 0;
        const both = own + (!pal || blocked || dodged ? 0 : pierce || slap ? raw : own), isFinisher = !veiled && !dodged && (st.mHp - (both + biteBoss) <= 0);
        const mv = isFinisher ? f.moves.fin : baseMv;
        const dmg = isFinisher ? st.mHp : both + biteBoss, main = isFinisher ? st.mHp : Math.min(dmg, own), extraBoss = isFinisher ? 0 : Math.max(0, dmg - both);
        // BOSS 的 recoil：慢速打中會被反震。最多扣到剩 1 HP，不會因此倒下，也不消耗撐住致命傷的次數
        const K = st.stage === 2 && tier === 'light' && dmg > 0 && this.final.recoil, sting = K ? Math.min(st.pHp - 1, maxHp(st) === P_MAX_MEGA ? K.evolved : K.base) : 0;
        st.pHp -= sting;
        // 答對回血的特性（角色檔的 heal），還沒滿血才有；變身複製卡比獸：下次答對額外回 8% HP
        const heal = f.heal ? Math.min(maxHp(st) - st.pHp, Math.round(maxHp(st) * f.heal[tier])) : 0;
        let napGain = 0;
        if (st.morph?.kind === 'napHeal' && st.morph.left > 0) { st.morph.left = 0; napGain = Math.min(maxHp(st) - st.pHp - heal, Math.round(maxHp(st) * mc.val)); }
        st.pHp += heal + napGain; st.healing = heal + napGain; // 畫面上的血量等花瓣綻放那格才加上去
        if (veil) st.veil = false;
        const toRage = (st.stage === 2 || !!this.foe.vent) && !st.rage && !isFinisher && st.mHp - dmg <= st.mMax / 2;
        if (toRage) st.rage = true;
        st.mHp = Math.max(0, st.mHp - dmg);
        let broke = null, opens = false, dozes = false;
        if (shielded) {
          if (pierce || isFinisher || --st.barrierHits <= 0) { broke = pierce ? 'pierce' : 'worn'; st.barrier = null; st.barrierHits = 0; }
          else st.barrier = 'cracked';
        } else if (BARRIER && this.foe === OPENER && !st.barrierUsed && st.mHp > 0 && st.mHp <= st.mMax * BARRIER.at) {
          opens = true; st.barrierUsed = true; st.barrier = 'intact'; st.barrierHits = BARRIER.hits;
        } else if (this.foe.nap && !st.napped && st.mHp > 0 && st.mHp <= st.mMax * this.foe.nap.at) { // 整場只睡一次
          dozes = st.napped = st.nap = true; st.mHealing = Math.round(st.mMax * this.foe.nap.heal); st.mHp += st.mHealing;
        }
        st.lastMove = mv.name;
        const willMega = (MEGA[st.fighter] && !st.megaDone && st.combo >= MEGA_COMBO && !(isFinisher && st.stage === 2)); // 打倒超夢那一擊剛好湊滿 3 連擊，也要進化
        if (willMega) { st.megaDue = performance.now(); if (FIGHTERS[MEGA[st.fighter].to]?.morph) st.morphTarget = this.foe.id; }

        this._banner(`${isFinisher ? '⚡ ' : ''}${W.use(f.short || f.name, mv.name, tier === 'crit' && !isFinisher && !A)}`, isFinisher ? f.finBar || 'fin' : '');
        if (isFinisher) arena.classList.add('finisher-p');
        if (mv.dash) this._dash(lf, rf, mv.dash, mv.len, (mv.reach || 0.5) + (this.foe.girth || 0)); // girth：身體特別寬的對手，衝到牠臉前就停
        if (mv.aura) this.vfx?.triggerSkill(mv.aura[0], lf, rf, mv.aura[1]); // 出招時整場的景（月亮、落花）
        if (mv.tall) this._makeRoom(lf, arena, mv.tall);
        if (mv.lunge) { if (this.first?.girth) lf.style.setProperty('--near', String(1 - (this.foe.girth || 0))); lf.classList.remove('lunge'); void lf.offsetWidth; lf.classList.add('lunge'); this._later(() => lf.classList.remove('lunge'), 680); }
        this.stageBg?.setCameraFocus(isFinisher ? -0.75 : -0.5, 0.08);
        if (!mv.cast) this.vfx?.triggerSkill(mv.vfx, lf, rf, isFinisher ? 1750 : 1450);
        const T = (isFinisher ? 1750 : 1450) / 1000, kind = f.burn || 'bolt';
        if (!mv.cast && !dodged && !['emerald_slash', 'speed_dash'].includes(mv.vfx)) this.mSprite?.burn(kind, T * 0.3, T * 0.62);
        if (!mv.cast) SFX.hit(kind === 'blue', false);
        if (pal) this._cloneStrike(C, isFinisher ? 'crit' : tier, mv, dmg - main, rf, isFinisher || dodged);
        else if (C && !st.clone && !this.isBattleEnded()) this._cloneSummon(C);
        const hitId = this.pending = {}; // 換題或換 BOSS 後，上一招就不算了
        const land = () => {
          if (this.pending !== hitId) return; this.pending = null;
          if (isFinisher || tier === 'crit') this.stageBg?.burst();
          if (shielded) this._syncShield();
          const crash = broke && loadSheet(OPENER.char, 'break')?.ready;
          if (broke && !crash) this._shatter(broke === 'pierce'); // 破盾圖還沒載到時的備用碎片
          if (dodged) { // 閃到一旁再回來，不播受傷
            this._pop(80, 21, 'MISS', E.text.tag, 'sand'); if (!J) this._banner(E.text.line, 'sand');
            rf.animate?.([{ translate: '0px 0px', opacity: 1 }, { translate: '16px 0px', opacity: 0.35, offset: 0.3 }, { translate: '16px 0px', opacity: 0.35, offset: 0.6 }, { translate: '0px 0px', opacity: 1 }], { duration: 520, easing: 'ease-in-out' });
            this._updateUI(); return;
          }
          if (sting > 0) this._later(() => {
            this._pop(28, 24, `-${sting}`, K.text.tag, 'sand'); SFX.thud(); this._thud();
            if (!isFinisher) this._banner(fill(K.text.line, sting), 'sand');
          }, 320);
          if (extraBoss > 0) this._later(() => {
            this._pop(76, 30, `-${extraBoss}`, mc.tag, 'dream');
            this._banner(fill(mc.proc, extraBoss), 'dream');
          }, 340);
          this._pop(blocked ? 76 : 80, 13, blocked ? V.blocked : `-${pierce && !isFinisher ? raw : main}`, blocked ? V.blockedSub : veil ? (boost > 1 ? fill(V.brokenBoost, plus(boost)) : V.broken) : isFinisher ? W.finish : shielded && !pierce ? BARRIER.text.weak : slap ? N.text.wakeTag : A ? A.text.tag : thin < 1 ? (slow || air).text.tag : air && streak === air.combo ? air.text.line : boost > 1 ? W.stand(plus(boost)) : (tier === 'crit' ? W.crit : W.hit), mv.pop);
          if (isFinisher) {
            // 破盾同時擊倒：碎裂前三格播完直接倒地，不會站回來
            const fall = () => this.mSprite?.play('ko', { holdLast: true, onFrame: st.stage === 2 && this.final.koCool !== undefined ? (i) => { if (i === this.final.koCool && this.mSprite) this.mSprite.heat = null; } : null });
            if (crash) this._crash((i) => { if (i === 3) fall(); }); else fall();
            this._koStamp(st.stage === 2 ? 'VICTORY!' : 'K.O.!!');
            if (st.stage === 1) {
              // 要進化的話，等進化播完最終 BOSS 才登場
              const go = () => { if (st.waitFinal) return; if (this._evolveBusy()) this._later(go, 200); else this._enterFinal(); };
              this._later(go, 2500);
            }
          } else if (blocked) {
            // 偽裝還在，BOSS 沒事
          } else if (veil) {
            this.mSprite?.play(this.final.veil.sheet);
          } else {
            const backlash = () => { this._banner(fill(BARRIER.text.backlash, BARRIER.backlash), 'guard'); this._pop(66, 30, `-${BARRIER.backlash}`, BARRIER.text.backlashTag, 'boss'); };
            const crumble = () => this._banner(BARRIER.text.broken, 'guard');
            if (crash) this._crash((i) => { if (i === 2 && pierce) backlash(); if (i === 1 && !pierce) crumble(); });
            else {
              this.mSprite?.play((this.foe.reform ? st.rage && !toRage : st.stage === 2 && tier === 'crit') ? 'hurt_big' : 'hurt', { // reform：半血後換一個樣子的 BOSS，hurt_big 是換過之後的受傷圖
                loop: false, onDone: toRage ? () => this._awaken() : opens ? () => this._openBarrier() : dozes ? () => this._sleep() : null });
              if (N) this._banner(slap ? N.text.wake : N.text.up, 'sand');
              if (pierce) this._later(backlash, 320); else if (broke) crumble();
            }
            if (dozes) this._later(() => this._sleep(), 2600);
            if (opens) this._later(() => this._openBarrier(), 2600); // 受擊圖沒載到也會開盾
            if (shielded && !broke) this._banner(BARRIER.text.crack, 'guard');
          }
          this._updateUI();
        };
        let bloomed = false;
        const bloom = () => {
          if (bloomed) return; bloomed = true;
          const show = () => { if (!st.healing) return; st.healing = 0; this._healText(heal, f); this._updateUI(); };
          if (f.heal.sheet && loadSheet(st.fighter, f.heal.sheet)?.ready) { this.pSprite?.play(f.heal.sheet, { loop: false, onFrame: (i) => { if (i === f.heal.at) show(); } }); this._later(show, 1200); }
          else { const go = () => { this._petals(f.heal.mote); show(); }; if (sting > 0) this._later(go, 850); else go(); } // 被反震時等反震的數字散掉再回血，才不會疊在一起
        };
        if (heal > 0) this._later(bloom, 2600); // 招式圖沒載到也照樣回血
        if (napGain > 0) this._later(() => {
          if (!st.healing) return;
          st.healing = 0; this._petals('aura');
          this._pop(30, 14, `+${napGain} HP`, mc.tag, 'heal');
          this._banner(fill(mc.proc, napGain), 'heal'); this._updateUI();
        }, 480);
        this.pSprite?.play(mv.sheet, {
          loop: false, onDone: willMega ? () => this._later(() => this._triggerMega(), 160) : heal > 0 ? bloom : sting > 0 && !isFinisher ? () => this.pSprite?.play('hurt') : null,
          // 特效和扣血跟著圖走，火球飛到、撞上去的那一格才算打中
          onFrame: mv.cast ? (i) => {
            if (mv.shot && i === mv.shot[1]) this._shoot(st.fighter, mv, lf, rf, mv.land && [mv.land[0] - (this.foe.girth || 0) * 300, mv.land[1]]); // land：停在對手身前，不會飛到背後
            if (i === mv.shock) { for (const s of [this.pSprite, this.mSprite]) if (s) s.hold = mv.stop; if (!dodged) this.mSprite?.overlay(mv.foeChar || st.fighter, mv.boom); }
            if (i === mv.cast[0]) { this.vfx?.triggerSkill(mv.vfx, lf, rf, mv.cast[1]); SFX.hit(false, false); }
            if (i === mv.hit && mv.stop && mv.shock === undefined) { for (const s of [this.pSprite, this.mSprite]) if (s) s.hold = mv.stop; if (this.pSprite) this.pSprite.mix = 0; } // 卡幀時直接停在撞擊那格，不要停在兩格淡接中間
            if (i === mv.hit) { if (!dodged && mv.burn !== false && (tier !== 'light' || isFinisher)) this.mSprite?.burn(mv.burn || 'fire', 0, 0.8); land(); if (!dodged && mv.boom && mv.shock === undefined) this.mSprite?.overlay(mv.foeChar || st.fighter, mv.boom); }
          } : null,
        });
        this._later(land, mv.cast ? 1500 : isFinisher ? (mv.vfx === 'flame_dive' ? 660 : 520) : 420); // 圖沒載到也能正常結算
        this._later(() => { arena.classList.remove('finisher-p'); this.stageBg?.setCameraFocus(0, 0); }, isFinisher ? 1500 : 1100);
        return { moveName: mv.name, ended: this.isBattleEnded() };
      } else {
        st.combo = 0; this._gem();
        if (this.foe !== OPENER) return this._finalStrike(isTimeout, arena, lf, rf);
        const O = OPENER, W = words(O), hit = this._takeHit(this._soft(O.hit[isTimeout ? 'timeout' : 'wrong'])), { dmg, isFinisher, saved, parried, veiled } = hit, morphRes = this._resolveMorphOnHit(hit);
        const mv = O.strikes[isFinisher ? 'finisher' : isTimeout ? 'timeout' : 'wrong'];
        st.lastMove = mv.name;

        this._banner(`${isFinisher ? O.icons.fin + W.special : isTimeout ? O.icons.timeout + W.late : ''}${W.use(O.name, mv.name)}`, isFinisher ? 'fin-boss' : '');
        if (isFinisher) arena.classList.add('finisher-m');
        this.stageBg?.setCameraFocus(isFinisher ? 0.75 : 0.5, 0.08);
        this.vfx?.triggerSkill(mv.vfx, rf, parried ? this._cloneBox(lf) : lf, isFinisher ? 1850 : 1450);
        SFX.hit(false, true);
        this.mSprite?.play(mv.sheet, { loop: false });

        this._later(() => {
          this.stageBg?.burst();
          if (parried) { this._cloneBreak(); this._updateUI(); return; }
          if (veiled) { this._onMorphHitLanded(hit, morphRes); this._updateUI(); return; }
          this._pop(28, 10, `-${dmg}`, isFinisher ? `${mv.name}！` : (isTimeout ? W.late : W.struck), 'boss' + (isFinisher ? ' fin' : ''));
          if (isFinisher) {
            this._faint();
            this._koStamp('K.O.!!', 'lose');
          } else {
            this._hurt({ loop: false });
          }
          if (saved) this._aura();
          this._onMorphHitLanded(hit, morphRes);
          this._updateUI();
        }, isFinisher ? 1220 : 440);
        this._later(() => { arena.classList.remove('finisher-m'); this.stageBg?.setCameraFocus(0, 0); }, isFinisher ? 1750 : 1150);
        return { moveName: mv.name, ended: this.isBattleEnded() };
      }
    }

    _applyEvoTraits(st, G, showPop) {
      const evo = FIGHTERS[G.to]; if (!evo) return;
      if (evo.gene?.heal && !st.geneHealed) {
        st.geneHealed = true;
        const extra = Math.round(maxHp(st) * evo.gene.heal);
        st.pHp = Math.min(maxHp(st), st.pHp + extra);
        if (showPop && extra > 0) this._later(() => { if (this.state === st) this._pop(30, 26, `+${extra} HP`, evo.gene.name, 'heal'); }, 750);
      }
      if (evo.morph && !st.morph) {
        const targetId = st.morphTarget || this.foe.id;
        delete st.morphTarget;
        const cfg = evo.morph.cases[targetId] || evo.morph.cases.mewtwo;
        st.morph = { id: targetId, kind: cfg.kind, ...(cfg.charges ? { left: cfg.charges } : cfg.kind === 'barrier' || cfg.kind === 'veil' || cfg.kind === 'napHeal' ? { left: 1 } : {}) };
        if (this.pSprite && cfg.gear !== undefined) this.pSprite.gear = cfg.gear;
        if (showPop) this._banner(fill(cfg.line, cfg.val), 'clone');
      }
    }
    _resolveMorphOnHit(hit) {
      const st = this.state, f = FIGHTERS[st.fighter];
      if (!st.morph || hit.parried || hit.veiled) return null;
      const mc = f.morph?.cases[st.morph.id] || f.morph?.cases.mewtwo;
      const thorn = st.morph.kind === 'recoil' && hit.dmg > 0 && !hit.isFinisher ? Math.min(st.mHp, mc?.val || 10) : 0;
      if (!thorn) return null;
      st.mHp = Math.max(0, st.mHp - thorn);
      const bossKo = st.mHp <= 0;
      const bossAwaken = !bossKo && (st.stage === 2 || !!this.foe.vent) && !st.rage && st.mHp <= st.mMax / 2;
      if (bossAwaken) st.rage = true;
      const bossBarrier = !bossKo && st.stage === 1 && this.foe === OPENER && BARRIER && !st.barrierUsed && st.mHp > 0 && st.mHp <= st.mMax * BARRIER.at;
      if (bossBarrier) { st.barrierUsed = true; st.barrier = 'intact'; st.barrierHits = BARRIER.hits; }
      const bossNap = !bossKo && this.foe.nap && !st.napped && st.mHp > 0 && st.mHp <= st.mMax * this.foe.nap.at;
      if (bossNap) { st.napped = st.nap = true; st.mHealing = Math.round(st.mMax * this.foe.nap.heal); st.mHp += st.mHealing; }
      return { thorn, bossKo, bossAwaken, bossBarrier, bossNap };
    }
    _onMorphHitLanded(hit, res) {
      const st = this.state, M = FIGHTERS[st.fighter]?.morph;
      if (!st.morph || !M) return;
      const mc = M.cases[st.morph.id] || M.cases.mewtwo;
      if (hit.veiled) {
        if (M.sheet && loadSheet(st.fighter, M.sheet)?.ready) this.pSprite?.overlay(st.fighter, M.sheet);
        SFX.shatter(); this._pop(28, 10, '0', mc.tag, 'blue'); this._banner(mc.proc, 'guard');
        return;
      }
      if (hit.morphAct === 'barrier') {
        if (M.sheet && loadSheet(st.fighter, M.sheet)?.ready) this.pSprite?.overlay(st.fighter, M.sheet);
        SFX.shatter(); this._banner(mc.proc, 'guard');
      } else if (st.morph.kind === 'delta' && !hit.isFinisher && !hit.parried && !res?.thorn && mc.proc) {
        this._banner(mc.proc, 'clone');
      }
      if (res?.thorn > 0) this._later(() => {
        this._pop(80, 21, `-${res.thorn}`, mc.tag, 'sand'); SFX.thud(); this._thud();
        this._banner(fill(mc.proc, res.thorn), 'sand');
        if (res.bossKo) {
          this.mSprite?.play('ko', { holdLast: true });
          this._koStamp(st.stage === 2 ? 'VICTORY!' : 'K.O.!!');
          if (st.stage === 1) {
            const go = () => { if (st.waitFinal) return; if (this._evolveBusy()) this._later(go, 200); else this._enterFinal(); };
            this._later(go, 2500);
          }
        } else if (res.bossAwaken) this._later(() => this._awaken(), 400);
        else if (res.bossBarrier) this._later(() => this._openBarrier(), 400);
        else if (res.bossNap) this._later(() => this._sleep(), 400);
        this._updateUI();
      }, 320);
    }

    // 扣血。有 endure 特性的角色每隻 BOSS 有幾次機會，致命傷會撐在 1 滴
    _takeHit(raw) {
      const st = this.state, f = FIGHTERS[st.fighter], was = st.pHp; let dmg = raw, saved = false, morphAct = '';
      if (st.clone === 'on') { this._cloneGuard(); return { dmg: 0, saved, isFinisher: false, parried: true }; } // 分身替本體擋下
      if (st.morph?.left > 0) {
        if (st.morph.kind === 'veil') { st.morph.left--; return { dmg: 0, saved, isFinisher: false, parried: false, veiled: true }; }
        if (st.morph.kind === 'barrier') { st.morph.left--; dmg = Math.round(raw * (1 - (f.morph.cases[st.morph.id]?.val || 0.5))); morphAct = 'barrier'; }
      }
      if (auraOf(st) && st.guard > 0 && was > 1 && was - dmg <= 0) { saved = true; st.guard--; dmg = was - 1; }
      st.pHp = Math.max(0, was - dmg);
      const S = f.shelter, isFinisher = st.pHp <= 0;
      if (S && !isFinisher && !st.sheltered && st.pHp <= maxHp(st) * S.below) { st.sheltered = true; st.healing = Math.round(maxHp(st) * S.rate); st.pHp += st.healing; } // 畫面上等特性動作那一格才加回去
      return { dmg, saved, isFinisher, morphAct };
    }
    // shelter 特性：BOSS 的攻擊打折，每隻 BOSS 第一次被打到低血量時自動回一次血
    _soft(n) {
      const st = this.state, f = FIGHTERS[st.fighter], S = f.shelter;
      let v = S ? Math.round(n * (1 - S.cut)) : n;
      if (st.morph?.kind === 'delta') v = Math.round(v * (1 - (f.morph.cases[st.morph.id]?.val || 0.3)));
      return v;
    }
    _hurt(opt) {
      const st = this.state, f = FIGHTERS[st.fighter], S = f.shelter, n = st.healing;
      if (!S || !n) return this.pSprite?.play('hurt', opt);
      const show = () => { if (!st.healing) return; st.healing = 0; this._healText(n, f); this._updateUI(); };
      let begun = false;
      const go = () => {
        if (begun) return; begun = true;
        if (this.pSprite) this.pSprite.heat = null;
        SFX.charge(); this._petals('moon');
        if (!loadSheet(st.fighter, S.sheet)?.ready) return show();
        this.pSprite?.play(S.sheet, { loop: false, onFrame: (i) => { if (i === S.at) show(); } }); this._later(show, 1300);
      };
      this.pSprite?.play('hurt', { loop: false, onDone: go }); this._later(go, 1500);
    }
    // 落地：只有小震動，不用攻擊特效，才不會像又被打一次
    _thud() {
      document.getElementById('bmArena')?.animate?.([{ translate: '0 0' }, { translate: '0 3px' }, { translate: '0 -2px' }, { translate: '0 1px' }, { translate: '0 0' }], { duration: 180 });
    }
    _aura() {
      const A = auraOf(this.state), M = A.marks, say = () => this._banner(A.line, 'aura');
      // 倒地 → 睜眼發光 → 爬起來爆發
      if (loadSheet(this.state.fighter, A.sheet)?.ready) {
        if (this.pSprite) this.pSprite.heat = null; // BOSS 招式的暗影染色不要蓋到金光
        this.pSprite?.play(A.sheet, { loop: false, onFrame: (i) => {
          if (i === M.thud) { SFX.thud(); this._thud(); }
          if (i === M.charge) SFX.charge();
          if (i === M.say) say();
        } });
        return;
      }
      const lf = document.getElementById('bmLeftF');
      say();
      lf?.classList.remove('aura'); void lf?.offsetWidth; lf?.classList.add('aura');
      this._later(() => lf?.classList.remove('aura'), 1300);
      SFX.charge();
    }
    _healText(heal, f) {
      const lf = document.getElementById('bmLeftF'), arena = document.getElementById('bmArena'); if (!lf || !arena) return;
      const w = arena.clientWidth || 1, { name } = f.heal || f.shelter;
      this._pop(Math.max(27, (lf.offsetLeft + lf.offsetWidth / 2) / w * 100), 13, `+${heal} HP`, `${name}！`, 'heal');
      this._banner(words(f).healed(name, heal), 'heal');
    }
    // 回血圖還沒載到時的備用花瓣
    _petals(kind = '') {
      const lf = document.getElementById('bmLeftF'); if (!lf) return;
      const box = document.createElement('div'); box.className = 'bm-petals' + (kind ? ' ' + kind : '');
      box.innerHTML = Array.from({ length: 9 }, (_, i) => `<i style="left:${8 + i * 10}%;animation-delay:${(i * 5 % 9) * 0.07}s;--x:${(i % 2 ? 1 : -1) * (8 + i * 2)}px"></i>`).join('');
      lf.appendChild(box); this._later(() => box.remove(), 1900);
    }

    isBattleEnded() {
      const st = this.state;
      return !!(this.prefs.enabled && st && (st.pHp <= 0 || (st.mHp <= 0 && st.stage === 2)));
    }
    // 超夢倒了、最終 BOSS 還沒出場
    get between() { return !!(this.state && this.state.stage === 1 && this.state.mHp <= 0 && this.state.pHp > 0); }
    get bossName() { return this.foe.name; }
    get first() { return FIRSTS[this.state?.first] || OPENER; } // 第一關的對手
    get foe() { return this.state?.stage === 2 ? this.final : this.first; } // 現在的對手
    get rageRest() { return this.state?.stage === 2 ? 'rage' : 'idle'; } // 半血後的站姿
    get final() { return BOSSES[this.state?.boss] || FINALS[0]; }

    // 最終 BOSS 從黑霧裡現身
    _enterFinal() {
      const st = this.state, F = this.final;
      if (!this.between) return false;
      if (!BOSSES[new URLSearchParams(location.search).get('boss')] && turnOf('final', FINAL_IDS).left[0] === st.boss) useTurn('final', FINAL_IDS);
      this._flush();
      Object.assign(st, { stage: 2, mHp: F.hp, mMax: F.hp, veil: !!F.veil, rage: false, dream: 0, fury: false, guard: guardsOf(this.prefs.fighter), barrier: null, barrierHits: 0, pHp: Math.min(maxHp(st), st.pHp + F.heal), ...(st.sheltered && { sheltered: false }) });
      const m = this.mSprite;
      if (m) { if (F.canvas) m.widen(F.canvas); else if (st.first) m.narrow(); m.setChar(F.char); m.rest = 'idle'; m.heat = null; m.shield = null; m.play('enter', st.mutant ? { onDone: () => this._mutate() } : {}); }
      this.introEnd = 0;
      if (st.mutant) { const t = sheetMs(F.char, 'enter', 1200); this.introEnd = performance.now() + t + sheetMs(BOSSES[st.mutant].char, BOSSES[st.mutant].variant.sheet, 2000) + 200; this._later(() => this._mutate(), t + 300); }
      F.size ? this._pullBack() : this._size();
      this.stageBg?.setCameraFocus(0.7, 0.1); this.stageBg?.burst();
      SFX.hit(false, true);
      this._banner(words(F).enter(F.name), 'fin-boss');
      this._pop(26, 14, `+${F.heal} HP`, words(F).rest, 'blue');
      this._later(() => this.stageBg?.setCameraFocus(0, 0), 1300);
      this._updateUI();
      return true;
    }
    // 變異（角色檔的 variant）：本尊登場後原地變成另一隻，整個換掉（血量、名字、特性、招式、圖）
    // now：玩家已經作答或離開畫面，不播動畫直接換好
    _mutate(now) {
      const st = this.state; if (!st?.mutant || st.stage !== 2) return;
      const old = this.final; st.boss = st.mutant; delete st.mutant;
      const F = this.final, V = F.variant, m = this.mSprite; Object.assign(st, { mHp: F.hp, mMax: F.hp, veil: !!F.veil });
      if (m && String(F.canvas) !== String(old.canvas)) m.widen(F.canvas || [384, 384, 0, 0]);
      m?.setChar(F.char);
      if (now || !m) { this.introEnd = 0; m?.play('idle', { loop: true }); this._updateUI(); return; }
      const dark = document.getElementById('bmDark'); dark?.classList.add('on', 'storm');
      let shown = false;
      const show = () => { // 破殼那一格：閃光、震動，名字和血量這時才換
        if (shown) return; shown = true;
        dark?.classList.remove('on'); m.mix = 0; m.hold = 0.07;
        this.stageBg?.burst(); SFX.hit(false, true); this._thud();
        this._banner(words(F).enter(F.name), 'fin-doom'); this._updateUI();
      };
      SFX.charge(); this._banner(V.line, 'fin-doom'); this.stageBg?.setCameraFocus(0.7, 0.12);
      const len = sheetMs(F.char, V.sheet, 2000);
      m.play(V.sheet, { onFrame: (i) => { if (i === V.burst) show(); } });
      this._later(show, len + 100); // 圖沒載到也會換好
      this._later(() => { this.stageBg?.setCameraFocus(0, 0); dark?.classList.remove('storm'); }, len);
    }
    // 血量剩一半：扯破偽裝，之後的攻擊更痛
    _awaken() {
      const m = this.mSprite, F = this.foe; if (!m || !this.state?.rage) return;
      const burst = () => { this.stageBg?.burst(); SFX.hit(false, true); };
      m.rest = this.rageRest; m.heat = null; m.play('awaken', F.burst ? { onFrame: (i) => { if (i === F.burst) { burst(); SFX.charge(); this._thud(); m.mix = 0; m.hold = 0.05; this._updateUI(); } } } : {});
      this._banner(F.awaken, F.vent ? 'clone' : 'fin-boss'); if (F.vent) this._updateUI();
      this.stageBg?.setCameraFocus(0.7, 0.1);
      if (!F.burst) this._later(burst, 860);
      this._later(() => this.stageBg?.setCameraFocus(0, 0), 1700);
    }
    // 衝到玩家面前再退回來；位移跟原本的 transform 分開，不會打架
    _dash(el, lf, [go, near, back, home], len, reach = 0.62) {
      this.dash?.cancel();
      if (!el.animate || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
      const a = el.getBoundingClientRect(), b = lf.getBoundingClientRect(), x = a.left > b.left ? -Math.max(0, a.left - b.left - b.width * reach) : Math.max(0, b.left - a.left - b.width * reach);
      const path = [
        { translate: '0px 0px', offset: 0 }, { translate: '0px 0px', offset: go / len, easing: 'cubic-bezier(.5,0,.2,1)' },
        { translate: `${x}px 0px`, offset: near / len }, { translate: `${x}px 0px`, offset: back / len, easing: 'cubic-bezier(.4,0,.3,1)' },
        { translate: '0px 0px', offset: Math.min(1, home / len) }, { translate: '0px 0px', offset: 1 },
      ];
      this.dash = el.animate(path, { duration: len });
      const core = el.id === 'bmRightF' && document.getElementById('bmFieldCore'); // 氣場跟著牠一起衝
      if (core) { const f = core.animate(path, { duration: len }); this.dash.oncancel = () => f.cancel(); }
    }
    // 把畫好的星星、影子球、月亮、花瓣從玩家面前送到敵人身上
    _shoot(charId, mv, lf, rf, to = [218, 226], slot = 'flying') {
      const [sheet, go, hit] = mv.shot, srcChar = mv.foeChar || charId, e = loadSheet(srcChar, sheet), m = e?.meta, dur = MANIFEST?.[charId]?.[mv.sheet]?.dur, own = lf?.querySelector('canvas');
      this[slot]?.cancel(); this[slot] = null;
      if (!m || !e.ready || !dur || !own || !own.animate) return;
      const T = dur.slice(go, hit).reduce((a, b) => a + b, 0), cv = document.createElement('canvas'), z = lf.offsetWidth / 384, c = cv.getContext('2d'), flip = !!mv.foeChar;
      const ox = flip ? 295 - m.fw / 2 : m.ox, oy = flip ? 230 - m.fh / 2 : m.oy, at = flip ? [295, 230] : m.at;
      cv.width = m.fw; cv.height = m.fh; cv.className = 'bm-shot';
      cv.style.cssText = `position:absolute;z-index:3;max-width:none;filter:none;left:${ox * z}px;top:${oy * z}px;width:${m.fw * z}px;height:${m.fh * z}px`;
      const draw = (k) => { c.clearRect(0, 0, m.fw, m.fh); if (flip) { c.save(); c.translate(m.fw, 0); c.scale(-1, 1); c.drawImage(e.img, (k % m.cols) * m.fw, Math.floor(k / m.cols) * m.fh, m.fw, m.fh, 0, 0, m.fw, m.fh); c.restore(); } else c.drawImage(e.img, (k % m.cols) * m.fw, Math.floor(k / m.cols) * m.fh, m.fw, m.fh, 0, 0, m.fw, m.fh); };
      draw(0); lf.appendChild(cv);
      const a = lf.getBoundingClientRect(), b = rf.getBoundingClientRect(), s = a.width / lf.offsetWidth || 1;
      const x = (b.left - a.left) / s + (to[0] - at[0]) * z, y = (b.top - a.top) / s + (to[1] - at[1]) * z;
      const fly = this[slot] = cv.animate([{ translate: '0px 0px', scale: '1', opacity: 1 }, { opacity: 1, offset: 0.8 }, { translate: `${x}px ${y}px`, scale: '0.86', opacity: mv.land ? 1 : 0.5 }], { duration: T, easing: 'cubic-bezier(.45,.05,.8,.75)' });
      let t = 0; for (let k = 1; k < m.frames; k++) { t += m.dur[k - 1]; if (t < T) this._later(() => draw(k), t); }
      fly.onfinish = fly.oncancel = () => cv.remove();
    }
    // 噴火龍虛影很高：場景地面偏高時，出招期間往下站一點，頭才不會超出畫面
    _makeRoom(el, arena, len) {
      const cv = el.querySelector('canvas'); if (!cv || !el.animate) return;
      const need = arena.getBoundingClientRect().top + 14 - cv.getBoundingClientRect().top;
      if (need <= 0) return;
      const y = Math.min(need, el.offsetHeight * 0.2), z = Math.max(0.84, 1 - Math.max(0, need - y) / (el.offsetHeight * 1.27)), on = { translate: `0px ${y}px`, scale: String(z) }, off = { translate: '0px 0px', scale: '1' };
      this.dash?.cancel();
      this.dash = el.animate([{ ...off, offset: 0, easing: 'ease-out' }, { ...on, offset: 0.12 }, { ...on, offset: 0.6, easing: 'ease-in-out' }, { ...off, offset: 0.8 }, { ...off, offset: 1 }], { duration: len });
    }
    // 巨影裂爪 18 格的事件（i 從 0 算起，所以第 13 格是 12）
    _ripEvents(arena, lf, rf, dmg) {
      const dark = document.getElementById('bmDark'); dark?.classList.add('on');
      let settled = false;
      const settle = () => {
        if (settled) return; settled = true;
        this.pSprite?.burn('shadow', 0, 0.9); this._faint();
        this._pop(28, 10, `-${dmg}`, words(this.final).finish, 'boss fin'); this._koStamp('K.O.!!', 'lose'); this._updateUI();
      };
      this._later(() => { settle(); dark?.classList.remove('on'); }, 3600); // 圖沒載到也能正常結算
      return (i) => {
        if (i === 8) this.stageBg?.setCameraFocus(0.75, 0.12);
        else if (i === 9) { SFX.swing(); this.stageBg?.setCameraFocus(-0.4, 0.06); }
        else if (i === 12) { // 裂爪出現：音效、震動、卡幀
          SFX.rip(); this.vfx?.triggerSkill('heavy_hit', rf, lf, 900);
          for (const s of [this.pSprite, this.mSprite]) if (s) s.hold = 0.075;
        } else if (i === 13) { this.stageBg?.burst(); settle(); }
        else if (i === 14) dark?.classList.remove('on');
      };
    }
    // 用「第幾格」對時的反擊（style: 'frames'）。有 dream 的 BOSS 會留下噩夢；噩夢中又答錯，再多扣一段
    _frameStrike(isTimeout, arena, lf, rf) {
      const st = this.state, F = this.foe, W = words(F), D = F.dream, key = isTimeout ? 'timeout' : 'wrong', raw = this._soft(F.vent && st.rage ? F.calm[key] : Math.round(F.hit[key] * (st.rage ? F.power : 1))); // vent：半血後反而變弱
      const bite = D && st.dream ? Math.round(maxHp(st) * D.bite) : 0;
      // 兩段一起算，主角光環才不會被追加的傷害繞過去
      const hit = this._takeHit(raw + bite), { dmg, isFinisher, saved, parried, veiled } = hit, main = Math.min(dmg, raw), extra = dmg - main, morphRes = this._resolveMorphOnHit(hit);
      // devour：打中玩家就回血。被分身或畫皮擋下、或已經打倒玩家時不回
      const G = F.devour, gain = G && !parried && !veiled && !isFinisher ? Math.min(st.mMax - st.mHp, Math.round(st.mMax * G.heal)) : 0; if (gain) { st.mHp += gain; st.mHealing = gain; }
      const first = st.rage && !st.fury && !F.vent; if (st.rage) st.fury = true;
      // 時間到、或半血後第一次反擊，用大招；其他照比重抽，不連續兩次同一招
      let id = (st.rage && F.reform) || F.big; // reform：換過樣子之後的大招
      if (!isTimeout && !first && !isFinisher) {
        const w = (k) => F.moves[k].odds[st.rage ? 1 : 0], can = Object.keys(F.moves).filter(w), pool = can.length > 1 ? can.filter((k) => k !== st.lastBoss) : can;
        let r = Math.random() * pool.reduce((a, k) => a + w(k), 0); id = pool.find((k) => (r -= w(k)) < 0) || pool[0];
      }
      const mv = F.moves[id], sheet = mv.sheet, len = (MANIFEST?.[F.char]?.[sheet]?.dur || [1300]).reduce((a, b) => a + b, 0);
      st.lastBoss = id; st.lastMove = mv.name; st.dream = isFinisher || !D || parried || veiled ? 0 : st.rage ? D.slowRage : D.slow;
      // 招式的 jolt：被打中後，下一次答對不算連對。已經進化就沒有這個效果，也不提示
      const shaken = mv.jolt && !st.megaDone && !isFinisher && !parried && !veiled; if (shaken) st.jolt = id;
      this._banner(`${isFinisher ? W.special : isTimeout ? W.late : ''}${W.use(F.name, mv.name)}`, isFinisher ? 'fin-boss' : '');
      if (isFinisher) arena.classList.add('finisher-m');
      this.stageBg?.setCameraFocus(isFinisher ? 0.7 : 0.4, 0.08);
      const hitId = this.pending = {};
      const land = () => {
        if (this.pending !== hitId) return; this.pending = null;
        for (const s of [this.pSprite, this.mSprite]) if (s) s.hold = mv.stop;
        this.stageBg?.setCameraFocus(-0.35, 0.06); this.stageBg?.burst(); this._thud();
        if (mv.slash) { SFX.swing(); this.vfx?.triggerSkill(mv.slash, rf, parried ? this._cloneBox(lf) : lf, 700); } else SFX.thud();
        SFX.hit(false, true);
        if (parried) { this._cloneBreak(); this._updateUI(); return; }
        if (veiled) { this._onMorphHitLanded(hit, morphRes); this._updateUI(); return; }
        this._pop(28, 10, `-${main}`, isFinisher ? W.finish : isTimeout ? W.late : W.struck, 'boss' + (isFinisher ? ' fin' : ''));
        if (isFinisher) { this._faint(); this._koStamp('K.O.!!', 'lose'); } else if (!saved) this._hurt();
        if (gain) this._later(() => { if (!st.mHealing) return; st.mHealing = 0; this._pop(80, 13, `+${gain} HP`, G.text.name, 'devour'); if (!saved) this._banner(fill(G.text.line, gain), 'devour'); this._updateUI(); }, 520);
        if (saved) this._aura(); else if (shaken) this._later(() => this._banner(mv.jolt.line, 'sand'), 380);
        if (extra > 0) this._later(() => { this._pop(36, 32, `-${extra}`, D.text.bite, 'boss dream'); this._banner(fill(D.text.biteLine, extra), 'dream'); }, 380);
        this._onMorphHitLanded(hit, morphRes);
        this._updateUI();
      };
      this.mSprite?.play(sheet, { onFrame: (i) => {
        if (mv.shot && i === mv.shot[1]) this._shoot(F.char, { sheet, shot: mv.shot }, rf, parried ? this._cloneBox(lf) : lf, [192, 220]);
        if (mv.shot && i === mv.shot[2]) (parried ? this.cSprite : this.pSprite)?.overlay(F.char, mv.boom);
        if (i === mv.hit) land();
      } });
      if (mv.dash) this._dash(rf, lf, mv.dash, len, mv.reach);
      if (F.field) { this.fieldEl?.classList.add('surge'); this._later(() => this.fieldEl?.classList.remove('surge'), len * 0.75); } // 出招時氣場漲大
      this._later(land, len + 250); // 圖沒載到也能正常結算
      this._later(() => { arena.classList.remove('finisher-m'); this.stageBg?.setCameraFocus(0, 0); }, len + 150);
      return { moveName: mv.name, ended: this.isBattleEnded() };
    }
    _finalStrike(isTimeout, arena, lf, rf) {
      const F = this.foe, W = words(F);
      if (F.style === 'frames') return this._frameStrike(isTimeout, arena, lf, rf);
      const st = this.state, hit = this._takeHit(this._soft(Math.round(F.hit[isTimeout ? 'timeout' : 'wrong'] * (st.rage ? F.power : 1)))), { dmg, isFinisher, saved, parried, veiled } = hit, morphRes = this._resolveMorphOnHit(hit);
      const pool = F.picks.filter((k) => k !== st.lastBoss);
      const id = isFinisher ? F.onFinish : isTimeout ? F.onTimeout : pool[Math.floor(Math.random() * pool.length)], mv = F.moves[id];
      st.lastBoss = id; st.lastMove = mv.name;
      this._banner(`${isFinisher ? W.special : isTimeout ? W.late : ''}${W.use(F.name, mv.name)}`, isFinisher ? 'fin-boss' : '');
      if (isFinisher) arena.classList.add('finisher-m');
      this.stageBg?.setCameraFocus(isFinisher ? 0.7 : 0.4, 0.08);
      this.mSprite?.play(mv.sheet, { onDone: mv.then ? () => this.mSprite?.play(mv.then) : null, onFrame: isFinisher ? this._ripEvents(arena, lf, rf, dmg) : null });
      this._dash(rf, lf, mv.dash, mv.len, mv.reach);
      mv.hits.forEach((t, i) => this._later(() => {
        const last = i === mv.hits.length - 1;
        this.stageBg?.setCameraFocus(-0.35, 0.06);
        this.vfx?.triggerSkill(mv.vfx, rf, parried ? this._cloneBox(lf) : lf, isFinisher ? 1300 : 900);
        SFX.hit(false, true);
        if (mv.burn) (parried ? this.cSprite : this.pSprite)?.burn(mv.burn, 0, 0.75);
        if (!last) { if (!parried && !veiled) this.pSprite?.play('hurt'); return; }
        this.stageBg?.burst();
        if (parried) { this._cloneBreak(); this._updateUI(); return; }
        if (veiled) { this._onMorphHitLanded(hit, morphRes); this._updateUI(); return; }
        this._pop(28, 10, `-${dmg}`, isFinisher ? W.finish : isTimeout ? W.late : W.struck, 'boss' + (isFinisher ? ' fin' : ''));
        if (isFinisher) { this._faint(); this._koStamp('K.O.!!', 'lose'); } else this._hurt();
        if (saved) this._aura();
        this._onMorphHitLanded(hit, morphRes);
        this._updateUI();
      }, t));
      this._later(() => { arena.classList.remove('finisher-m'); this.stageBg?.setCameraFocus(0, 0); }, mv.len);
      return { moveName: mv.name, ended: this.isBattleEnded() };
    }

    getResultHeadline() {
      if (!this.prefs.enabled || !this.state) return '';
      if (this.state.pHp <= 0) return this.state.stage === 2 ? `打倒了${this.first.name}，但輸給最終 BOSS ${this.final.name}，再挑戰一次！` : `惜敗！再挑戰一次擊倒${this.first.name}！`;
      if (this.state.mHp <= 0) return this.state.stage === 2 ? `勝利！你打倒了${this.first.name}和最終 BOSS ${this.final.name}！` : `勝利！你擊敗了${this.first.name}！`;
      return `⚔️ 對戰結束（我方 HP ${this.state.pHp} vs ${this.bossName} HP ${this.state.mHp}）`;
    }

    // 結算卡：網站先拿 HTML（要在 destroy 之前），放進頁面後再呼叫 playResult() 讓角色動起來
    // BOSS 剩餘血量至少顯示 1%，才不會寫 0% 卻沒打倒
    resultCard(ok, total) {
      const st = this.state; if (!this.prefs.enabled || !st) return '';
      const win = st.mHp <= 0 && st.stage === 2 && st.pHp > 0, lose = st.pHp <= 0, kind = win ? 'win' : 'lose';
      const foe = this.foe, down = (st.stage === 2 ? 1 : 0) + (st.mHp <= 0 ? 1 : 0), left = Math.max(0, st.mHp), pct = left ? Math.max(1, Math.ceil(left / st.mMax * 100)) : 0;
      const dealt = (st.stage === 2 ? this.first.hp : 0) + st.mMax - left, need = ok > 0 && dealt > 0 ? Math.max(1, Math.ceil(left / (dealt / ok))) : 0; // 照這場平均一題打多少來估
      const node = (name, s) => `<li class="${s}"><i></i><span>${name}</span></li>`;
      const stat = (v, t) => `<div><b>${v}</b><span>${t}</span></div>`;
      const mc = st.morph && FIGHTERS[st.fighter]?.morph?.cases?.[st.morph.id];
      this.result = { kind, lose, me: st.fighter, foe: foe.char, canvas: foe.canvas, size: this.sizes(), rage: st.stage === 2 && st.rage, scene: this.scene, gear: mc?.gear ?? -1 };
      return `<section class="bm-res ${kind}" aria-label="對戰結果">
        <div class="bm-res-top"><div class="bm-res-sign"><i class="glow"></i><i class="mark"></i><h1>${win ? '勝利' : lose ? '惜敗' : '未分勝負'}</h1></div>
          <div class="bm-res-who me"><canvas width="384" height="384" aria-hidden="true"></canvas></div>${win ? '' : '<div class="bm-res-who foe"><canvas width="384" height="384" aria-hidden="true"></canvas></div>'}</div>
        <div class="bm-res-boss"><ul>${node(this.first.name, down > 0 ? 'done' : 'now')}${node(st.stage === 2 ? this.final.name : '？？？', win ? 'done' : st.stage === 2 ? 'now' : 'next')}</ul>
          ${win ? '<p class="big">兩隻 BOSS 全部打倒</p>' : left ? `<p class="big"><span>${foe.name} 還剩</span><b>${pct}<small>%</small></b></p>
          <div class="bar" role="img" aria-label="${foe.name}剩餘血量 ${pct}%"><i style="--p:${pct / 100}"></i></div>
          <p class="tip">${pct <= 15 ? '只差一點點！' : ''}${need ? `大約再答對 ${need} 題就能打倒` : '答得越快，傷害越高'}</p>` : `<p class="big">打倒了${foe.name}</p><p class="tip">最終 BOSS 還在後面等你</p>`}</div>
        <div class="bm-res-stat">${stat(`${ok}<small>／${total}</small>`, '答對')}${stat(this.best || 0, '最高連擊')}${win ? stat(st.pHp, '剩餘 HP') : stat(`${down}<small>／2</small>`, '打倒 BOSS')}</div>
      </section>`;
    }
    // 開打一陣子後先載好結算的圖，不跟角色搶。由網站在開始對戰時呼叫
    warmResult() { setTimeout(() => this.state && ['bg_win', 'bg_lose', 'emblem_win', 'emblem_lose', 'glow', 'node_done', 'node_now', 'node_next'].forEach((n) => { new Image().src = `${ASSET_BASE}result/${n}.webp`; }), 12000); }
    playResult() {
      const R = this.result, box = document.querySelector('.bm-res'); if (!R || !box) return;
      const [a, b] = [...box.querySelectorAll('canvas')], fit = (cv, s) => { const k = 100 / 384; cv.style.cssText = `width:${cv.width * k}%;left:${-s.px * k}%;top:${-s.py * k}%`; };
      const me = new SpritePlayer(a, R.me), foe = b && new SpritePlayer(b, R.foe); fit(a, me);
      if (R.gear >= 0) me.gear = R.gear;
      if (!foe) me.play('idle', { loop: true }); // 打贏：主角自己站中間
      else { if (R.canvas) foe.widen(R.canvas); if (SKIN[R.foe]?.girth) b.parentNode.classList.add('girth'); if (R.size[1] !== 1) a.parentNode.style.scale = R.size[1]; if (R.size[0] !== 1) b.parentNode.style.scale = R.size[0]; fit(b, foe); me.play(R.lose ? 'ko' : 'idle', R.lose ? { holdLast: true } : { loop: true }); foe.rest = R.rage && SKIN[R.foe]?.rage ? 'rage' : 'idle'; foe.play(foe.rest, { loop: true }); }
      requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('on')));
      let last = 0;
      const tick = (t) => {
        if (!box.isConnected) return; // 換頁就停，不留在背景跑
        if (!last || t - last > 30) { const dt = Math.min(0.05, last ? (t - last) / 1000 : 0); last = t; me.step(dt); foe?.step(dt); } // 每秒約 30 格就夠順，手機比較省電
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }

    destroy() {
      this.stopTimer();
      this._flush();
      this.dash?.cancel(); this.dash = null;
      cancelAnimationFrame(this.rafId);
      this.vfx?.destroy(); this.vfx = null;
      this.stageBg?.destroy(); this.stageBg = null;
      this.pSprite = null; this.mSprite = null; this.cSprite = null;
    }
  }

  window.battleQuiz = new BattleQuizController();
})();

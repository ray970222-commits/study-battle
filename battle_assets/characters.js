// 自動產生，不要直接改。請改 battle_assets/characters/ 裡的檔案，再執行 npm run build:characters
// ==== _registry.js ====
/**
 * 對戰角色註冊表。每個角色一個檔案，用 BattleCharacters.add({...}) 登記。
 * 改完任何角色檔要執行 npm run build:characters，合成網站實際載入的 battle_assets/characters.js。
 *
 * role：player 玩家角色／opener 超夢（固定一隻）／mid 第一關小 BOSS（跟超夢平均輪替）／final 最終 BOSS（登記幾隻就平均輪替）
 * 文字預設是繁體中文；加上 ja: {...} 就會在日文網站蓋過同名欄位，沒寫 ja 的角色在日文網站維持中文。
 */
(function () {
  'use strict';
  // 全遊戲共用的基準數值。角色檔只寫倍率，改這裡全部角色一起變
  const RULES = {
    hp: 100, hpEvolved: 120, evolveHeal: 20, evolveCombo: 3, // 進化前、後血量上限；進化回血；連對幾題進化
    damage: { base: { light: 12, med: 20, crit: 28, fin: 45 }, evolved: { light: 20, med: 30, crit: 40, fin: 56 } },
    first: { hp: 130, hit: { wrong: 22, timeout: 26 } }, // 第一關小 BOSS 的基準，跟超夢一樣
    final: { hp: 200, heal: 30, hit: { wrong: 22, timeout: 28 }, rage: 1.5 }, // 最終 BOSS：血量、登場時玩家回血、答錯／時間到扣血、半血後倍率
  };
  const LANG = window.BATTLE_LANG === 'ja' ? 'ja' : 'zh';
  const plain = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const merge = (a, b) => { const o = { ...a }; for (const k of Object.keys(b)) o[k] = plain(o[k]) && plain(b[k]) ? merge(o[k], b[k]) : b[k]; return o; };
  const list = [];

  const ready = (f, lang) => {
    f.lang = lang;
    const base = RULES.damage[f.evolved ? 'evolved' : 'base'];
    for (const [tier, mv] of Object.entries(f.moves)) mv.dmg = Math.round(base[tier] * (f.power || 1));
  };

  function add({ ja, ...raw }) {
    const lang = LANG === 'ja' && ja ? 'ja' : 'zh', c = lang === 'ja' ? merge(raw, ja) : raw;
    c.lang = lang;
    if (c.role === 'player') {
      for (const f of Object.values(c.forms)) ready(f, lang);
    }
    if (c.role === 'final') {
      const R = RULES.final, k = c.hitRate || 1;
      c.hp = Math.round(R.hp * (c.hpRate || 1)); c.heal = R.heal; c.power = R.rage * (c.rageRate || 1);
      c.hit = { wrong: Math.round(R.hit.wrong * k), timeout: Math.round(R.hit.timeout * k) };
    }
    if (c.role === 'mid') { // hitRate 可以寫一個數字，或 [答錯, 時間到]
      const R = RULES.first, by = (k = 1) => { const [a, b] = Array.isArray(k) ? k : [k, k]; return { wrong: Math.round(R.hit.wrong * a), timeout: Math.round(R.hit.timeout * b) }; };
      c.hp = Math.round(R.hp * (c.hpRate || 1)); c.hit = by(c.hitRate);
      if (c.vent) c.calm = by(c.vent.hitRate); // 洩壓後的扣血
    }
    list.push(c); list.sort((a, b) => a.order - b.order);
  }
  // 同一隻角色的另一種進化，例如伊布 → 月亮伊布。每一場開打時從全部進化裡隨機選一種（alts），機率相同
  function addEvolution(id, { ja, ...raw }) {
    const c = list.find((x) => x.id === id), lang = LANG === 'ja' && ja ? 'ja' : 'zh', { form, evolve } = lang === 'ja' ? merge(raw, ja) : raw;
    ready(form, lang);
    c.forms[evolve.to] = form; (c.alts ||= [c.evolve]).push(evolve);
  }
  window.BattleCharacters = { RULES, LANG, list, add, addEvolution };
})();

// ==== blackrayquaza.js ====
// 異色烈空坐：隱藏的最終 BOSS。不進輪流，綠色烈空坐登場後有 30% 機率變成牠
BattleCharacters.add({
  id: 'blackrayquaza', role: 'final', order: 5, char: 'blackrayquaza',
  name: '異色烈空坐', hpRate: 1.35, hitRate: 1.25, rageRate: 1.0334, // 血量 270；答錯 28、時間到 35；半血後 1.5 × 1.0334＝1.55 倍
  variant: { of: 'rayquaza', odds: 0.3, sheet: 'mutate', burst: 9, line: '天空劈下黑金天雷……烈空坐的樣子變了！' },
  canvas: [800, 520, 240, 100, true],
  size: [1.24, 0.88], // 跟綠色一樣，變異時才不會忽然變大變小
  tag: ['隕石吞噬', '破滅氣場'],
  awaken: '異色烈空坐超級進化！「破滅氣場」籠罩全場！', burst: 9,
  glow: 'doomed', field: 'cosmos', // 氣場：身邊最黑、往外暈開到場景裡，半血後更濃（battle_mode.css 的 .bm-field.cosmos）
  // 身體散發的特效：平常是柔和的薄霧，出招才燒起來。art2 是每一格畫好的火有多濃（圖：vfx/doom_*.webp）
  breathe: { art: 'doom', mist: { idle: 0.8, ascent: 1, rage: 0.9, mega_ascent: 1, rush: 0.9, mega_rush: 1 }, art2: { ascent: [0.55, 0.9, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.95, 0.85, 0.65, 0.3],
    mega_ascent: [0.85, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.95, 0.8, 0.4],
    rush: [0.6, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.9, 0.8, 0.6, 0.4],
    mega_rush: [0.6, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.9, 0.8, 0.6, 0.3] } },
  // 隕石吞噬：打中玩家就回復 6% 最大血量（16）
  devour: { heal: 0.06, text: { name: '隕石吞噬', line: '隕石吞噬！異色烈空坐回復 {n} HP' } },
  // 破滅氣場：半血後，慢速答對的傷害少四成
  doom: { cut: 0.4, text: { tag: '破滅氣場！傷害 -40%', slow: '破滅氣場：慢答傷害 -40%' } },
  reform: 'spear',
  blend: { all: 0.18, solid: true },
  style: 'frames', big: 'ascent',
  moves: {
    rush: { name: '龍之俯衝', sheet: 'rush', odds: [3, 0], hit: 10, stop: 0.055, dash: [560, 800, 960, 1240], reach: 0.72 },
    ascent: { name: '畫龍點睛', sheet: 'ascent', odds: [2, 0], hit: 10, shot: ['calamity_orb', 8, 10], boom: 'calamity_boom', stop: 0.07 },
    dive: { name: '超級龍之俯衝', sheet: 'mega_rush', odds: [0, 2], hit: 8, stop: 0.055, dash: [560, 800, 960, 1240], reach: 0.72 },
    spear: { name: '超級畫龍點睛', sheet: 'mega_ascent', odds: [0, 3], hit: 10, shot: ['calamity_orb', 8, 10], boom: 'calamity_boom', stop: 0.07 },
  },
  ja: {
    name: '黒いレックウザ',
    variant: { line: 'くろい いかずちが おちた……レックウザの ようすが かわった！' },
    tag: ['いんせきどんしょく', 'はめつのオーラ'],
    awaken: '黒いレックウザは メガシンカした！はめつのオーラが ひろがる！',
    devour: { text: { name: 'いんせきどんしょく', line: 'いんせきどんしょく！HPを {n} かいふくした' } },
    doom: { text: { tag: 'はめつのオーラ！ダメージ -40%', slow: 'はめつのオーラ：おそいと ダメージ -40%' } },
    moves: { rush: { name: 'ドラゴンダイブ' }, ascent: { name: 'ガリョウテンセイ' }, dive: { name: 'ドラゴンダイブ' }, spear: { name: 'ガリョウテンセイ' } },
  },
});

// ==== charizard.js ====
// 噴火龍 → 超級噴火龍 X
BattleCharacters.add({
  id: 'charizard', role: 'player', order: 2, default: true, // 一開始預設選牠
  card: { icon: '🔥', tag: '3 連擊超級進化 X', moves: '龍爪・噴射火焰・烈焰旋渦｜3 連擊變身蒼藍超級噴火龍 X！', trait: '特性（進化後）：傷害比其他角色高 35%' },
  forms: {
    charizard: {
      name: '噴火龍', sub: 'Lv.55', icon: '🔥', power: 1, burn: 'fire',
      breath: { t: 2.6, up: 1, dn: 1 },
      moves: {
        light: { name: '龍爪', sheet: 'dragon_claw', vfx: 'emerald_slash', dash: [60, 320, 690, 1000], len: 1286, pop: 'fire', hint: '🐉 龍爪' },
        med:   { name: '噴射火焰', sheet: 'flamethrower', vfx: 'fire_torrent', lunge: false, pop: 'fire', hint: '🔥 噴射火焰！' },
        crit:  { name: '大字爆炎', sheet: 'fire_blast', vfx: 'fire_spin', lunge: false, pop: 'fire', hint: '🔥 大字爆炎！' },
        fin:   { name: '烈焰俯衝・爆炸烈焰', sheet: 'finisher', vfx: 'flame_dive', lunge: false, pop: 'fire fin' },
      },
    },
    megax: {
      evolved: true, power: 1.35, // 特性：傷害是其他進化角色的 1.35 倍
      name: '超級噴火龍 X', sub: 'MEGA X', icon: '💎', burn: 'blue', finBar: 'fin-blue', comboClass: 'megax',
      breath: { t: 2.6, up: 1, dn: 1 },
      moves: {
        light: { name: '蒼炎龍爪', sheet: 'blue_claw', vfx: 'azure_slash', dash: [60, 330, 890, 1200], len: 1286, pop: 'blue', hint: '💎 蒼炎龍爪' },
        med:   { name: '龍之波動', sheet: 'dragon_pulse', vfx: 'blue_plasma_fire', lunge: false, pop: 'blue', hint: '🔵 龍之波動！' },
        crit:  { name: '蒼藍閃焰衝鋒', sheet: 'flare_blitz', vfx: 'blue_tackle', cast: [17, 900], hit: 17, burn: 'blue', dash: [430, 610, 1010, 1240], len: 1250, pop: 'blue', hint: '💎 蒼藍閃焰衝鋒！' },
        fin:   { name: '終結技・蒼藍爆炸烈焰', sheet: 'finisher', vfx: 'blue_plasma_fire', lunge: false, pop: 'blue fin' },
      },
    },
  },
  evolve: { to: 'megax', sheet: 'mega_evolve', tag: 'MEGA X', at: 740, line: '💎 鑰石共鳴！噴火龍 超級進化 → 超級噴火龍 X！！', bar: 'fin-blue', pop: 'blue' },
});

// ==== darkrai.js ====
// 達克萊伊：最終 BOSS。新 BOSS 照這份的格式寫
BattleCharacters.add({
  id: 'darkrai', role: 'final', order: 2, char: 'darkrai',
  name: '達克萊伊', hpRate: 1, hitRate: 1, rageRate: 1, // 相對於 _registry.js 裡最終 BOSS 基準的倍率
  canvas: [624, 424, 200, 40], // 光束要伸到玩家面前才需要：畫布寬、高、左邊和上面多留的空間
  tag: ['暗黑夢魘', '噩夢領域・強化'], // 名字旁的狀態標籤：[平常, 半血後]
  awaken: '達克萊伊展開了『噩夢領域』！攻擊大幅強化！', burst: 4, // 覺醒動畫第幾格爆發
  koCool: 2, // 倒地第幾格起不要被火焰染成橘色（化成黑煙）
  // 噩夢：下一題剩幾成時間（半血後）、連錯追加扣最大血量的比例
  dream: { slow: 0.8, slowRage: 0.75, bite: 0.05, text: { screen: '噩夢 -{n}% 時間', wake: '突破噩夢！', wakeSub: '作答時間恢復正常！', bite: '夢魘侵蝕', biteLine: '暗黑夢魘發動！額外扣除 {n} HP！' } },
  style: 'frames', big: 'void', // big：時間到、半血後第一次反擊、終結時固定用的大招
  // 各招出現的比重 odds：[前半段, 半血後]。hit＝第幾格打中；shot＝[圖, 第幾格射出, 第幾格飛到]
  moves: {
    void: { name: '暗黑洞', sheet: 'void', odds: [1, 3], hit: 11, shot: ['orb', 8, 9], boom: 'boom', stop: 0.07 },
    pulse: { name: '惡之波動', sheet: 'pulse', odds: [3, 2], hit: 4, stop: 0.055, dash: [40, 270, 560, 780], reach: 0.99 },
    sneak: { name: '影子偷襲', sheet: 'sneak', odds: [3, 2], hit: 4, stop: 0.055, dash: [100, 330, 580, 800], reach: 0.5, slash: 'soft_impact' }, // slash：近身揮擊的特效和風聲
  },
});

// ==== eevee.js ====
// 伊布 → 仙子伊布
// shot＝[圖, 第幾格射出, 第幾格飛到]；shock＝打中那一格（震動、卡幀）；hit＝扣血那一格；burn:false＝敵人身上不要有燒灼效果
BattleCharacters.add({
  id: 'eevee', role: 'player', order: 3,
  card: { icon: '🦊', tag: '3 連擊進化：未知', moves: '撞擊・影子球・高速星星｜3 連擊會進化，進化成誰？未知！', trait: '特性（進化後）：未知' },
  bigCanvas: true,
  forms: {
    eevee: {
      name: '伊布', sub: 'Lv.50', icon: '🦊', power: 1,
      blend: { all: 0.035 },
      moves: {
        light: { name: '撞擊', sheet: 'tackle', vfx: 'tackle_puff', cast: [6, 650], hit: 6, dash: [130, 345, 430, 760], len: 1130, reach: 0.5, burn: false, pop: 'light', hint: '💨 撞擊' },
        med:   { name: '影子球', sheet: 'ball', vfx: 'shadow_pop', cast: [10, 800], hit: 11, shock: 10, stop: 0.05, shot: ['orb', 7, 10], boom: 'ball_boom', burn: 'shadow', pop: 'boss', hint: '🟣 影子球！' },
        crit:  { name: '高速星星', sheet: 'swift', vfx: 'star_pop', cast: [10, 800], hit: 10, shock: 10, stop: 0.055, shot: ['stars', 7, 10], boom: 'star_boom', burn: false, pop: 'crit', hint: '⭐ 高速星星！' },
        fin:   { name: '流星雨・高速星星', sheet: 'swift', vfx: 'star_pop', cast: [10, 1100], hit: 10, shock: 10, stop: 0.06, shot: ['stars', 7, 10], boom: 'star_boom', burn: false, pop: 'crit fin' },
      },
    },
    sylveon: {
      evolved: true, power: 1,
      name: '仙子伊布', sub: '進化', icon: '🎀',
      blend: { all: 0.035 },
      // 落花回血：快、中、慢答對時回復最大血量的比例；at＝動畫第幾格把血加上去
      heal: { crit: 0.08, med: 0.05, light: 0.03, name: '落花回血', sheet: 'heal', at: 9 },
      moves: {
        light: { name: '優雅緞帶輕拂', sheet: 'swipe', aura: ['petal_drift', 1700], vfx: 'ribbon_pop', cast: [5, 700], hit: 6, dash: [120, 330, 505, 850], len: 1265, reach: 0.42, burn: false, pop: 'fairy', hint: '🎀 優雅緞帶輕拂' },
        med:   { name: '月亮之力・月華星落', sheet: 'moon', aura: ['petal_drift', 1900], vfx: 'moon_pop', cast: [10, 850], hit: 11, shock: 10, stop: 0.05, shot: ['orb', 7, 10], boom: 'moon_boom', burn: false, pop: 'fairy', hint: '🌙 月亮之力！' },
        crit:  { name: '妖精落花風暴・華麗緞帶舞', sheet: 'petal', aura: ['petal_storm', 2300], vfx: 'petal_pop', cast: [10, 900], hit: 11, shock: 10, stop: 0.055, shot: ['flow', 8, 10], boom: 'petal_boom', burn: false, pop: 'fairy', hint: '🌸 妖精落花風暴！' },
        fin:   { name: '極光花海・妖精落花風暴', sheet: 'petal', aura: ['petal_sea', 2700], vfx: 'petal_pop', cast: [10, 1200], hit: 11, shock: 10, stop: 0.06, shot: ['flow', 8, 10], boom: 'petal_boom', burn: false, pop: 'fairy fin' },
      },
    },
  },
  evolve: { to: 'sylveon', sheet: 'evolve', from: 'sylveon', tag: '仙子伊布', stamp: 'mega sun fairy', gain: '進化！', popAt: [22, 12], brief: 1, skill: 'fairy_bloom', flash: 4, at: 1500, line: '🎀 進化石共鳴！伊布 進化 → 仙子伊布！！', bar: 'fin-fairy', pop: 'fairy' },
});

// ==== garchomp.js ====
// 烈咬陸鯊：最終 BOSS。血厚，答太慢會吃虧，但不會縮短作答時間
BattleCharacters.add({
  id: 'garchomp', role: 'final', order: 3, char: 'garchomp',
  name: '烈咬陸鯊', hpRate: 1.1, hitRate: 1.08, rageRate: 0.9, // 血量 220；答錯 24、時間到 30；半血後 1.5 × 0.9＝1.35 倍
  tag: ['粗糙皮膚', '粗糙皮膚・沙隱'],
  awaken: '「沙隱怒火」覺醒！攻擊變強，還會閃避中慢速攻擊！', burst: 4,
  glow: 'sandy', // 半血後身後的沙色光暈
  // 粗糙皮膚：慢速打中會被反震（進化前、進化後各扣多少）
  recoil: { base: 8, evolved: 10, text: { tag: '粗糙皮膚！', line: '粗糙皮膚反震！損失 {n} HP！', slow: '⚠ 太慢會被反震！' } },
  // 沙隱：半血後，中速和慢速有這個機率被閃掉；快速必中
  evade: { odds: 0.25, text: { tag: '被沙隱閃避！', line: '烈咬陸鯊藏進沙塵！連對照樣累計！', slow: '🌪 可能被沙隱閃避！' } },
  style: 'frames', big: 'meteor',
  moves: {
    claw: { name: '龍爪', sheet: 'claw', odds: [3, 2], hit: 6, stop: 0.055, dash: [90, 300, 1050, 1250], reach: 0.75 },
    // jolt：還沒進化時被打中，下一次答對不算連對
    meteor: { name: '流星群', sheet: 'meteor', odds: [1, 3], hit: 6, shot: ['meteor_orb', 5, 6], boom: 'meteor_boom', stop: 0.07,
      jolt: { line: '流星群震盪！下一題答對不算連對！', screen: '震盪：下一題不算連對', wake: '連對 +0', wakeSub: '流星群震盪！' } },
  },
  ja: {
    name: 'ガブリアス',
    tag: ['さめはだ', 'さめはだ・すながくれ'],
    awaken: 'すながくれ はつどう！こうげきも つよくなった！',
    recoil: { text: { tag: 'さめはだ！', line: 'さめはだで {n}ダメージを うけた！', slow: '⚠ おそいと さめはだで ダメージ！' } },
    evade: { text: { tag: 'すながくれ！', line: 'ガブリアスは こうげきを かわした！れんぞくは つづく！', slow: '🌪 すながくれで よけられるかも！' } },
    moves: {
      claw: { name: 'ドラゴンクロー' },
      meteor: { name: 'りゅうせいぐん', jolt: { line: 'つぎの せいかいは れんぞくに ならない！', screen: 'つぎは れんぞくに ならない', wake: 'れんぞく +0', wakeSub: 'りゅうせいぐんの えいきょう！' } },
    },
  },
});

// ==== greninja.js ====
// 甲賀忍蛙 → 小智版甲賀忍蛙（羈絆變身）
BattleCharacters.add({
  id: 'greninja', role: 'player', order: 4,
  card: { icon: '🥷', tag: '3 連擊羈絆變身', moves: '水之波動・飛水手裡劍・電光一閃水刀雙斬｜3 連擊羈絆變身成小智版甲賀忍蛙！', trait: '特性（變身後）：水分身，第一次攻擊時召喚 1 隻一起出招，還能擋下 1 次攻擊' },
  bigCanvas: true,
  forms: {
    greninja: {
      name: '甲賀忍蛙', sub: 'Lv.50', icon: '🥷', power: 1, burn: 'blue',
      moves: {
        light: { name: '水之波動', sheet: 'light', vfx: 'blue_pop', cast: [6, 650], hit: 6, stop: 0.05, shot: ['pulse_orb', 5, 6], burn: 'blue', pop: 'blue', hint: '💧 水之波動' },
        med:   { name: '飛水手裡劍', sheet: 'med', vfx: 'blue_pop', cast: [8, 650], hit: 8, stop: 0.05, shot: ['shot', 7, 8], burn: 'blue', pop: 'blue', hint: '🌀 飛水手裡劍！' },
        crit:  { name: '電光一閃・水刀雙斬', sheet: 'crit', vfx: 'azure_slash', cast: [3, 650], hit: 7, stop: 0.06, dash: [10, 130, 640, 900], len: 960, burn: 'blue', pop: 'blue', hint: '⚡ 電光一閃・水刀雙斬！' },
        fin:   { name: '羈絆終結・水刃亂舞', sheet: 'crit', vfx: 'azure_slash', cast: [3, 720], hit: 7, stop: 0.07, dash: [10, 130, 640, 900], len: 970, burn: 'blue', pop: 'blue fin' },
      },
    },
    // 連對 3 題羈絆變身
    ashgreninja: {
      evolved: true, power: 1,
      name: '小智版甲賀忍蛙', short: '小智版忍蛙', sub: '羈絆進化', icon: '🌊', burn: 'blue',
      // 水分身：變身後第一次答對時召喚，整場一次。在場時跟本體各打 1 倍；答錯時替本體擋下，然後碎掉
      // hits／shot／breakAt 是第幾格（從 0 算，補過中間格，順序看 asset-pipeline/poses/waterclone.json），stop 是打中時停幾秒，delay 是比本體晚幾毫秒出招
      clone: {
        char: 'waterclone', delay: 120, hits: { light: [11], med: [11], crit: [10, 15] }, stop: { light: 0.06, med: 0.06, crit: 0.07 }, shot: { med: 11 }, breakAt: 0,
        name: '水分身', icon: '💧', line: '水分身！一起出招，還能擋下 1 次攻擊！', guard: '水分身擋下！', guardLine: '水分身替本體擋下攻擊！',
        ready: '水分身：下次攻擊時召喚', on: '水分身：在場', off: '水分身：已消失',
      },
      moves: {
        light: { name: '水之波動', sheet: 'light', vfx: 'blue_pop', cast: [6, 650], hit: 6, stop: 0.05, shot: ['pulse_orb', 5, 6], burn: 'blue', pop: 'blue', hint: '💧 水之波動' },
        med:   { name: '飛水手裡劍', sheet: 'med', vfx: 'blue_pop', cast: [8, 650], hit: 8, stop: 0.05, shot: ['shot', 7, 8], burn: 'blue', pop: 'blue', hint: '🌀 飛水手裡劍！' },
        crit:  { name: '電光一閃・水刀雙斬', sheet: 'crit', vfx: 'azure_slash', cast: [3, 650], hit: 7, stop: 0.06, dash: [10, 130, 640, 900], len: 960, burn: 'blue', pop: 'blue', hint: '⚡ 電光一閃・水刀雙斬！' },
        fin:   { name: '羈絆終結・水刃亂舞', sheet: 'crit', vfx: 'azure_slash', cast: [3, 720], hit: 7, stop: 0.07, dash: [10, 130, 640, 900], len: 970, burn: 'blue', pop: 'blue fin' },
      },
    },
  },
  evolve: { to: 'ashgreninja', from: 'greninja', sheet: 'evolve', tag: '小智版甲賀忍蛙', gain: '羈絆變身！', brief: 1, flash: 5, at: 900, line: '💧 水流共鳴！甲賀忍蛙 羈絆變身 → 小智版甲賀忍蛙！！', bar: 'fin-blue', pop: 'blue' },
  ja: {
    card: { tag: '3れんぞく きずなへんげ', moves: 'みずのはどう・みずしゅりけん・でんこうせっか みずのやいば｜3れんぞくで さとしゲッコウガに きずなへんげ！', trait: 'とくせい（へんしんご）：みずぶんしんを 1かい よびだす。いっしょに こうげきし、あいての こうげきを 1かい ふせぐ' },
    forms: {
      greninja: {
        name: 'ゲッコウガ',
        moves: {
          light: { name: 'みずのはどう', hint: '💧 みずのはどう' },
          med:   { name: 'みずしゅりけん', hint: '🌀 みずしゅりけん！' },
          crit:  { name: 'でんこうせっか・みずのやいば', hint: '⚡ でんこうせっか・みずのやいば！' },
          fin:   { name: 'きずなへんげ' },
        },
      },
      ashgreninja: {
        name: 'サトシゲッコウガ', short: 'サトシゲッコウガ', sub: 'きずな進化',
        clone: { name: 'みずぶんしん', line: 'みずぶんしんが あらわれた！', guard: 'みずぶんしん！', guardLine: 'みずぶんしんが こうげきを ふせいだ！', ready: 'みずぶんしん：つぎの こうげきで よびだす', on: 'みずぶんしん：いる', off: 'みずぶんしん：きえた' },
        moves: {
          light: { name: 'みずのはどう', hint: '💧 みずのはどう' },
          med:   { name: 'みずしゅりけん', hint: '🌀 みずしゅりけん！' },
          crit:  { name: 'でんこうせっか・みずのやいば', hint: '⚡ でんこうせっか・みずのやいば！' },
          fin:   { name: 'きずなへんげ' },
        },
      },
    },
    evolve: { tag: 'サトシゲッコウガ', gain: 'きずなへんげ！', line: '💧 サトシゲッコウガに きずなへんげ！' },
  },
});

// ==== lucario.js ====
// 路卡利歐 → 超級路卡利歐
BattleCharacters.add({
  id: 'lucario', role: 'player', order: 5, bigCanvas: true,
  card: { icon: '🥋', tag: '3 連擊超級進化', moves: '波導彈・骨棒亂打・近身戰｜3 連擊進化成超級路卡利歐！', trait: '特性：適應力（進化後傷害 +30%）、波導之心（進化後每次答對回血）' },
  forms: {
    lucario: {
      name: '路卡利歐', sub: 'Lv.50', icon: '🥋', power: 1, burn: 'blue', finBar: 'fin-blue',
      moves: {
        light: { name: '波導彈', sheet: 'light', vfx: 'blue_pop', cast: [6, 650], hit: 6, stop: 0.05, shot: ['aura_sphere', 5, 6], land: [172, 224], burn: 'blue', pop: 'blue', hint: '🔵 波導彈' },
        med:   { name: '骨棒亂打', sheet: 'med', vfx: 'blue_pop', cast: [4, 700], hit: 4, stop: 0.055, dash: [90, 270, 520, 800], len: 870, burn: 'blue', pop: 'blue', hint: '🦴 骨棒亂打！' },
        crit:  { name: '近身戰', sheet: 'crit', vfx: 'blue_pop', cast: [5, 700], hit: 5, stop: 0.07, dash: [60, 270, 600, 880], len: 940, burn: 'blue', pop: 'blue', hint: '👊 近身戰！' },
        fin:   { name: '波導終結・超級連擊', sheet: 'fin', vfx: 'heavy_hit', cast: [5, 1100], hit: 5, stop: 0.08, dash: [60, 270, 600, 880], len: 950, burn: 'blue', pop: 'blue fin' },
      },
    },
    megalucario: {
      evolved: true, power: 1.3, // 特性：適應力，傷害為基礎的 1.3 倍
      name: '超級路卡利歐', sub: 'MEGA', icon: '💠', burn: 'blue', finBar: 'fin-blue',
      // 波導之心：進化後每次答對回復少量最大血量
      heal: { crit: 0.05, med: 0.03, light: 0.02, name: '波導之心', mote: 'aura' },
      moves: {
        light: { name: '波導彈', sheet: 'light', vfx: 'blue_pop', cast: [6, 650], hit: 6, stop: 0.05, shot: ['aura_sphere', 5, 6], land: [172, 224], burn: 'blue', pop: 'blue', hint: '🔵 波導彈' },
        med:   { name: '骨棒亂打', sheet: 'med', vfx: 'blue_pop', cast: [4, 700], hit: 4, stop: 0.055, dash: [90, 270, 520, 800], len: 870, burn: 'blue', pop: 'blue', hint: '🦴 骨棒亂打！' },
        crit:  { name: '近身戰', sheet: 'crit', vfx: 'blue_pop', cast: [5, 700], hit: 5, stop: 0.07, dash: [60, 270, 600, 880], len: 940, burn: 'blue', pop: 'blue', hint: '👊 近身戰！' },
        fin:   { name: '波導終結・超級連擊', sheet: 'fin', vfx: 'heavy_hit', cast: [5, 1100], hit: 5, stop: 0.08, dash: [60, 270, 600, 880], len: 950, burn: 'blue', pop: 'blue fin' },
      },
    },
  },
  evolve: { to: 'megalucario', sheet: 'evolve', tag: '超級路卡利歐', stamp: 'mega sun aura', popAt: [22, 12], brief: 1, at: 460, line: '💠 鑰石共鳴！路卡利歐 超級進化 → 超級路卡利歐！！', bar: 'fin-blue', pop: 'blue' },
  ja: {
    card: { tag: '3連続正解でメガシンカ', moves: 'はどうだん・ボーンラッシュ・インファイト｜3連続正解でメガルカリオにメガシンカ！', trait: 'とくせい：てきおうりょく（進化後ダメージ+30%）／せいしんりょく（進化後は正解のたびにHP回復）' },
    forms: {
      lucario: {
        name: 'ルカリオ',
        moves: {
          light: { name: 'はどうだん', hint: '🔵 はどうだん' },
          med:   { name: 'ボーンラッシュ', hint: '🦴 ボーンラッシュ！' },
          crit:  { name: 'インファイト', hint: '👊 インファイト！' },
          fin:   { name: 'インファイト' },
        },
      },
      megalucario: {
        name: 'メガルカリオ',
        heal: { name: 'せいしんりょく' },
        moves: {
          light: { name: 'はどうだん', hint: '🔵 はどうだん' },
          med:   { name: 'ボーンラッシュ', hint: '🦴 ボーンラッシュ！' },
          crit:  { name: 'インファイト', hint: '👊 インファイト！' },
          fin:   { name: 'インファイト' },
        },
      },
    },
    evolve: { tag: 'メガルカリオ', line: '💠 メガルカリオに メガシンカ！' },
  },
});

// ==== mew.js ====
// 夢幻 → 太古星辰夢幻
BattleCharacters.add({
  id: 'mew', role: 'player', order: 6, bigCanvas: true,
  card: { icon: '🧬', tag: '3 連擊太古覺醒', moves: '撓癢・念力・偷襲｜3 連擊覺醒成太古星辰夢幻！', trait: '特性：變身（複製當前 BOSS 外觀配件、招牌招式與特性）、基因解析（首次進化額外回 10% HP，傷害 +25%）' },
  forms: {
    mew: {
      name: '夢幻', sub: 'Lv.50', icon: '🌸', power: 1, burn: 'blue', finBar: 'fin-fairy',
      ko: { thud: 7, lifted: 1 },
      moves: {
        light: { name: '撓癢', sheet: 'light', vfx: 'soft_impact', cast: [4, 650], hit: 4, stop: 0.055, dash: [80, 310, 560, 820], len: 900, boom: 'burst', burn: false, pop: 'fairy', hint: '🐾 撓癢' },
        med:   { name: '念力', sheet: 'med', vfx: 'moon_pop', cast: [6, 700], hit: 6, stop: 0.055, shot: ['psychic_orb', 4, 6], land: [172, 224], boom: 'burst', burn: false, pop: 'fairy', hint: '🔮 念力！' },
        crit:  { name: '偷襲', sheet: 'crit', vfx: 'star_pop', cast: [3, 700], hit: 3, stop: 0.065, dash: [60, 270, 565, 800], len: 850, boom: 'burst', burn: false, pop: 'fairy', hint: '✨ 偷襲！' },
        fin:   { name: '變身・始祖幻影', sheet: 'fin', vfx: 'heavy_hit', cast: [6, 1050], hit: 6, stop: 0.08, shot: ['psychic_orb', 4, 6], land: [172, 224], boom: 'burst', burn: 'shadow', pop: 'fairy fin' },
      },
    },
    ancientmew: {
      evolved: true, power: 1.25, // 基因解析：進化後傷害 +25%
      name: '太古星辰夢幻', short: '太古夢幻', sub: '太古覺醒', icon: '✨', burn: 'shadow', finBar: 'fin-fairy',
      ko: { thud: 7, lifted: 1 },
      gene: { heal: 0.1, halo: 'rings', name: '基因解析', line: '🧬 基因解析！額外回復 {n} HP！' },
      morph: {
        name: '變身', icon: '🧬', ready: '變身：3 連擊進化並複製對手配件、招式與特性', sheet: 'shield', gear: ['gear_back', 'gear_front'],
        gearPivot: [230, 180],
        gearPose: {
          hurt:  [[0,0,0], [6,17,4], [8,16,8], [10,16,8], [10,17,3], [0,4,0], [0,6,0], [0,4,0], [0,0,0]],
          light: [[0,0,0], [4,4,2], [4,4,3], [18,12,8], [30,16,12], [0,4,0], [0,4,0], [0,3,0], [0,0,0]],
          med:   [[0,0,0], [0,6,0], [0,8,2], [4,6,3], [14,12,5], [0,4,0], [0,4,0], [0,0,0]],
          crit:  [[0,0,0,1], [10,21,6,0.45], [44,34,20,0], [48,38,22,0], [16,14,6,0.55], [4,4,2,1], [0,4,0,1], [0,3,0,1], [0,0,0,1]],
          fin:   [[0,0,0], [0,2,0], [0,2,0], [0,2,0], [14,16,6], [4,14,4], [0,6,0], [0,4,0], [0,0,0]],
        },
        cases: {
          mewtwo: {
            kind: 'barrier', val: 0.5, charges: 2, gear: 0, icon: '🔮', tag: '念力屏障', short: '念力屏障',
            line: '🧬 變身複製「超夢」！獲得念力屏障（減傷 50%×2）與精神強念！', proc: '🔮 念力屏障發動！傷害減半！', off: '念力屏障：已用完', ready: '念力屏障：可減半 2 次攻擊',
            skill: { name: '精神強念', hint: '🔮 仿效・精神強念！', sheet: 'med', vfx: 'psychic_telekinesis', cast: [6, 900], hit: 6, stop: 0.07, shot: ['psybeam_shot', 4, 6], land: [172, 224], boom: 'burst', burn: 'shadow', pop: 'boss' },
          },
          mimikyu: {
            kind: 'veil', charges: 1, gear: 1, icon: '🎭', tag: '畫皮擋下！', short: '畫皮偽裝',
            line: '🧬 變身複製「謎擬Q」！獲得畫皮偽裝與暗影爪！', proc: '🎭 畫皮偽裝擋下了攻擊！', off: '畫皮偽裝：已破除', ready: '畫皮偽裝：可擋下 1 次攻擊',
            skill: { name: '暗影爪', hint: '👻 仿效・暗影爪！', sheet: 'crit', vfx: 'shadow_slash', cast: [4, 750], hit: 4, stop: 0.07, dash: [70, 275, 540, 800], len: 880, boom: 'burst', burn: 'shadow', pop: 'boss' },
          },
          darkrai: {
            kind: 'nightmare', val: 0.06, gear: 2, icon: '🌑', tag: '夢魘侵蝕', short: '暗黑夢魘',
            line: '🧬 變身複製「達克萊伊」！獲得暗黑夢魘與暗黑洞！', proc: '🌑 暗黑夢魘侵蝕！追加 {n} 傷害！', ready: '暗黑夢魘：答對追加 6% 侵蝕傷害',
            skill: { name: '暗黑洞', hint: '🌑 仿效・暗黑洞！', sheet: 'med', vfx: 'shadow_pop', cast: [6, 800], hit: 6, stop: 0.07, foeChar: 'darkrai', shot: ['orb', 4, 6], land: [172, 224], boom: 'boom', burn: 'shadow', pop: 'boss' },
          },
          garchomp: {
            kind: 'recoil', val: 15, gear: 3, icon: '🦈', tag: '粗糙皮膚！', short: '粗糙皮膚',
            line: '🧬 變身複製「烈咬陸鯊」！獲得粗糙皮膚（反震 {n} HP）與流星群！', proc: '🦈 粗糙皮膚反震！對手損失 {n} HP！', ready: '粗糙皮膚：受擊反震 15 HP',
            skill: { name: '流星群', hint: '☄️ 仿效・流星群！', sheet: 'med', vfx: 'heavy_hit', cast: [6, 800], hit: 6, stop: 0.07, foeChar: 'garchomp', shot: ['meteor_orb', 4, 6], land: [172, 224], boom: 'meteor_boom', burn: 'fire', pop: 'fire' },
          },
          rayquaza: {
            kind: 'delta', val: 0.3, gear: 4, icon: '🌪️', tag: '德爾塔氣流', short: '氣流-30%',
            line: '🧬 變身複製「烈空坐」！獲得德爾塔氣流（減傷 30%）與畫龍點睛！', proc: '🌪️ 德爾塔氣流護體！', ready: '德爾塔氣流：受到傷害 -30%',
            skill: { name: '畫龍點睛', hint: '🐉 仿效・畫龍點睛！', sheet: 'med', vfx: 'emerald_slash', cast: [6, 850], hit: 6, stop: 0.07, foeChar: 'rayquaza', shot: ['ascent_orb', 4, 6], land: [172, 224], boom: 'ascent_boom', burn: 'blue', pop: 'crit' },
          },
          blackrayquaza: {
            kind: 'delta', val: 0.3, gear: 5, icon: '🌪️', tag: '德爾塔氣流', short: '氣流-30%',
            line: '🧬 變身複製「異色烈空坐」！獲得德爾塔氣流與超級畫龍點睛！', proc: '🌪️ 德爾塔氣流護體！', ready: '德爾塔氣流：受到傷害 -30%',
            skill: { name: '超級畫龍點睛', hint: '⚡ 仿效・超級畫龍點睛！', sheet: 'med', vfx: 'heavy_hit', cast: [6, 850], hit: 6, stop: 0.07, foeChar: 'blackrayquaza', shot: ['calamity_orb', 4, 6], land: [172, 224], boom: 'calamity_boom', burn: 'fire', pop: 'fire' },
          },
          snorlax: {
            kind: 'napHeal', val: 0.15, charges: 1, gear: 6, icon: '💤', tag: '貪睡回復', short: '回血+15%',
            line: '🧬 變身複製「卡比獸」！下次答對多回 15% HP 並學會破壞光線！', proc: '💤 貪睡回復！額外回復 {n} HP！', off: '貪睡回復：已回復', ready: '貪睡回復：下次答對多回 15% HP',
            skill: { name: '破壞光線', hint: '💥 仿效・破壞光線！', sheet: 'med', vfx: 'solar_flare', cast: [6, 800], hit: 6, stop: 0.07, foeChar: 'snorlax', shot: ['beam_orb', 4, 6], land: [172, 224], boom: 'beam_boom', burn: 'fire', pop: 'fire' },
          },
          wailord: {
            kind: 'waterPower', val: 1.15, gear: 7, icon: '🐳', tag: '攻擊 +15%', short: '噴水+15%',
            line: '🧬 變身複製「吼吼鯨」！HP 半血以上攻擊 +15% 並學會噴水！', off: '滿血噴水：HP 一半以下失效', ready: '滿血噴水：HP 半血以上攻擊 +15%',
            skill: { name: '噴水', hint: '🌊 仿效・噴水！', sheet: 'med', vfx: 'blue_pop', cast: [6, 800], hit: 6, stop: 0.07, foeChar: 'wailord', shot: ['spout_orb', 4, 6], land: [172, 224], boom: 'spout_boom', burn: 'blue', pop: 'blue' },
          },
        },
      },
      moves: {
        light: { name: '模仿', sheet: 'light', vfx: 'star_pop', cast: [4, 650], hit: 4, stop: 0.055, dash: [80, 310, 565, 830], len: 925, boom: 'burst', burn: false, pop: 'moon', hint: '🪞 模仿' },
        med:   { name: '幻象光線', sheet: 'med', vfx: 'moon_pop', cast: [6, 750], hit: 6, stop: 0.06, shot: ['psybeam_shot', 4, 6], land: [172, 224], boom: 'burst', burn: false, pop: 'moon', hint: '🌈 幻象光線！' },
        crit:  { name: '仿效', sheet: 'crit', vfx: 'star_pop', cast: [4, 720], hit: 4, stop: 0.07, dash: [70, 275, 540, 800], len: 880, boom: 'burst', burn: false, pop: 'moon', hint: '⚡ 仿效！' },
        fin:   { name: '終極・起源變身超新星', sheet: 'fin', vfx: 'heavy_hit', cast: [6, 1150], hit: 6, stop: 0.08, shot: ['supernova_orb', 4, 6], land: [172, 224], boom: 'burst', burn: 'fire', pop: 'moon fin' },
      },
    },
  },
  evolve: { to: 'ancientmew', sheet: 'evolve', tag: '太古星辰夢幻', stamp: 'mega sun moon', gain: '太古覺醒！', popAt: [22, 12], brief: 1, skill: 'fairy_bloom', flash: 4, at: 650, line: '✨ 基因共鳴！夢幻 太古覺醒 → 太古星辰夢幻！！', bar: 'fin-fairy', pop: 'fairy' },
  ja: {
    card: { tag: '3連続正解で太古覚醒', moves: 'くすぐる・ねんりき・ふいうち｜3連続正解でエンシェントミュウに覚醒！', trait: 'とくせい：へんしん（ボスの装備・わざ・特性をコピー）／いでんしかいせき（初回進化でHP10%回復・攻撃+25%）' },
    forms: {
      mew: {
        name: 'ミュウ',
        moves: {
          light: { name: 'くすぐる', hint: '🐾 くすぐる' },
          med:   { name: 'ねんりき', hint: '🔮 ねんりき！' },
          crit:  { name: 'ふいうち', hint: '✨ ふいうち！' },
          fin:   { name: 'へんしん' },
        },
      },
      ancientmew: {
        name: 'エンシェントミュウ', short: 'エンシェントミュウ', sub: '太古覚醒',
        gene: { name: 'いでんしかいせき', line: '🧬 いでんしかいせき！HPを {n} かいふく！' },
        morph: {
          name: 'へんしん', ready: 'へんしん：3連続正解で進化してボスの装備・わざ・特性をコピー',
          cases: {
            mewtwo:        { tag: 'サイコバリア', short: 'バリア',     line: '🧬 へんしんで「ミュウツー」のサイコバリアとサイコキネシスをコピー！', proc: '🔮 サイコバリアはつどう！ダメージはんげん！', off: 'サイコバリア：しようずみ', ready: 'サイコバリア：2かい ダメージはんげん', skill: { name: 'サイコキネシス', hint: '🔮 さきどり・サイコキネシス！' } },
            mimikyu:       { tag: 'ばけのかわ！', short: 'ばけのかわ', line: '🧬 へんしんで「ミミッキュ」のばけのかわとシャドークローをコピー！', proc: '🎭 ばけのかわが こうげきを ふせいだ！', off: 'ばけのかわ：はがれた', ready: 'ばけのかわ：こうげきを 1かい ふせぐ', skill: { name: 'シャドークロー', hint: '👻 さきどり・シャドークロー！' } },
            darkrai:       { tag: 'ナイトメア',   short: 'ナイトメア', line: '🧬 へんしんで「ダークライ」のナイトメアとダークホールをコピー！', proc: '🌑 ナイトメアの しんしょく！ついか {n} ダメージ！', ready: 'ナイトメア：せいかいの たびに 6% ついかダメージ', skill: { name: 'ダークホール', hint: '🌑 さきどり・ダークホール！' } },
            garchomp:      { tag: 'さめはだ！',   short: 'さめはだ',   line: '🧬 へんしんで「ガブリアス」のさめはだとりゅうせいぐんをコピー！', proc: '🦈 さめはだで {n} ダメージを かえした！', ready: 'さめはだ：こうげきを うけると 15 はんげき', skill: { name: 'りゅうせいぐん', hint: '☄️ さきどり・りゅうせいぐん！' } },
            rayquaza:      { tag: 'デルタ気流',   short: '気流-30%',   line: '🧬 へんしんで「レックウザ」のデルタストリームとガリョウテンセイをコピー！', proc: '🌪️ デルタストリームが まもる！', ready: 'デルタストリーム：うける ダメージ -30%', skill: { name: 'ガリョウテンセイ', hint: '🐉 さきどり・ガリョウテンセイ！' } },
            blackrayquaza: { tag: 'デルタ気流',   short: '気流-30%',   line: '🧬 へんしんで「黒いレックウザ」のデルタストリームとガリョウテンセイをコピー！', proc: '🌪️ デルタストリームが まもる！', ready: 'デルタストリーム：うける ダメージ -30%', skill: { name: 'ガリョウテンセイ', hint: '⚡ さきどり・ガリョウテンセイ！' } },
            snorlax:       { tag: 'ねむる回復',   short: '回復+15%',   line: '🧬 へんしんで「カビゴン」のねむる回復とはかいこうせんをコピー！', proc: '💤 ねむる回復！HPを {n} かいふく！', off: 'ねむる回復：かいふくずみ', ready: 'ねむる回復：つぎの せいかいで HP+15%', skill: { name: 'はかいこうせん', hint: '💥 さきどり・はかいこうせん！' } },
            wailord:       { tag: 'しおふき',     short: 'しおふき',   line: '🧬 へんしんで「ホエルオー」のしおふきをコピー！', off: 'しおふき：HPはんぶん いかで こうかぎれ', ready: 'しおふき：HPはんぶん いじょうで こうげき+15%', skill: { name: 'しおふき', hint: '🌊 さきどり・しおふき！' } },
          },
        },
        moves: {
          light: { name: 'ものまね', hint: '🪞 ものまね' },
          med:   { name: 'サイケこうせん', hint: '🌈 サイケこうせん！' },
          crit:  { name: 'さきどり', hint: '⚡ さきどり！' },
          fin:   { name: 'ジェネシス・へんしん' },
        },
      },
    },
    evolve: { tag: 'エンシェントミュウ', gain: '太古覚醒！', line: '✨ エンシェントミュウに かくせいした！' },
  },
});

// ==== mewtwo.js ====
// 超夢：每場固定的第一隻 BOSS
BattleCharacters.add({
  id: 'mewtwo', role: 'opener', order: 1, char: 'mewtwo',
  name: '超夢', hp: 130, hit: { wrong: 22, timeout: 26 },
  breath: { t: 2.6, up: 0.2, dn: 0.8, deep: 4, dt: 3.4 }, // 平常手不舉起來，第 4 次才握拳深呼吸
  blend: { to: { barrier: 0.05, break: 0.05 }, from: { break: 0.08 } },
  strikes: {
    wrong: { name: '波導彈', sheet: 'psychic', vfx: 'shadow_orb' },
    timeout: { name: '精神強念', sheet: 'psychic', vfx: 'psychic_telekinesis' },
    finisher: { name: '精神擊破', sheet: 'finisher', vfx: 'mind_crush' },
  },
  icons: { fin: '🔮 ', timeout: '⏰ ' },
  // 念力屏障：整場一次。at 剩幾成血開盾、hits 中慢速要打幾下、weak 中慢速傷害倍率、backlash 快速破盾的額外傷害
  barrier: {
    at: 0.5, hits: 2, weak: 0.5, backlash: 10,
    pose: { intact: 'guard', cracked: 'crack' }, shield: 'shield', ownShield: ['guard', 'crack', 'barrier', 'break', 'ko'], // ownShield：圖裡已經畫了盾的動作
    text: {
      open: '超夢展開了念力屏障！快速答題可直接貫穿破盾！', intact: '屏障 2/2', cracked: '裂紋 1/2', weak: '屏障！傷害減半',
      crack: '念力屏障出現裂痕！再 1 擊破盾，快速答題可直接貫穿！', broken: '念力屏障碎裂了！', backlash: '念力屏障擊碎！反噬傷害 -{n} HP！', backlashTag: '反噬',
    },
  },
});

// ==== mimikyu.js ====
// 謎擬Q：最終 BOSS。hits＝幾毫秒後打中；dash＝[開始衝, 到玩家面前, 開始退, 回到原位]
BattleCharacters.add({
  id: 'mimikyu', role: 'final', order: 1, char: 'finalboss',
  name: '謎擬Q', hpRate: 1, hitRate: 1, rageRate: 1,
  breath: { t: 2.6, up: 1, dn: 1 },
  awaken: '謎擬Q生氣了！攻擊力上升！',
  // 偽裝：擋下第一擊，快、中速才打得破，固定扣 dmg；答太慢打不破也不扣血
  veil: { dmg: 20, sheet: 'disguise', text: { slow: '⚠️ 太慢，打不破偽裝', blocked: '沒打破！', blockedSub: '答得太慢', broken: '偽裝被打破了！', brokenBoost: '破偽裝！傷害 +{n}%' } },
  style: 'timed', // 用毫秒對時的舊寫法。新 BOSS 請照達克萊伊，用第幾格對時
  picks: ['claw', 'rough', 'sneak'], onTimeout: 'swords', onFinish: 'finisher',
  moves: {
    claw: { name: '暗影爪', sheet: 'claw', vfx: 'shadow_slash', burn: 'shadow', hits: [330], dash: [60, 240, 620, 900], len: 1000 },
    rough: { name: '嬉鬧', sheet: 'rough', vfx: 'soft_impact', hits: [470, 830, 1180], dash: [210, 420, 1420, 1900], len: 2250, reach: 0.12 },
    sneak: { name: '影子偷襲', sheet: 'sneak', vfx: 'shadow_slash', burn: 'shadow', hits: [1340], dash: [650, 960, 1620, 1850], len: 1900 },
    swords: { name: '劍舞・暗影爪', sheet: 'swords', vfx: 'shadow_slash', burn: 'shadow', then: 'claw', wait: 1120, hits: [1450], dash: [1180, 1360, 1740, 2020], len: 2150 },
    // 斬殺技：打擊點跟著第 13、14 格走，不用計時器
    finisher: { name: '巨影裂爪', sheet: 'finisher', hits: [], dash: [620, 1190, 1720, 2250], len: 2300, reach: 0.36 },
  },
});

// ==== pikachu.js ====
// 皮卡丘 → 噴火龍 Y 披風
BattleCharacters.add({
  id: 'pikachu', role: 'player', order: 1,
  card: { icon: '⚡', tag: '3 連擊進化 Y', moves: '電光一閃・電球・十萬伏特｜3 連擊變身噴火龍 Y 披風！', trait: '特性（進化後）：主角光環，每隻 BOSS 可撐住 1 次致命傷，剩 1 HP 時攻擊 +50%' },
  bigCanvas: [576, 524, 64, 128], // 噴火龍虛影很大：畫布寬、高、左邊和上面多留的空間
  size: 0.9, // 體型嬌小：畫面上縮小一成（進化前後都是）；噴火龍虛影的圖已經放大補回來，看起來跟原本一樣大
  forms: {
    pikachu: {
      name: '皮卡丘', sub: 'Lv.50', icon: '⚡', power: 1,
      breath: { t: 2.2, up: 1, dn: 0.3, deep: 4 }, // 平常 1→2→4，第 4 次才瞇眼
      moves: {
        light: { name: '電光一閃', sheet: 'quick_attack', vfx: 'speed_dash', dash: [140, 415, 545, 960], len: 1286, pop: 'light', hint: '💨 電光一閃' },
        med:   { name: '電球', sheet: 'electro_ball', vfx: 'electric_orb', lunge: false, pop: 'crit', hint: '🟡 電球！' },
        crit:  { name: '十萬伏特', sheet: 'thunderbolt', vfx: 'electric_bolt', lunge: false, pop: 'crit', hint: '⚡ 十萬伏特！' },
        fin:   { name: '超載雷雲・十萬伏特', sheet: 'finisher', vfx: 'thunder_storm', lunge: false, pop: 'crit fin' },
      },
    },
    // 噴火龍 Y 披風型態。hit＝第幾格打中（從 0 算）；cast＝[第幾格放特效, 特效毫秒]
    pikay: {
      evolved: true, power: 1,
      name: '皮卡丘・噴火龍 Y', short: '皮卡丘 Y', sub: 'MEGA Y', icon: '🔥', burn: 'fire',
      breath: { t: 2, up: 1, dn: 1 },
      blend: { all: 0.03, to: { stand: 0.08, hurt: 0.01 } }, // 收招已經補過中間格
      // 主角光環：每隻 BOSS 可以撐住幾次；剩 1 HP 時的傷害倍率；marks＝第幾格著地、發光、喊台詞
      endure: { times: 1, lastStand: 1.5, name: '主角光環', icon: '⚡', sheet: 'aura', marks: { thud: 2, charge: 5, say: 7 }, line: '主角光環發動！皮卡丘撐住了，剩下 1 HP！' },
      // 第 4 格肚皮著地；超夢的念力會先把人舉起再摔下，從往前撲那格接，才不會像落地兩次
      ko: { thud: 3, lifted: 2 },
      moves: {
        light: { name: '強化衝撞', sheet: 'tackle', vfx: 'heat_tackle', cast: [9, 700], hit: 9, stop: 0.05, dash: [190, 560, 710, 950], len: 1255, pop: 'light', hint: '💨 強化衝撞' },
        med:   { name: '日輪烈焰電球', sheet: 'orb', vfx: 'solar_orb', cast: [8, 720], hit: 11, boom: 'boom', pop: 'fire', hint: '☀️ 日輪烈焰電球！' },
        crit:  { name: '噴火龍 Y 虛影・爆炸烈焰電擊', sheet: 'strong', tall: 1260, vfx: 'fire_beam', cast: [8, 1000], hit: 12, pop: 'fire', hint: '🔥 噴火龍 Y 虛影！' },
        fin:   { name: '極焰電神雷鳴', sheet: 'strong', tall: 1260, vfx: 'flame_dive', cast: [7, 1000], hit: 12, pop: 'fire fin' },
      },
    },
  },
  evolve: { to: 'pikay', pre: 'stand', sheet: 'evolve', from: 'pikay', tag: 'MEGA Y', flash: 4, at: 1500, line: '🔥 進化石共鳴！皮卡丘 進化 → 噴火龍 Y 披風型態！！', bar: 'fin', pop: 'fire' },
});

// ==== rayquaza.js ====
// 烈空坐：最終 BOSS。半血後變成超級烈空坐，換一整套圖（reform）
BattleCharacters.add({
  id: 'rayquaza', role: 'final', order: 4, char: 'rayquaza',
  name: '烈空坐', hpRate: 1.2, hitRate: 1.1, rageRate: 0.9334, // 血量 240；答錯 24、時間到 31；半血後 1.5 × 0.9334＝1.4 倍
  canvas: [800, 520, 240, 100, true],
  size: [1.24, 0.88], // 巨龍：牠放大、我方縮小，只在這一戰
  tag: ['氣閘', '德爾塔氣流'],
  awaken: '烈空坐超級進化！「德爾塔氣流」捲起！', burst: 9,
  glow: 'skyward', // 半血後身後的青金色光暈
  // 氣閘：半血前，快速答對的傷害跟中速一樣
  airlock: { text: { tag: '氣閘！快答沒有加成', slow: '氣閘：快答沒有加成' } },
  // 德爾塔氣流：半血後傷害少三成；已經連對 2 題，下一擊起才是全額
  delta: { cut: 0.3, combo: 2, text: { tag: '德爾塔氣流！傷害 -30%', line: '穿透氣流！', slow: '再連對 {n} 題穿透氣流', open: '氣流已穿透！快速答對！' } },
  reform: 'spear', // 半血後換成超級烈空坐：受傷用 hurt_big，大招用這一招
  blend: { all: 0.18, solid: true }, // 每格姿勢差很多，換格時身體保持不透明
  style: 'frames', big: 'ascent',
  moves: {
    rush: { name: '龍之俯衝', sheet: 'rush', odds: [3, 0], hit: 11, stop: 0.055, dash: [560, 800, 960, 1240], reach: 0.72 },
    ascent: { name: '畫龍點睛', sheet: 'ascent', odds: [2, 0], hit: 11, shot: ['ascent_orb', 9, 11], boom: 'ascent_boom', stop: 0.07 },
    dive: { name: '龍之俯衝', sheet: 'mega_rush', odds: [0, 2], hit: 11, stop: 0.055, dash: [560, 800, 960, 1240], reach: 0.72 },
    spear: { name: '畫龍點睛', sheet: 'mega_ascent', odds: [0, 3], hit: 10, shot: ['ascent_orb', 8, 10], boom: 'ascent_boom', stop: 0.07 },
  },
  ja: {
    name: 'レックウザ',
    tag: ['エアロック', 'デルタストリーム'],
    awaken: 'レックウザは メガシンカした！デルタストリーム はつどう！',
    airlock: { text: { tag: 'エアロック！はやさボーナスなし', slow: 'エアロック：はやさボーナスなし' } },
    delta: { text: { tag: 'デルタストリーム！ダメージ -30%', line: 'きりゅうを つらぬいた！', slow: 'あと {n}もん れんぞくで つらぬける', open: 'きりゅうを つらぬける！いそげ！' } },
    moves: { rush: { name: 'ドラゴンダイブ' }, ascent: { name: 'ガリョウテンセイ' }, dive: { name: 'ドラゴンダイブ' }, spear: { name: 'ガリョウテンセイ' } },
  },
});

// ==== snorlax.js ====
// 卡比獸：第一關小 BOSS，跟超夢輪替。半血不加攻，改成打瞌睡回血
BattleCharacters.add({
  id: 'snorlax', role: 'mid', order: 1, char: 'snorlax', name: '卡比獸',
  hpRate: 1.15, hitRate: [0.82, 0.92], // 血量約 150；答錯約 18、超時約 24
  canvas: [624, 424, 200, 40], // 破壞光線要伸到玩家面前
  tag: ['貪睡', '熟睡中'],
  style: 'frames', big: 'beam',
  moves: {
    slam: { name: '泰山壓頂', sheet: 'slam', odds: [3, 3], hit: 5, stop: 0.06, dash: [150, 520, 900, 1220], reach: 0.6 },
    beam: { name: '破壞光線', sheet: 'beam', odds: [2, 2], hit: 5, shot: ['beam_orb', 4, 5], boom: 'beam_boom', stop: 0.07 },
  },
  // 打瞌睡：血量第一次降到 5 成以下，回血 15%、睡 1 題；快速答對直接打醒並造成 1.35 倍傷害
  nap: { at: 0.5, heal: 0.15, bonus: 1.35, healAt: 7, text: {
    name: '打瞌睡', sleep: '卡比獸睡著了！體力回復！', hint: '💤 快速答對：傷害 +35%', wakeTag: '破眠一擊！', wake: '趁牠睡著，狠狠打醒！', up: '卡比獸醒過來了！' } },
  ja: {
    name: 'カビゴン',
    tag: ['ねぼすけ', '爆睡中'],
    moves: {
      slam: { name: 'のしかかり' },
      beam: { name: 'はかいこうせん' },
    },
    nap: { text: {
      name: 'ねむる', sleep: 'カビゴンが 眠ってしまった！体力が回復した！', hint: '💤 素早く答えるとダメージ+35%', wakeTag: '眠りを破る一撃！', wake: '眠っている隙に、思いきり叩き起こせ！', up: 'カビゴンが 目を覚ました！' } },
  },
});

// ==== umbreon.js ====
// 伊布的另一種進化：月亮伊布。每一場隨機進化成仙子伊布或月亮伊布，要先看完 eevee.js
BattleCharacters.addEvolution('eevee', {
  form: {
    evolved: true, power: 1,
    name: '月亮伊布', sub: '進化', icon: '🌙',
    blend: { all: 0.035 },
    // 月光守護：BOSS 的攻擊少 cut；每隻 BOSS 第一次被打到 below 以下時，回復最大血量的 rate；at＝動畫第幾格把血加上去
    shelter: { cut: 0.2, below: 0.5, rate: 0.15, name: '月光守護', icon: '🌙', sheet: 'trait', at: 4, on: '月光守護：受到的傷害減少 20%，血量低於一半時會回復一次', off: '月光守護：受到的傷害減少 20%，這場的回復已用完' },
    moves: {
      light: { name: '大聲咆哮', sheet: 'light', aura: ['moon_rise', 1400], vfx: 'roar_pop', cast: [4, 700], hit: 4, stop: 0.045, burn: false, pop: 'moon', hint: '🌑 大聲咆哮' },
      med:   { name: '惡之波動', sheet: 'med', aura: ['moon_rise', 1600], vfx: 'shadow_pop', cast: [6, 800], hit: 6, shock: 6, stop: 0.05, shot: ['shot_pulse', 4, 6], land: [212, 226], boom: 'boom_pulse', burn: 'shadow', pop: 'moon', hint: '🟣 惡之波動！' },
      crit:  { name: '欺詐', sheet: 'crit', aura: ['moon_full', 1700], vfx: 'moon_pop', cast: [4, 620], hit: 4, stop: 0.06, dash: [250, 440, 800, 1060], len: 1300, reach: 0.5, burn: 'shadow', pop: 'moon', hint: '🌙 欺詐！' },
      fin:   { name: '月蝕終結・欺詐', sheet: 'crit', aura: ['moon_eclipse', 2300], vfx: 'moon_pop', cast: [4, 800], hit: 4, stop: 0.07, dash: [250, 440, 810, 1070], len: 1310, reach: 0.5, burn: 'shadow', pop: 'moon fin' },
    },
  },
  evolve: { to: 'umbreon', sheet: 'evolve', from: 'umbreon', tag: '月亮伊布', stamp: 'mega sun moon', gain: '進化！', popAt: [22, 12], brief: 1, skill: 'moon_bloom', flash: 4, at: 1500, line: '🌙 月光共鳴！伊布 進化 → 月亮伊布！！', bar: 'fin-moon', pop: 'moon' },
  ja: {
    form: {
      name: 'ブラッキー', sub: 'しんか',
      shelter: { name: 'つきのひかり', on: 'つきのひかり：うける ダメージ -20%、HPが はんぶん いかで いちど かいふく', off: 'つきのひかり：うける ダメージ -20%、かいふくは つかいきった' },
      moves: {
        light: { name: 'バークアウト', hint: '🌑 バークアウト' },
        med:   { name: 'あくのはどう', hint: '🟣 あくのはどう！' },
        crit:  { name: 'イカサマ', hint: '🌙 イカサマ！' },
        fin:   { name: 'イカサマ' },
      },
    },
    evolve: { tag: 'ブラッキー', gain: 'しんか！', line: '🌙 イーブイは ブラッキーに しんかした！！' },
  },
});

// ==== wailord.js ====
// 吼吼鯨：第一關小 BOSS（跟超夢輪替）
BattleCharacters.add({
  id: 'wailord', role: 'mid', order: 2, girth: 0.42, char: 'wailord', name: '吼吼鯨',
  hpRate: 1.12, hitRate: [1.14, 1.15], // 跟超夢比（130、22／26）：血量約 146，答錯約 25、超時約 30
  canvas: [744, 740, 180, 220], // 龐大身形，待機就會超出一般畫布
  tag: ['滿血噴水', '洩壓換氣'],
  // type 是 vent：半血後觸發 awaken（洩壓換氣），反擊變弱（答錯約 17、超時約 22）
  vent: { hitRate: [0.77, 0.85] },
  awaken: '吼吼鯨洩掉水壓！反擊變弱了！', burst: 3,
  style: 'frames', big: 'spout',
  moves: {
    slam: { name: '重磅衝撞', sheet: 'slam', odds: [3, 2], hit: 5, stop: 0.06, dash: [250, 480, 860, 1120], reach: 0.8, slash: 'soft_impact' },
    spout: { name: '噴水', sheet: 'spout', odds: [1, 3], hit: 5, shot: ['spout_orb', 4, 5], boom: 'spout_boom', stop: 0.06 },
  },
  ja: {
    name: 'ホエルオー',
    tag: ['しおふき全開', '水圧ダウン'],
    awaken: 'ホエルオーが水圧を逃がした！反撃が弱まった！',
    moves: {
      slam: { name: 'ヘビーボンバー' },
      spout: { name: 'しおふき' },
    },
  },
});

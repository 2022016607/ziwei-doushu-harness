#!/usr/bin/env node
/**
 * 紫微斗数排盘引擎 v1.0（ziwei-master skill 专用）
 *
 * 底层：iztro v2.x（MIT License，确定性排盘算法，已含闰月/真太阳时基础处理）
 * 关键修正：严格使用 bySolar(date, timeIndex, gender, fixLeap, lang) 正确签名，
 *          时辰 → timeIndex(0~12) 映射：早子=0、丑=1 … 亥=11、晚子=12。
 *
 * 子命令：
 *   chart   完整排盘（含大限、流年、流月、格局）
 *   palace  单宫深查（含三方四正）
 *   daxian  大限（大运）总览
 *   liunian 指定年份流年 + 12 流月
 *   hepan   双人合盘
 *
 * 所有输出为 UTF-8 文本；--json 输出结构化 JSON 供 LLM 解读。
 */

// 依赖解析：本仓库 skills/ziwei-master/node_modules（已 vendor iztro，开箱即用）
//           → ~/.workbuddy/node_modules → 标准 require
// 如需更新依赖：cd skills/ziwei-master && npm install（package.json 已声明 iztro）
function loadDep(name) {
  const path = require('path');
  const os = require('os');
  const candidates = [
    path.join(__dirname, '..', 'node_modules'),
    path.join(os.homedir(), '.workbuddy', 'node_modules'),
  ];
  for (const dir of candidates) {
    try { return require(path.join(dir, name)); } catch (e) { /* 试下一个 */ }
  }
  return require(name); // 最后走标准解析，缺失时抛出真实错误
}
const { astro } = loadDep('iztro');

// ------------------------------------------------------------
// 常量
// ------------------------------------------------------------
const MAIN_STARS = ['紫微','天机','太阳','武曲','天同','廉贞','天府','贪狼','巨门','太阴','天相','天梁','七杀','破军'];
const LUCKY_STARS = ['左辅','右弼','天魁','天钺','文昌','文曲','禄存','天马'];
const TOUGH_STARS = ['擎羊','陀罗','火星','铃星','地空','地劫'];

// 时辰名 → timeIndex（iztro：0 早子 ~ 11 亥、12 晚子）
const SHICHEN_MAP = {
  '早子': 0, '子': 0, '丑': 1, '寅': 2, '卯': 3, '辰': 4, '巳': 5,
  '午': 6, '未': 7, '申': 8, '酉': 9, '戌': 10, '亥': 11, '晚子': 12
};

// 十干四化表（iztro 默认派：庚干天同化忌；流派差异见 references/school-differences.md）
// 顺序：[化禄, 化权, 化科, 化忌]
const SIHUA_TABLE = {
  '甲': ['廉贞', '破军', '武曲', '太阳'],
  '乙': ['天机', '天梁', '紫微', '太阴'],
  '丙': ['天同', '天机', '文昌', '廉贞'],
  '丁': ['太阴', '天同', '天机', '巨门'],
  '戊': ['贪狼', '太阴', '右弼', '天机'],
  '己': ['武曲', '贪狼', '天梁', '文曲'],
  '庚': ['太阳', '武曲', '太阴', '天同'],
  '辛': ['巨门', '太阳', '文曲', '文昌'],
  '壬': ['天梁', '紫微', '左辅', '武曲'],
  '癸': ['破军', '巨门', '太阴', '贪狼']
};
const HUA_NAMES = ['禄', '权', '科', '忌'];

// 由运限天干 + 四化星名列表 → "太阳化禄 武曲化权" 文本
function stemSihuaStr(stem, starNames) {
  const t = SIHUA_TABLE[stem];
  if (!t) return (starNames || []).join('、') || '—';
  const list = [];
  const src = (starNames && starNames.length) ? starNames : t;
  for (const s of src) {
    const idx = t.indexOf(s);
    list.push(idx >= 0 ? `${s}化${HUA_NAMES[idx]}` : s);
  }
  return list.join(' ');
}

// 小时 → timeIndex
function hourToTimeIndex(hour) {
  if (hour === 23) return 12; // 晚子时
  return Math.floor((hour + 1) / 2); // 0-1→0, 1-3→1, ... 21-23→11
}

// 解析时间参数：接受 "14:30"、"14"、"午时"、"午"、"不详"
function parseTime(str) {
  const s = String(str || '').trim();
  if (!s || s === '不详' || s === '?') {
    return { timeIndex: 6, timeLabel: '时辰不详（默认按午时近似，解读时须声明）', unknown: true };
  }
  if (SHICHEN_MAP[s.replace('时', '')] !== undefined) {
    const name = s.replace('时', '');
    return { timeIndex: SHICHEN_MAP[name], timeLabel: name === '子' ? '子时' : name + '时', unknown: false };
  }
  const hm = s.match(/^(\d{1,2})(?::(\d{1,2}))?$/);
  if (hm) {
    let h = parseInt(hm[1], 10);
    const m = hm[2] ? parseInt(hm[2], 10) : 0;
    if (h === 24) h = 0;
    if (h < 0 || h > 23) throw new Error('小时须在 0-23 之间：' + s);
    const ti = hourToTimeIndex(h);
    const names = ['早子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥','晚子'];
    return { timeIndex: ti, timeLabel: names[ti] + `时（${h}:${String(m).padStart(2,'0')}）`, unknown: false };
  }
  throw new Error('无法解析时间：' + s);
}

// ------------------------------------------------------------
// 参数解析
// ------------------------------------------------------------
function parseArgs(argv) {
  const args = { _: [] };
  let i = 0;
  while (i < argv.length) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        args[key] = next;
        i += 2;
      } else {
        args[key] = true;
        i++;
      }
    } else {
      args._.push(a);
      i++;
    }
  }
  return args;
}

function genderOf(v) {
  const s = String(v || '').trim();
  if (['男', 'male', 'm', '1'].includes(s.toLowerCase?.() || s)) return '男';
  if (['女', 'female', 'f', '0'].includes(s.toLowerCase?.() || s)) return '女';
  throw new Error('性别参数必须为 男/女（--gender 男）');
}

// 构建命盘（自动公历/农历）
function buildChart(opts) {
  const gender = genderOf(opts.gender);
  const t = parseTime(opts.time || opts.shichen);
  let astrolabe;
  if (opts.lunar) {
    const isLeap = !!opts.leapmonth;
    astrolabe = astro.byLunar(opts.lunar, t.timeIndex, gender, isLeap, true, 'zh-CN');
  } else if (opts.solar) {
    astrolabe = astro.bySolar(opts.solar, t.timeIndex, gender, true, 'zh-CN');
  } else {
    throw new Error('必须提供 --solar YYYY-M-D 或 --lunar YYYY-M-D');
  }
  return { astrolabe, timeLabel: t.timeLabel, timeUnknown: t.unknown, gender };
}

// ------------------------------------------------------------
// 宫位序列化
// ------------------------------------------------------------
function serializePalaces(astrolabe) {
  return astrolabe.palaces.map((p) => ({
    宫位: p.name,
    干支: `${p.heavenlyStem}${p.earthlyBranch}`,
    主星: (p.majorStars || []).map((s) => ({
      星曜: s.name, 亮度: s.brightness || '', 四化: s.mutagen || ''
    })),
    辅星: (p.minorStars || []).map((s) => ({ 星曜: s.name, 四化: s.mutagen || '' })),
    杂曜: (p.adjectiveStars || []).map((s) => (typeof s === 'string' ? s : s.name)),
    长生十二神: p.changsheng12 || '',
    博士十二神: p.boshi12 || '',
    大限: p.decadal ? { 起运年龄: p.decadal.range?.[0], 止运年龄: p.decadal.range?.[1], 干支: `${p.decadal.heavenlyStem}${p.decadal.earthlyBranch}` } : null
  }));
}

// 年干四化（遍历主星取 mutagen）
function collectSihua(astrolabe) {
  const out = [];
  for (const name of MAIN_STARS) {
    try {
      const st = astrolabe.star(name);
      if (st && st.mutagen) out.push({ 星曜: name, 化: st.mutagen });
    } catch (e) { /* skip */ }
  }
  return out;
}

// ------------------------------------------------------------
// 格局检测（基于三方四正确定性判断）
// ------------------------------------------------------------
function detectPatterns(astrolabe) {
  const patterns = [];
  const sp = astrolabe.surroundedPalaces('命宫');
  const four = [sp.target, sp.opposite, sp.wealth, sp.career]; // 命宫三方四正
  const mingPalace = sp.target;
  const mingStars = (mingPalace.majorStars || []).map((s) => s.name);
  const mingAll = [...mingStars, ...(mingPalace.minorStars || []).map((s) => s.name)];

  const has = (arr, names) => names.every((n) => arr.includes(n));
  const hasAny = (arr, names) => names.some((n) => arr.includes(n));

  // 命宫主星格局
  if (has(mingStars, ['紫微', '天府'])) patterns.push({ 名称: '紫府同宫', 等级: '贵', 说明: '帝座与财库同宫，稳重有领导力，格局大' });
  if (has(mingStars, ['紫微', '贪狼'])) patterns.push({ 名称: '紫贪同宫', 等级: '中', 说明: '权威与欲望并存，早年辛劳晚发' });
  if (has(mingStars, ['武曲', '贪狼'])) patterns.push({ 名称: '贪武同行', 等级: '富', 说明: '经商理财之才，多白手起家、晚发' });
  if (has(mingStars, ['太阳', '太阴'])) patterns.push({ 名称: '日月同宫', 等级: '中', 说明: '性格刚柔并济，情绪有周期性起伏' });
  if (has(mingStars, ['天机', '太阴'])) patterns.push({ 名称: '机月同宫', 等级: '贵', 说明: '聪慧善谋，适合策划、研究、专业技术' });
  if (has(mingStars, ['廉贞', '贪狼'])) patterns.push({ 名称: '廉贪同宫', 等级: '变', 说明: '才艺人设，人生起伏较大，需自我约束' });
  if (has(mingStars, ['左辅', '右弼'])) patterns.push({ 名称: '左右同宫', 等级: '贵', 说明: '为人宽厚，善借力，多得贵人辅助' });
  if (has(mingStars, ['天魁', '天钺'])) patterns.push({ 名称: '坐贵向贵', 等级: '贵', 说明: '一生多贵人提携，利考试与功名' });

  // 三方四正格局
  const sanfangMain = four.flatMap((p) => (p.majorStars || []).map((s) => s.name));
  const spCount = (names) => ['贪狼','七杀','破军'].filter((n) => names.includes(n)).length;
  if (spCount(sanfangMain) >= 2) patterns.push({ 名称: '杀破狼', 等级: '变', 说明: '人生主变动开创，破旧立新，宜动中取财' });
  const jyCount = ['天机','太阴','天同','天梁'].filter((n) => sanfangMain.includes(n)).length;
  if (jyCount >= 3) patterns.push({ 名称: '机月同梁', 等级: '富', 说明: '稳定务实，宜公职、企管、专业技术路线' });
  const zqCount = ['紫微','天府','天相','禄存'].filter((n) => sanfangMain.includes(n)).length;
  if (zqCount >= 3) patterns.push({ 名称: '君臣庆会', 等级: '贵', 说明: '领导格局，善统筹资源，宜管理岗或创业' });
  if (hasAny(sanfangMain, ['天魁']) && hasAny(sanfangMain, ['天钺'])) patterns.push({ 名称: '天乙拱命', 等级: '贵', 说明: '贵人缘旺，学识出众' });
  if (sanfangMain.includes('禄存') && sanfangMain.includes('天马')) patterns.push({ 名称: '禄马交驰', 等级: '富', 说明: '越动越发，利外地发展、外贸、差旅生财' });
  const ht = sanfangMain.filter((n) => ['火星','铃星','贪狼'].includes(n));
  if (ht.includes('贪狼') && (ht.includes('火星') || ht.includes('铃星'))) patterns.push({ 名称: '火贪/铃贪', 等级: '富', 说明: '横发格局，机会来时爆发力强，须防暴起暴落' });

  // 命无正曜
  if (mingStars.length === 0) {
    patterns.push({ 名称: '命无正曜', 等级: '平', 说明: '命宫空宫借对宫，可塑性高，运势受环境与他人影响较大' });
  }
  return patterns;
}

// ------------------------------------------------------------
// 大限总览（起运年龄 = 五行局数，iztro decadal.range 已正确处理）
// ------------------------------------------------------------
function analyzeDaxian(astrolabe, now) {
  const currentAge = astrolabe.horoscope(now);
  const rows = [];
  for (const p of astrolabe.palaces) {
    if (!p.decadal || !p.decadal.range) continue;
    const [a, b] = p.decadal.range;
    rows.push({
      年龄: `${a}-${b}岁`,
      宫位: p.name,
      干支: `${p.decadal.heavenlyStem}${p.decadal.earthlyBranch}`,
      主星: (p.majorStars || []).map((s) => s.name).join('、') || '空宫'
    });
  }
  rows.sort((x, y) => parseInt(x.年龄) - parseInt(y.年龄));

  const cur = currentAge.decadal;
  const curPalace = astrolabe.palace(cur.index);
  // HoroscopeItem 无 range，从命盘对应宫位的 decadal 反查年龄段
  const curRange = astrolabe.palaces[cur.index]?.decadal?.range || null;
  return {
    当前大限: {
      年龄段: curRange ? `${curRange[0]}-${curRange[1]}岁` : '',
      落宫: curPalace ? curPalace.name : '',
      干支: `${cur.heavenlyStem}${cur.earthlyBranch}`,
      大限四化: stemSihuaStr(cur.heavenlyStem, cur.mutagen),
      流曜: (cur.stars || []).flat().map((s) => s.name).filter(Boolean)
    },
    大限列表: rows
  };
}

// ------------------------------------------------------------
// 流年 + 流月
// ------------------------------------------------------------
function analyzeYear(astrolabe, year, withMonths = true) {
  const h = astrolabe.horoscope(`${year}-6-15`);
  const y = h.yearly;
  const yearlyPalace = astrolabe.palace(y.index);
  const result = {
    年份: year,
    干支: `${y.heavenlyStem}${y.earthlyBranch}`,
    流年命宫: yearlyPalace ? yearlyPalace.name : '',
    流年宫位干支: `${y.heavenlyStem}${y.earthlyBranch}`,
    虚岁: h.age?.nominalAge,
    小限宫: h.age ? (astrolabe.palace(h.age.index)?.name || '') : '',
    流年四化: stemSihuaStr(y.heavenlyStem, y.mutagen),
    流曜: (y.stars || []).flat().map((s) => (typeof s === 'string' ? s : s.name)).filter(Boolean),
    流月: []
  };
  if (withMonths) {
    for (let m = 1; m <= 12; m++) {
      try {
        const hm = astrolabe.horoscope(`${year}-${m}-15`);
        const mo = hm.monthly;
        const mp = astrolabe.palace(mo.index);
        result.流月.push({
          月: m,
          命宫: mp ? mp.name : '',
          四化: stemSihuaStr(mo.heavenlyStem, mo.mutagen)
        });
      } catch (e) { /* skip */ }
    }
  }
  return result;
}

// ------------------------------------------------------------
// 输出格式化
// ------------------------------------------------------------
function fmtStars(list) {
  if (!list || list.length === 0) return '空宫';
  return list.map((s) => {
    let x = s.星曜 || s.name;
    if (s.亮度) x += `(${s.亮度})`;
    if (s.四化) x += `[化${s.四化}]`;
    return x;
  }).join(' ');
}

function fmtChart(chart, opts = {}) {
  const { astrolabe, timeLabel, timeUnknown, gender } = chart;
  const L = [];
  L.push('═'.repeat(46));
  L.push('  紫微斗数命盘 · ziwei-master');
  L.push('═'.repeat(46));
  L.push(`公历：${astrolabe.solarDate}    农历：${astrolabe.lunarDate}`);
  L.push(`四柱：${astrolabe.chineseDate}`);
  L.push(`时辰：${timeLabel}${timeUnknown ? ' ⚠（时辰缺失，以下解读需声明局限）' : ''}    性别：${gender}`);
  L.push(`生肖：${astrolabe.zodiac}    星座：${astrolabe.sign}`);
  L.push(`五行局：${astrolabe.fiveElementsClass}    命主：${astrolabe.soul}    身主：${astrolabe.body}`);
  L.push(`命宫：${astrolabe.earthlyBranchOfSoulPalace}    身宫：${astrolabe.earthlyBranchOfBodyPalace}`);

  L.push('');
  L.push('─ 十二宫 ─');
  for (const p of serializePalaces(astrolabe)) {
    const mark = p.宫位 === '命宫' ? '▶' : ' ';
    L.push(`${mark} ${p.宫位.padEnd(3, '　')} ${p.干支}  主星：${fmtStars(p.主星)}  辅星：${fmtStars(p.辅星)}`);
  }

  const sihua = collectSihua(astrolabe);
  L.push('');
  L.push(`─ 生年四化 ─ ${sihua.map((s) => `${s.星曜}化${s.化}`).join('  ')}`);

  const patterns = detectPatterns(astrolabe);
  if (patterns.length) {
    L.push('');
    L.push('─ 命盘格局 ─');
    for (const p of patterns) L.push(`  【${p.名称}·${p.等级}】${p.说明}`);
  }

  if (!opts.noDaxian) {
    const dx = analyzeDaxian(astrolabe, new Date());
    L.push('');
    L.push('─ 大限 ─');
    L.push(`  当前：${dx.当前大限.年龄段} ${dx.当前大限.落宫}（${dx.当前大限.干支}） 大限四化：${dx.当前大限.大限四化 || '—'}`);
    for (const r of dx.大限列表) L.push(`  ${r.年龄.padEnd(7, ' ')} ${r.宫位.padEnd(3, '　')} ${r.干支}  ${r.主星}`);
  }

  if (opts.year) {
    const ln = analyzeYear(astrolabe, opts.year);
    L.push('');
    L.push(`─ ${opts.year} 年流年 ─`);
    L.push(`  干支：${ln.干支}  虚岁：${ln.虚岁}  小限宫：${ln.小限宫}`);
    L.push(`  流年命宫：${ln.流年命宫}  流年四化：${ln.流年四化}`);
    L.push(`  流月：` + ln.流月.map((m) => `${m.月}月·${m.命宫}`).join('  '));
  }

  L.push('═'.repeat(46));
  L.push('提示：本盘由确定性算法生成，可逐项核对。解读仅供文化参考。');
  return L.join('\n');
}

// ------------------------------------------------------------
// 单宫
// ------------------------------------------------------------
function cmdPalace(args) {
  const chart = buildChart(args);
  const name = args._?.[0] || args.palace || '命宫';
  const p = chart.astrolabe.palace(name);
  if (!p) throw new Error('未找到宫位：' + name + '（可选：命宫/兄弟/夫妻/子女/财帛/疾厄/迁移/交友/官禄/田宅/福德/父母）');
  const sp = chart.astrolabe.surroundedPalaces(name);
  const out = [];
  out.push(`【${p.name}宫】${p.heavenlyStem}${p.earthlyBranch}`);
  out.push(`主星：${fmtStars((p.majorStars || []).map((s) => ({ 星曜: s.name, 亮度: s.brightness, 四化: s.mutagen })))}`);
  out.push(`辅星：${fmtStars((p.minorStars || []).map((s) => ({ 星曜: s.name, 四化: s.mutagen })))}`);
  out.push(`杂曜：${(p.adjectiveStars || []).map((s) => (typeof s === 'string' ? s : s.name)).join('、') || '无'}`);
  out.push(`大限：${p.decadal ? `${p.decadal.range[0]}-${p.decadal.range[1]}岁（${p.decadal.heavenlyStem}${p.decadal.earthlyBranch}）` : '—'}`);
  out.push('');
  out.push('─ 三方四正 ─');
  for (const [label, spx] of [['本宫', sp.target], ['对宫', sp.opposite], ['三合·财位', sp.wealth], ['三合·官位', sp.career]]) {
    out.push(`  ${label}·${spx.name}宫：${fmtStars((spx.majorStars || []).map((s) => ({ 星曜: s.name, 亮度: s.brightness, 四化: s.mutagen })))}`);
  }
  out.push('');
  out.push('解读要点：本宫看主体，对宫看外在拉力，三合两宫看资源与路径。');
  return { text: out.join('\n'), data: { palace: p.name, stars: p } };
}

// ------------------------------------------------------------
// 合盘
// ------------------------------------------------------------
function personSummary(astrolabe, gender) {
  const ming = astrolabe.palace('命宫');
  const fuqi = astrolabe.palace('夫妻');
  const fude = astrolabe.palace('福德');
  const guanlu = astrolabe.palace('官禄');
  const starNames = (p) => (p?.majorStars || []).map((s) => s.name).join('、') || '空宫（借对宫）';
  return {
    性别: gender,
    四柱: astrolabe.chineseDate,
    五行局: astrolabe.fiveElementsClass,
    命宫主星: starNames(ming),
    夫妻宫: { 干支: `${fuqi?.heavenlyStem}${fuqi?.earthlyBranch}`, 主星: starNames(fuqi) },
    福德宫: starNames(fude),
    官禄宫: starNames(guanlu),
    生年四化: collectSihua(astrolabe).map((s) => `${s.星曜}化${s.化}`).join(' ')
  };
}

function cmdHepan(args) {
  const c1 = buildChart({ solar: args.s1 || args.solar1, lunar: args.l1, time: args.t1 || args.time1, gender: args.g1 || args.gender1 || '男', leapmonth: args.leap1 });
  const c2 = buildChart({ solar: args.s2 || args.solar2, lunar: args.l2, time: args.t2 || args.time2, gender: args.g2 || args.gender2 || '女', leapmonth: args.leap2 });
  const s1 = personSummary(c1.astrolabe, c1.gender);
  const s2 = personSummary(c2.astrolabe, c2.gender);

  // 简单契合度指标（确定性，供 LLM 解读参考，不绝对化）
  const cluster = (names) => {
    const map = { 杀破狼: ['七杀','破军','贪狼'], 机月同梁: ['天机','太阴','天同','天梁'], 紫府: ['紫微','天府','武曲','天相'], 日月: ['太阳','太阴','巨门','天梁'] };
    for (const [k, v] of Object.entries(map)) if (names.some((n) => v.includes(n))) return k;
    return '其他';
  };
  const s1Ming = s1.命宫主星 === '空宫（借对宫）' ? [] : s1.命宫主星.split('、');
  const s2Ming = s2.命宫主星 === '空宫（借对宫）' ? [] : s2.命宫主星.split('、');
  const metrics = {
    命宫主星类型: { 甲: cluster(s1Ming), 乙: cluster(s2Ming) },
    同型互补提示: cluster(s1Ming) === cluster(s2Ming) ? '双方命宫星系同型：共鸣强但易同质化竞争，需分工' : '双方命宫星系异型：互补空间大，但节奏不同步需磨合',
    桃花星提示: {
      甲夫妻宫桃花: ['贪狼','廉贞','红鸾','天喜','天姚'].filter((n) => (c1.astrolabe.palace('夫妻')?.majorStars || []).map((s) => s.name).includes(n) || (c1.astrolabe.palace('夫妻')?.adjectiveStars || []).includes(n)),
      乙夫妻宫桃花: ['贪狼','廉贞','红鸾','天喜','天姚'].filter((n) => (c2.astrolabe.palace('夫妻')?.majorStars || []).map((s) => s.name).includes(n) || (c2.astrolabe.palace('夫妻')?.adjectiveStars || []).includes(n))
    }
  };

  const out = [];
  out.push('═'.repeat(46));
  out.push('  紫微斗数合盘 · ziwei-master');
  out.push('═'.repeat(46));
  out.push('【甲】' + JSON.stringify(s1, null, 2));
  out.push('');
  out.push('【乙】' + JSON.stringify(s2, null, 2));
  out.push('');
  out.push('─ 契合度指标（确定性计算，解读须谨慎不绝对化）─');
  out.push(JSON.stringify(metrics, null, 2));
  out.push('');
  out.push('合盘解读顺序见 references/hepan-guide.md：先各自感情模式 → 再互动模式 → 再冲突点 → 再经营建议。');
  return { text: out.join('\n'), data: { a: s1, b: s2, metrics } };
}

// ------------------------------------------------------------
// 主入口
// ------------------------------------------------------------
function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const args = parseArgs(rest);

  try {
    let result;
    switch (cmd) {
      case 'chart': {
        const chart = buildChart(args);
        const data = {
          基本信息: {
            公历: chart.astrolabe.solarDate, 农历: chart.astrolabe.lunarDate,
            四柱: chart.astrolabe.chineseDate, 时辰: chart.timeLabel, 时辰不详: chart.timeUnknown,
            性别: chart.gender, 生肖: chart.astrolabe.zodiac, 星座: chart.astrolabe.sign,
            五行局: chart.astrolabe.fiveElementsClass, 命主: chart.astrolabe.soul, 身主: chart.astrolabe.body,
            命宫地支: chart.astrolabe.earthlyBranchOfSoulPalace, 身宫地支: chart.astrolabe.earthlyBranchOfBodyPalace
          },
          十二宫: serializePalaces(chart.astrolabe),
          生年四化: collectSihua(chart.astrolabe),
          格局: detectPatterns(chart.astrolabe),
          大限: analyzeDaxian(chart.astrolabe, new Date()),
          流年: args.year ? analyzeYear(chart.astrolabe, parseInt(args.year), true) : analyzeYear(chart.astrolabe, new Date().getFullYear(), true)
        };
        result = args.json ? JSON.stringify(data, null, 2) : fmtChart(chart, { year: args.year ? parseInt(args.year) : null });
        break;
      }
      case 'palace':
        result = args.json ? JSON.stringify(cmdPalace(args).data, null, 2) : cmdPalace(args).text;
        break;
      case 'daxian': {
        const chart = buildChart(args);
        const dx = analyzeDaxian(chart.astrolabe, new Date());
        result = args.json ? JSON.stringify(dx, null, 2) : [
          `当前大限：${dx.当前大限.年龄段} ${dx.当前大限.落宫}（${dx.当前大限.干支}）四化：${dx.当前大限.大限四化 || '—'}`,
          '',
          ...dx.大限列表.map((r) => `  ${r.年龄.padEnd(7, ' ')} ${r.宫位.padEnd(3, '　')} ${r.干支}  ${r.主星}`)
        ].join('\n');
        break;
      }
      case 'liunian': {
        const chart = buildChart(args);
        const year = parseInt(args.year || new Date().getFullYear());
        const ln = analyzeYear(chart.astrolabe, year, args.months !== 'false');
        result = args.json ? JSON.stringify(ln, null, 2) : [
          `${year}年（${ln.干支}）虚岁 ${ln.虚岁}  小限宫：${ln.小限宫}`,
          `流年命宫：${ln.流年命宫}  流年四化：${ln.流年四化}`,
          `流曜：${ln.流曜.join('、') || '—'}`,
          '流月：' + ln.流月.map((m) => `${m.月}月·${m.命宫}${m.四化 ? '(' + m.四化 + ')' : ''}`).join('  ')
        ].join('\n');
        break;
      }
      case 'hepan':
        result = args.json ? JSON.stringify(cmdHepan(args).data, null, 2) : cmdHepan(args).text;
        break;
      default:
        result = [
          '紫微斗数排盘引擎 · ziwei-master v1.0',
          '',
          '用法:',
          '  node ziwei.js chart   --solar 1990-5-15 --time 14:30 --gender 男 [--year 2026] [--json]',
          '  node ziwei.js chart   --lunar 1990-4-21 --time 午时 --gender 女 [--leapmonth] [--json]',
          '  node ziwei.js palace  官禄 --solar 1990-5-15 --time 14:30 --gender 男',
          '  node ziwei.js daxian  --solar 1990-5-15 --time 14:30 --gender 男 [--json]',
          '  node ziwei.js liunian --solar 1990-5-15 --time 14:30 --gender 男 --year 2026',
          '  node ziwei.js hepan   --s1 1990-5-15 --t1 14:30 --g1 男 --s2 1992-8-20 --t2 09:00 --g2 女',
          '',
          '时间参数：HH:MM / 小时数 / 时辰名（子丑寅…亥） / 不详',
          '时辰映射：早子=0 … 亥=11，23 点为晚子=12（iztro 标准）'
        ].join('\n');
    }
    console.log(result);
  } catch (e) {
    console.error('错误：' + e.message);
    process.exit(1);
  }
}

main();

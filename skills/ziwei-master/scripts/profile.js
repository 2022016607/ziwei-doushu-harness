#!/usr/bin/env node
/**
 * 用户出生档案管理 · ziwei-master skill
 * 本地存储于 data/profiles/<id>.json，不上传任何远端。
 *
 * 用法：
 *   node profile.js save <id> --name 小明 --gender 男 --solar 1990-5-15 --time 14:30 [--leapmonth]
 *   node profile.js save <id> --name 小红 --gender 女 --lunar 1992-8-20 --time 申时
 *   node profile.js save <id> --time 不详            # 时辰缺失也要显式记录
 *   node profile.js show <id>
 *   node profile.js list
 *   node profile.js delete <id>
 */

const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'data', 'profiles');

function ensureDir() {
  fs.mkdirSync(DIR, { recursive: true });
}

function fileOf(id) {
  if (!/^[A-Za-z0-9_\-]{1,64}$/.test(id)) throw new Error('档案 ID 只允许字母数字下划线连字符');
  return path.join(DIR, id + '.json');
}

function parseArgs(argv) {
  const a = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2);
      const v = argv[i + 1];
      if (v !== undefined && !v.startsWith('--')) { a[k] = v; i++; }
      else a[k] = true;
    }
  }
  return a;
}

function save(id, opts) {
  ensureDir();
  const file = fileOf(id);
  let profile = {};
  if (fs.existsSync(file)) {
    profile = JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  profile.id = id;
  if (opts.name) profile.name = opts.name;
  if (opts.gender) {
    if (!['男', '女'].includes(opts.gender)) throw new Error('性别须为 男/女');
    profile.gender = opts.gender;
  }
  if (opts.solar) { profile.birthType = 'solar'; profile.birthDate = opts.solar; }
  if (opts.lunar) { profile.birthType = 'lunar'; profile.birthDate = opts.lunar; }
  if (opts.leapmonth) profile.leapMonth = true;
  if (opts.time !== undefined) profile.birthTime = String(opts.time);
  if (opts.note) profile.note = opts.note;
  profile.updatedAt = new Date().toISOString();
  if (!profile.createdAt) profile.createdAt = profile.updatedAt;

  // 完整性校验
  const missing = [];
  if (!profile.birthType) missing.push('出生日期(--solar 或 --lunar)');
  if (!profile.gender) missing.push('性别(--gender)');
  if (!profile.birthTime) missing.push('出生时辰(--time，可用"不详")');
  if (missing.length) {
    console.log(JSON.stringify({ status: 'incomplete', missing, tip: '档案已部分保存，排盘前请补齐缺失字段' }, null, 2));
  }
  fs.writeFileSync(file, JSON.stringify(profile, null, 2), 'utf8');
  console.log(JSON.stringify({ status: missing.length ? 'saved-incomplete' : 'saved', file, profile }, null, 2));
}

function show(id) {
  const file = fileOf(id);
  if (!fs.existsSync(file)) { console.log(JSON.stringify({ status: 'not-found', id }, null, 2)); return; }
  console.log(fs.readFileSync(file, 'utf8'));
}

function list() {
  ensureDir();
  const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.json'));
  if (!files.length) { console.log('（暂无档案）'); return; }
  for (const f of files) {
    const p = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
    const t = p.birthType === 'lunar' ? `农历${p.birthDate}${p.leapMonth ? '(闰)' : ''}` : `${p.birthDate}`;
    console.log(`${p.id}  ${p.name || '(无名)'}  ${p.gender || '?'}  ${t}  ${p.birthTime || '?'}  更新:${(p.updatedAt || '').slice(0, 10)}`);
  }
}

function del(id) {
  const file = fileOf(id);
  if (fs.existsSync(file)) { fs.unlinkSync(file); console.log(JSON.stringify({ status: 'deleted', id })); }
  else console.log(JSON.stringify({ status: 'not-found', id }));
}

const [cmd, id, ...rest] = process.argv.slice(2);
try {
  switch (cmd) {
    case 'save': save(id, parseArgs(rest)); break;
    case 'show': show(id); break;
    case 'list': list(); break;
    case 'delete': del(id); break;
    default:
      console.log('用法: node profile.js save|show|list|delete <id> [--name --gender --solar/--lunar --time --leapmonth --note]');
  }
} catch (e) {
  console.error('错误：' + e.message);
  process.exit(1);
}

// Checks every content file against SPEC.md section 4. Run: node tools/validate-content.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'content');
const BANNED = /\b(beer|wine|alcohol|drunk|drink(ing)? game|naked|nude|kiss|sex|sexy|crush|boyfriend|girlfriend|girlfriends|boyfriends|dating|date someone|touch|lick|vomit|pee|toilet paper|river|climb a tree|jump off)\b/i;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/, DAY = /^\d{4}-\d{2}-\d{2}$/;

export function validateAll(dir = DIR) {
  const errs = [];
  const err = (f, m) => errs.push(`${f}: ${m}`);
  const load = (f) => { try { return JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch (e) { err(f, `cannot read or parse (${e.message})`); return null; } };
  const uniq = (f, list, what = 'id') => {
    const seen = new Set();
    for (const x of list) { if (!x[what]) err(f, `item without ${what}`); else if (seen.has(x[what])) err(f, `duplicate ${what} ${x[what]}`); seen.add(x[what]); }
  };
  const text = (f, id, s, max = 280) => {
    if (typeof s !== 'string' || !s.trim()) err(f, `${id}: empty text`);
    else if (s.length > max) err(f, `${id}: text longer than ${max} characters`);
  };
  const hygiene = (f, id, s) => { if (BANNED.test(s)) err(f, `${id}: contains a word that is not suitable (${s.match(BANNED)[0]})`); };

  const camp = load('camp.json');
  if (camp) {
    for (const k of ['name', 'theme', 'church', 'start', 'end', 'teamCodeSeed']) if (!camp[k]) err('camp.json', `missing ${k}`);
    if (camp.tzOffsetMin !== 120) err('camp.json', 'tzOffsetMin must be 120');
    if (!Array.isArray(camp.teams) || camp.teams.length < 2) err('camp.json', 'need at least 2 teams'); else {
      uniq('camp.json', camp.teams);
      for (const t of camp.teams) { if (!/^#[0-9A-Fa-f]{6}$/.test(t.colour)) err('camp.json', `${t.id}: bad colour`); if (!t.symbol) err('camp.json', `${t.id}: needs a symbol`); }
    }
    if (!['off', 'gentle', 'locked'].includes(camp.sabbath?.mode)) err('camp.json', 'sabbath.mode must be off, gentle or locked');
    for (const v of camp.verses || []) if (!v.ref || !v.text) err('camp.json', 'verse needs ref and text');
  }

  const places = load('places.json'), placeIds = new Set();
  if (places) {
    uniq('places.json', places.places);
    for (const p of places.places) { placeIds.add(p.id); text('places.json', p.id, p.blurb); if (p.x !== null && !(p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)) err('places.json', `${p.id}: x and y must be 0 to 1 or null`); }
  }

  const sch = load('schedule.json');
  if (sch) {
    uniq('schedule.json', sch.items);
    let prev = '';
    for (const it of sch.items) {
      if (!DAY.test(it.day) || !TIME.test(it.start) || (it.end && !TIME.test(it.end))) err('schedule.json', `${it.id}: bad day or time`);
      if (camp && (it.day < camp.start || it.day > camp.end)) err('schedule.json', `${it.id}: outside camp dates`);
      if (it.end && it.end <= it.start) err('schedule.json', `${it.id}: end before start`);
      if (it.place && placeIds.size && !placeIds.has(it.place)) err('schedule.json', `${it.id}: unknown place ${it.place}`);
      const key = `${it.day} ${it.start}`;
      if (key < prev) err('schedule.json', `${it.id}: not in time order`);
      prev = key;
    }
  }

  const info = load('info.json');
  if (info) {
    uniq('info.json', info.meals); uniq('info.json', info.rules);
    for (const g of info.packing) uniq('info.json', g.items);
    if (!info.emergency?.say?.length) err('info.json', 'emergency card needs a "say this" script');
    for (const n of info.emergency?.numbers || []) if (!n.phone && !n.todo) err('info.json', `emergency number ${n.label} has no phone and is not marked todo`);
  }

  const ann = load('announcements.json');
  if (ann) { uniq('announcements.json', ann.items); for (const a of ann.items) if (!['urgent', 'info', 'fun'].includes(a.level)) err('announcements.json', `${a.id}: bad level`); }

  const td = load('truth-or-dare.json');
  if (td) {
    const levels = td.levels.map((l) => l.id);
    if (levels.join() !== 'chill,spicy,bold,wild') err('truth-or-dare.json', 'levels must be chill, spicy, bold, wild');
    uniq('truth-or-dare.json', td.cards);
    for (const c of td.cards) {
      if (!levels.includes(c.level)) err('truth-or-dare.json', `${c.id}: bad level`);
      if (!['truth', 'dare'].includes(c.type)) err('truth-or-dare.json', `${c.id}: bad type`);
      text('truth-or-dare.json', c.id, c.text, 200); hygiene('truth-or-dare.json', c.id, c.text);
    }
    for (const lv of levels) for (const ty of ['truth', 'dare']) if (!td.cards.some((c) => c.level === lv && c.type === ty)) err('truth-or-dare.json', `no ${ty} cards at ${lv}`);
  }

  const party = load('party.json');
  if (party) for (const [k, list] of Object.entries(party)) {
    uniq('party.json', list);
    for (const x of list) { for (const f of ['a', 'b', 'text', 'scaffold']) if (x[f] !== undefined) { text('party.json', x.id, x[f], 160); hygiene('party.json', x.id, x[f]); } }
    if (k === 'wyr') for (const x of list) if (!x.a || !x.b) err('party.json', `${x.id}: needs a and b`);
  }

  const words = load('words.json');
  if (words) { uniq('words.json', words.decks); for (const d of words.decks) { if (d.words.length < 10) err('words.json', `${d.id}: fewer than 10 words`); if (new Set(d.words).size !== d.words.length) err('words.json', `${d.id}: duplicate words`); } }

  const quiz = load('quiz.json');
  if (quiz) {
    uniq('quiz.json', quiz.questions);
    for (const q of quiz.questions) {
      if (![1, 2, 3].includes(q.tier)) err('quiz.json', `${q.id}: tier must be 1, 2 or 3`);
      if (!Array.isArray(q.options) || q.options.length < 2 || !Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) err('quiz.json', `${q.id}: bad options or answer`);
      if (new Set(q.options).size !== q.options.length) err('quiz.json', `${q.id}: duplicate options`);
      text('quiz.json', q.id, q.q, 200);
    }
  }

  const hunt = load('hunt.json');
  if (hunt) {
    uniq('hunt.json', hunt.stations); uniq('hunt.json', hunt.stations, 'codeword');
    for (const s of hunt.stations) { if (s.placeId && placeIds.size && !placeIds.has(s.placeId)) err('hunt.json', `${s.id}: unknown place ${s.placeId}`); if (!['easy', 'medium', 'hard'].includes(s.tier)) err('hunt.json', `${s.id}: bad tier`); if (s.placeId === 'riverside') err('hunt.json', `${s.id}: no hunt station at the riverside`); }
  }

  for (const f of ['missions.json', 'awards.json', 'prompts.json']) {
    const d = load(f);
    if (d) { uniq(f, d.items); for (const x of d.items) { text(f, x.id, x.text, 240); hygiene(f, x.id, x.text); } }
  }
  const pr = load('prompts.json');
  if (pr) for (const x of pr.items) if (!['fire', 'letter', 'meal', 'spark', 'team'].includes(x.kind)) err('prompts.json', `${x.id}: bad kind`);
  if (!load('rules.json')?.caps) err('rules.json', 'missing caps');

  for (const f of readdirSync(dir)) if (!f.endsWith('.json')) err(f, 'unexpected file in content folder');
  return errs;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const errs = validateAll();
  console.log(errs.length ? errs.join('\n') : 'content ok');
  process.exit(errs.length ? 1 : 0);
}

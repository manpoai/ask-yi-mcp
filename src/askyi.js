// The four Ask Yi tools as plain functions, with no MCP plumbing.
// Each returns { text, data } on success or throws an AskYiError with the
// message the user should see. Output matches https://askyi.app/api/mcp.

import { randomInt } from 'node:crypto';
import { hexagrams, getHexagram, reading, cast } from 'ask-yi-i-ching';
import { MANPO_NAMES } from './manpo-names.js';

export const ATTRIBUTION = Object.freeze({
  text: 'The Ask Yi I Ching, translated by manpo (CC BY 4.0)',
  url: 'https://askyi.app/i-ching-pdf/',
  license: 'https://creativecommons.org/licenses/by/4.0/',
});

const CREDIT = `Texts: ${ATTRIBUTION.text}`;
const SITE = 'https://askyi.app';

export class AskYiError extends Error {}

const hexagramUrl = (n) => `${SITE}/i-ching-hexagram-${n}/`;

/** The URL of the full reading on askyi.app, in the same form the online service gives. */
export function fullReadingUrl(values, question) {
  const params = new URLSearchParams({ method: 'manual', lines: values.join('') });
  const q = typeof question === 'string' ? question.trim() : '';
  if (q) params.set('q', q);
  params.set('utm_source', 'mcp');
  return `${SITE}/?${params.toString()}`;
}

// ---------- shaping hexagrams ----------

const trigram = (name, name_cn) => ({ name, name_cn });

function lineObject(l) {
  return { position: l.position, cn: l.text_zh, en: l.text };
}

function hexagramObject(h, { lines = h.lines, allLines = true } = {}) {
  const o = {
    number: h.number,
    name: h.name,
    name_manpo: MANPO_NAMES[h.number],
    name_cn: h.name_zh,
    name_pinyin: h.pinyin,
    symbol: h.symbol,
    upper_trigram: trigram(h.upper_trigram, h.upper_trigram_zh),
    lower_trigram: trigram(h.lower_trigram, h.lower_trigram_zh),
    judgment: { cn: h.judgment_zh, en: h.judgment },
    lines: lines.map(lineObject),
  };
  if (allLines && h.all_lines) o.all_lines = { cn: h.all_lines.text_zh, en: h.all_lines.text };
  o.url = hexagramUrl(h.number);
  o.attribution = { ...ATTRIBUTION };
  return o;
}

function summaryObject(h) {
  return {
    number: h.number,
    name: h.name,
    name_cn: h.name_zh,
    name_pinyin: h.pinyin,
    symbol: h.symbol,
    upper_trigram: trigram(h.upper_trigram, h.upper_trigram_zh),
    lower_trigram: trigram(h.lower_trigram, h.lower_trigram_zh),
    url: hexagramUrl(h.number),
  };
}

function resultingObject(h) {
  return {
    number: h.number,
    name: h.name,
    name_cn: h.name_zh,
    symbol: h.symbol,
    judgment: { cn: h.judgment_zh, en: h.judgment },
    url: hexagramUrl(h.number),
  };
}

const lineText = (l) => `Line ${l.position}\n${l.text_zh}\n${l.text}`;
const judgmentText = (h) => `Judgment\n${h.judgment_zh}\n${h.judgment}`;
const allLinesText = (h) => `All lines (${h.all_lines.label.toLowerCase()})\n${h.all_lines.text_zh}\n${h.all_lines.text}`;

// ---------- finding a hexagram by number or name ----------

const fold = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
// For exact name matches: letters only, so "Xiao Xu", "xiǎo xù" and "xiaoxu" are the same.
const normalize = (s) => fold(s).replace(/[^a-z]/g, '');
// For suggestions: letters and digits.
const normalizeLoose = (s) => fold(s).replace(/[^a-z0-9]/g, '');

const KEYS = hexagrams.map((h) => {
  const keys = [h.name, h.name.replace(/^the\s+/i, ''), MANPO_NAMES[h.number], h.pinyin].map(normalize);
  return { h, keys: [...new Set(keys.filter(Boolean))] };
});

function levenshtein(a, b) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

// Suggestions for a name that matched nothing: a key the query starts scores 0,
// otherwise edit distance relative to the query's length, capped at 1; ties go
// to the lower hexagram number.
const LOOSE_KEYS = hexagrams.map((h) => ({
  h,
  keys: [h.name, h.name.replace(/^the\s+/i, ''), MANPO_NAMES[h.number], h.pinyin].map(normalizeLoose).filter(Boolean),
}));

function closest(query) {
  const q = normalizeLoose(query);
  if (!q) return hexagrams.slice(0, 3);
  const score = (k) => (k.startsWith(q) ? 0 : Math.min(1, levenshtein(q, k) / q.length));
  return LOOSE_KEYS.map(({ h, keys }) => ({ h, d: Math.min(...keys.map(score)) }))
    .sort((a, b) => a.d - b.d || a.h.number - b.h.number)
    .slice(0, 3)
    .map((x) => x.h);
}

function noMatch(input) {
  const list = closest(typeof input === 'string' ? input : '')
    .map((h) => `${h.number}. ${h.name} (${h.name_zh})`)
    .join('; ');
  return new AskYiError(`No hexagram matches "${input}". Closest: ${list}. Use a number from 1 to 64 or a name.`);
}

export function findHexagram(input) {
  if (typeof input === 'number') {
    if (Number.isInteger(input) && input >= 1 && input <= 64) return getHexagram(input);
    throw noMatch(String(input));
  }
  const s = String(input ?? '').trim();
  const num = s.match(/^(?:hexagram\s*|#\s*)?(\d+)$/i);
  if (num) {
    const n = Number(num[1]);
    if (n >= 1 && n <= 64) return getHexagram(n);
    throw noMatch(String(input));
  }
  const byCn = hexagrams.find((h) => h.name_zh === s);
  if (byCn) return byCn;
  const q = normalize(s);
  if (q) {
    const hit = KEYS.find(({ keys }) => keys.includes(q));
    if (hit) return hit.h;
  }
  throw noMatch(String(input));
}

// ---------- tools ----------

export function listHexagrams() {
  const rows = hexagrams.map(
    (h) => `${h.symbol} ${h.number}. ${h.name} (${h.name_zh}, ${h.pinyin}) · ${h.upper_trigram} over ${h.lower_trigram}`,
  );
  return {
    text: `${rows.join('\n')}\n\n${CREDIT} · askyi.app`,
    data: { hexagrams: hexagrams.map(summaryObject) },
  };
}

const LINE_ERROR = 'line must be a number from 1 to 6 (or "all" for hexagrams 1 and 2).';

function parseLine(line, h) {
  if (line === undefined || line === null || line === '') return { mode: 'every' };
  if (typeof line === 'string' && line.trim().toLowerCase() === 'all') {
    if (!h.all_lines) throw new AskYiError(`"all" is only for hexagrams 1 and 2. Hexagram ${h.number} has lines 1 to 6.`);
    return { mode: 'all' };
  }
  let n = line;
  if (typeof line === 'string') n = /^\s*\d+\s*$/.test(line) ? Number(line) : NaN;
  if (!Number.isInteger(n) || n < 1 || n > 6) throw new AskYiError(LINE_ERROR);
  return { mode: 'one', position: n };
}

export function lookUpHexagram({ hexagram, line } = {}) {
  const h = findHexagram(hexagram);
  const sel = parseLine(line, h);

  let lines = h.lines;
  if (sel.mode === 'one') lines = [h.lines[sel.position - 1]];
  if (sel.mode === 'all') lines = [];
  const showAll = sel.mode !== 'one' && Boolean(h.all_lines);

  const parts = [
    `${h.symbol} Hexagram ${h.number}: ${h.name} (${h.name_zh})\nmanpo's name: ${MANPO_NAMES[h.number]} · Pinyin: ${h.pinyin}`,
    `Upper trigram: ${h.upper_trigram} (${h.upper_trigram_zh}) · Lower trigram: ${h.lower_trigram} (${h.lower_trigram_zh})`,
    judgmentText(h),
    ...lines.map(lineText),
  ];
  if (showAll) parts.push(allLinesText(h));
  parts.push(`Hexagram page: ${hexagramUrl(h.number)}`, `${CREDIT} · askyi.app`);

  return { text: parts.join('\n\n'), data: hexagramObject(h, { lines, allLines: showAll }) };
}

const LINES_ERROR =
  'lines must be six values, each 6, 7, 8 or 9, from the bottom up, such as [7, 8, 9, 9, 8, 7] or "789987".';

export function parseLines(lines) {
  let values;
  if (Array.isArray(lines)) {
    values = lines.map((v) => (typeof v === 'string' && v.trim() !== '' ? Number(v) : v));
  } else if (typeof lines === 'string' || typeof lines === 'number') {
    const s = String(lines).replace(/[\s,]/g, '');
    values = /^\d+$/.test(s) ? [...s].map(Number) : [];
  } else {
    values = [];
  }
  if (values.length !== 6 || values.some((v) => ![6, 7, 8, 9].includes(v))) throw new AskYiError(LINES_ERROR);
  return values;
}

function readingResult(values, question, method) {
  const r = reading(values);
  const p = r.primary;
  const changing = new Set(r.changing);
  const url = fullReadingUrl(values, question);

  const parts = [];
  const head = `Lines from the bottom up: ${values.join(', ')}`;
  if (method === 'coins') parts.push(`Cast with three coins. ${head}`);
  else if (method === 'yarrow') parts.push(`Cast with yarrow stalks. ${head}`);
  else parts.push(head);

  parts.push(
    `Primary hexagram\n${p.symbol} Hexagram ${p.number}: ${p.name} (${p.name_zh}) · manpo's name: ${MANPO_NAMES[p.number]}`,
    judgmentText(p),
  );
  if (r.changing.length) {
    parts.push(`Changing lines: ${r.changing.join(', ')}`, ...r.changingLines.map(lineText));
  } else {
    parts.push('No changing lines.');
  }
  if (r.resulting) {
    const q = r.resulting;
    parts.push(`Resulting hexagram\n${q.symbol} Hexagram ${q.number}: ${q.name} (${q.name_zh})`, judgmentText(q));
  }
  parts.push(
    `Other lines of hexagram ${p.number}`,
    p.lines.filter((l) => !changing.has(l.position)).map(lineText).join('\n\n'),
    `${CREDIT} · Full reading for your question: ${url}`,
  );

  const data = {};
  if (method) data.method = method;
  Object.assign(data, {
    lines: values,
    primary: hexagramObject(p),
    changing_lines: r.changing,
    changing_line_texts: r.changingLines.map(lineObject),
    resulting: r.resulting ? resultingObject(r.resulting) : null,
    full_reading_url: url,
    attribution: { ...ATTRIBUTION },
  });
  return { text: parts.join('\n\n'), data };
}

export function readLines({ lines, question } = {}) {
  return readingResult(parseLines(lines), question);
}

// Yarrow-stalk odds for each line: 6 = 1/16, 7 = 5/16, 8 = 7/16, 9 = 3/16.
const YARROW = [6, 7, 7, 7, 7, 7, 8, 8, 8, 8, 8, 8, 8, 9, 9, 9];

export function yarrowValues(random16 = () => randomInt(16)) {
  return Array.from({ length: 6 }, () => YARROW[random16()]);
}

// A number in [0, 1) from node:crypto, so coin casts are cryptographically random
// on every Node version (Node 18 has no global crypto by default).
const secureRandom = () => randomInt(2 ** 32) / 2 ** 32;

export function castHexagram({ method = 'coins', question } = {}) {
  const values = method === 'yarrow' ? yarrowValues() : cast(secureRandom).values;
  return readingResult(values, question, method);
}

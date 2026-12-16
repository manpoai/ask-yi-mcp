#!/usr/bin/env node
// Compare this package with the online service, call by call.
//
//   npm run compare:live                  a sample of ~150 calls (3–4 minutes)
//   npm run compare:live -- --full        every recorded case plus every line of every hexagram (~20 minutes)
//   npm run compare:live -- --full --record   also rewrite test/fixtures/live-*.json
//
// Needs network access to https://askyi.app/api/mcp. The package itself does not.
// The online service allows 60 requests a minute per IP, so calls are spaced out.

import { writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { connect, comparable, fixture } from '../test/helpers.js';

const LIVE = 'https://askyi.app/api/mcp';
const full = process.argv.includes('--full');
const record = process.argv.includes('--record');
if (record && !full) {
  console.error('--record needs --full');
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let last = 0;
async function throttled(fn) {
  for (let attempt = 0; ; attempt++) {
    const wait = last + 1100 - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    try {
      return await fn();
    } catch (err) {
      if (err?.code !== 429 || attempt >= 3) throw err;
      console.log('  rate limited; waiting a minute');
      await sleep(61000);
    }
  }
}

const live = new Client({ name: 'ask-yi-mcp-compare', version: '1.0.0' });
await throttled(() => live.connect(new StreamableHTTPClientTransport(new URL(LIVE))));
const local = await connect();

let failures = 0;
const report = (ok, label, detail) => {
  if (ok) return;
  failures++;
  console.log(`DIFF  ${label}`);
  if (detail) console.log(detail);
};

// 1. Server info and tool definitions
const liveInit = {
  protocolVersion: undefined,
  capabilities: live.getServerCapabilities(),
  serverInfo: live.getServerVersion(),
  instructions: live.getInstructions(),
};
report(isDeepStrictEqual(local.getServerCapabilities(), liveInit.capabilities), 'capabilities');
report(isDeepStrictEqual(local.getServerVersion(), liveInit.serverInfo), 'serverInfo',
  `  local ${JSON.stringify(local.getServerVersion())}\n  live  ${JSON.stringify(liveInit.serverInfo)}`);
report(local.getInstructions() === liveInit.instructions, 'instructions');
const liveTools = await throttled(() => live.listTools());
report(isDeepStrictEqual((await local.listTools()).tools, liveTools.tools), 'tools/list');

// 2. Calls: the recorded set, plus every line of every hexagram and fresh random readings
const recordedCalls = fixture('live-responses').map((c) => [c.tool, c.arguments]);
const calls = [];
const have = new Set();
const add = (c) => { const k = JSON.stringify(c); if (!have.has(k)) { have.add(k); calls.push(c); } };
const pick = (n) => 1 + Math.floor(Math.random() * n);
if (full) {
  recordedCalls.forEach(add);
  for (let n = 1; n <= 64; n++) for (let l = 1; l <= 6; l++) add(['get_hexagram', { hexagram: n, line: l }]);
} else {
  add(['list_hexagrams', {}]);
  for (let n = 1; n <= 64; n++) add(['get_hexagram', { hexagram: n }]);
  for (let i = 0; i < 30; i++) add(['get_hexagram', { hexagram: pick(64), line: pick(6) }]);
  // names, lines "all" and error cases from the recorded set
  recordedCalls.filter(([t, a]) => t === 'get_hexagram' && (typeof a.hexagram === 'string' || typeof a.line === 'string')).slice(0, 25).forEach(add);
  recordedCalls.filter(([t, a]) => t === 'read_lines' && typeof a.lines === 'string' && !/^[6-9]{6}$/.test(a.lines)).forEach(add);
}
for (let i = 0; i < (full ? 40 : 20); i++) {
  const v = Array.from({ length: 6 }, () => 6 + Math.floor(Math.random() * 4));
  add(['read_lines', { lines: v.join(''), question: `Random check ${i}` }]);
}

const recorded = [];
let exact = 0;
console.log(`Comparing ${calls.length} calls with ${LIVE} (about ${Math.ceil(calls.length * 1.1 / 60)} min)...`);
for (const [name, args] of calls) {
  const [a, b] = await Promise.all([
    local.callTool({ name, arguments: args }).then(comparable),
    throttled(() => live.callTool({ name, arguments: args })).then(comparable),
  ]);
  recorded.push({ tool: name, arguments: args, result: b });
  if (isDeepStrictEqual(a, b)) exact++;
  else report(false, `${name} ${JSON.stringify(args)}`,
    `  local ${JSON.stringify(a.content[0].text).slice(0, 240)}\n  live  ${JSON.stringify(b.content[0].text).slice(0, 240)}`);
}
console.log(`\n${exact} of ${calls.length} calls identical; ${failures} difference(s) in total.`);

// 3. Casts are random: compare structure only
const shape = (v) => v === null ? null : Array.isArray(v) ? (v.length ? [shape(v[0])] : []) :
  typeof v === 'object' ? Object.fromEntries(Object.keys(v).map((k) => [k, shape(v[k])])) : typeof v;
const liveCasts = [];
for (const method of ['coins', 'yarrow']) {
  for (let i = 0; i < 5; i++) {
    const r = comparable(await throttled(() => live.callTool({ name: 'cast_hexagram', arguments: { method, question: 'Structure check' } })));
    liveCasts.push({ tool: 'cast_hexagram', arguments: { method, question: 'Structure check' }, result: r });
  }
  const l = comparable(await local.callTool({ name: 'cast_hexagram', arguments: { method } }));
  const keys = (x) => Object.keys(x.structuredContent).join(',');
  report(keys(l) === keys(liveCasts.at(-1).result), `cast_hexagram ${method}: top-level keys`,
    `  local ${keys(l)}\n  live  ${keys(liveCasts.at(-1).result)}`);
  report(isDeepStrictEqual(shape(l.structuredContent.attribution), shape(liveCasts.at(-1).result.structuredContent.attribution)),
    `cast_hexagram ${method}: attribution`);
}

if (record) {
  const dir = new URL('../test/fixtures/', import.meta.url);
  writeFileSync(new URL('live-responses.json', dir), JSON.stringify(recorded));
  writeFileSync(new URL('live-casts.json', dir), JSON.stringify(liveCasts));
  writeFileSync(new URL('live-tools-list.json', dir), JSON.stringify(liveTools, null, 1));
  writeFileSync(new URL('live-initialize.json', dir), JSON.stringify({ ...liveInit, protocolVersion: '2025-06-18' }, null, 1));
  console.log('Fixtures rewritten in test/fixtures/.');
}

await Promise.all([local.close(), live.close()]);
process.exit(failures ? 1 : 0);

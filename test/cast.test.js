// cast_hexagram is random, so its answers are checked for shape against live
// casts, and for content against read_lines on the same six values.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { connect, fixture, comparable } from './helpers.js';
import { yarrowValues } from '../src/askyi.js';

let client;
before(async () => { client = await connect(); });
after(async () => { await client.close(); });

// The shape of a value: object keys (in order) and the types of leaves.
function shape(v) {
  if (v === null) return null;
  if (Array.isArray(v)) return v.length ? [shape(v[0])] : [];
  if (typeof v === 'object') return Object.fromEntries(Object.keys(v).map((k) => [k, shape(v[k])]));
  return typeof v;
}

const HEADER = { coins: 'Cast with three coins. ', yarrow: 'Cast with yarrow stalks. ' };

for (const method of ['coins', 'yarrow']) {
  test(`cast_hexagram (${method}): same structure as the online service, same texts as read_lines`, async () => {
    const live = fixture('live-casts').filter((c) => c.result.structuredContent.method === method);
    assert.ok(live.length > 0);
    // Live casts with and without changing lines, keyed by whether "resulting" is null.
    const liveShape = (hasResulting) => {
      const c = live.find((x) => (x.result.structuredContent.resulting !== null) === hasResulting) ?? live[0];
      const s = shape(c.result.structuredContent);
      return hasResulting ? s : { ...s, resulting: null };
    };

    for (let i = 0; i < 60; i++) {
      const question = i % 2 ? 'Where is this going?' : undefined;
      const args = { method, ...(question ? { question } : {}) };
      const r = comparable(await client.callTool({ name: 'cast_hexagram', arguments: args }));
      const sc = r.structuredContent;
      assert.equal(sc.method, method);
      assert.equal(sc.lines.length, 6);
      assert.ok(sc.lines.every((v) => [6, 7, 8, 9].includes(v)));

      const changing = sc.resulting !== null;
      const expected = liveShape(changing);
      const got = shape(sc);
      // Hexagrams 1 and 2 also carry all_lines (用九 / 用六), as they do online.
      assert.equal('all_lines' in sc.primary, sc.primary.number <= 2);
      delete got.primary.all_lines;
      delete expected.primary.all_lines;
      // Arrays that are empty in one cast and full in another differ only in length.
      if (!sc.changing_lines.length) { expected.changing_lines = []; expected.changing_line_texts = []; }
      assert.deepEqual(got, expected);

      const read = comparable(await client.callTool({ name: 'read_lines', arguments: { lines: sc.lines, ...(question ? { question } : {}) } }));
      assert.equal(r.content[0].text, HEADER[method] + read.content[0].text);
      const { method: _m, ...rest } = sc;
      assert.deepEqual(rest, read.structuredContent);
    }
  });
}

test('coins: every value 6–9 turns up; yarrow follows 1/16, 5/16, 7/16, 3/16', async () => {
  const seen = new Set();
  for (let i = 0; i < 40; i++) {
    const r = await client.callTool({ name: 'cast_hexagram', arguments: {} });
    r.structuredContent.lines.forEach((v) => seen.add(v));
  }
  assert.deepEqual([...seen].sort(), [6, 7, 8, 9]);

  const counts = { 6: 0, 7: 0, 8: 0, 9: 0 };
  const N = 16000 * 6;
  for (let i = 0; i < N / 6; i++) yarrowValues().forEach((v) => counts[v]++);
  const expected = { 6: 1 / 16, 7: 5 / 16, 8: 7 / 16, 9: 3 / 16 };
  for (const v of [6, 7, 8, 9]) assert.ok(Math.abs(counts[v] / N - expected[v]) < 0.01, `value ${v}: ${counts[v] / N}`);
});

test('invalid method is rejected the same way as online', async () => {
  const live = fixture('live-responses').find((c) => c.tool === 'cast_hexagram' && c.arguments.method === 'dice');
  const r = comparable(await client.callTool({ name: 'cast_hexagram', arguments: { method: 'dice' } }));
  assert.deepEqual(r, live.result);
});

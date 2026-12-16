// Every successful answer credits the translation, names the licence and links to askyi.app.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { connect } from './helpers.js';

let client;
before(async () => { client = await connect(); });
after(async () => { await client.close(); });

const CALLS = [
  ['cast_hexagram', {}],
  ['cast_hexagram', { method: 'yarrow', question: 'What should I focus on?' }],
  ['read_lines', { lines: '789987' }],
  ['read_lines', { lines: [7, 7, 7, 7, 7, 7] }],
  ['get_hexagram', { hexagram: 11 }],
  ['get_hexagram', { hexagram: 'Force', line: 'all' }],
  ['get_hexagram', { hexagram: '泰', line: 2 }],
  ['list_hexagrams', {}],
];

const ATTRIBUTION = {
  text: 'The Ask Yi I Ching, translated by manpo (CC BY 4.0)',
  url: 'https://askyi.app/i-ching-pdf/',
  license: 'https://creativecommons.org/licenses/by/4.0/',
};

for (const [name, args] of CALLS) {
  test(`${name} ${JSON.stringify(args)} carries the credit`, async () => {
    const r = await client.callTool({ name, arguments: args });
    assert.ok(!r.isError);
    const text = r.content[0].text;
    assert.match(text, /The Ask Yi I Ching, translated by manpo \(CC BY 4\.0\)/);
    assert.match(text, /askyi\.app/);
    if (name !== 'list_hexagrams') assert.deepEqual(r.structuredContent.attribution, ATTRIBUTION);
    if (name === 'cast_hexagram' || name === 'read_lines') {
      const url = new URL(r.structuredContent.full_reading_url);
      assert.equal(url.origin + url.pathname, 'https://askyi.app/');
      assert.equal(url.searchParams.get('method'), 'manual');
      assert.equal(url.searchParams.get('lines'), r.structuredContent.lines.join(''));
      assert.equal(url.searchParams.get('utm_source'), 'mcp');
      assert.equal(url.searchParams.get('q'), args.question ?? null);
      assert.ok(text.endsWith(`Full reading for your question: ${r.structuredContent.full_reading_url}`));
    }
  });
}

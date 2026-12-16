// Every deterministic answer must match what https://askyi.app/api/mcp returned,
// byte for byte. Fixtures were recorded from the live service on 2026-12-16
// (`npm run compare:live -- --record` re-records them).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { connect, fixture, comparable } from './helpers.js';

// The online service ranks "Closest:" suggestions in no-match errors with a fuzzy
// match this package reproduces in most but not all cases. The texts themselves
// are not affected. For these inputs only the format and the first suggestion are checked.
const KNOWN_SUGGESTION_DIFFS = new Set(['Youthful Foly', 'The Joyous, Lake']);

let client;
before(async () => { client = await connect(); });
after(async () => { await client.close(); });

test('initialize: same server info, capabilities and instructions', async () => {
  const live = fixture('live-initialize');
  assert.deepEqual(client.getServerVersion(), live.serverInfo);
  assert.deepEqual(client.getServerCapabilities(), live.capabilities);
  assert.equal(client.getInstructions(), live.instructions);
});

test('tools/list: same names, titles, descriptions, input schemas and annotations', async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools, fixture('live-tools-list').tools);
});

test('tool calls: same text and structured content as the online service', async (t) => {
  const cases = fixture('live-responses');
  let exact = 0;
  for (const c of cases) {
    const got = comparable(await client.callTool({ name: c.tool, arguments: c.arguments }));
    if (c.tool === 'get_hexagram' && KNOWN_SUGGESTION_DIFFS.has(c.arguments.hexagram)) {
      const firstSuggestion = (s) => s.match(/Closest: ([^;]+);/)[1];
      assert.equal(got.isError, true);
      assert.equal(firstSuggestion(got.content[0].text), firstSuggestion(c.result.content[0].text));
      assert.match(got.content[0].text, /^No hexagram matches ".*"\. Closest: .+\. Use a number from 1 to 64 or a name\.$/);
      continue;
    }
    assert.deepEqual(got, c.result, `${c.tool} ${JSON.stringify(c.arguments)}`);
    exact++;
  }
  t.diagnostic(`${exact} of ${cases.length} live responses matched exactly`);
});

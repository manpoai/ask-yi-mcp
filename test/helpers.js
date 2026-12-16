import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

export const root = fileURLToPath(new URL('..', import.meta.url));

export const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));

/** Start the packaged server (`node src/index.js`) over stdio, the way an MCP client does. */
export async function connect() {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['src/index.js'],
    cwd: root,
    stderr: 'ignore',
  });
  const client = new Client({ name: 'ask-yi-mcp-test', version: '1.0.0' });
  await client.connect(transport);
  return client;
}

/** Only the parts of a tool result the online service also returns. */
export function comparable(result) {
  const out = { content: result.content };
  if (result.structuredContent !== undefined) out.structuredContent = result.structuredContent;
  if (result.isError) out.isError = true;
  return out;
}

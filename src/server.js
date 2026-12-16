// MCP server definition for Ask Yi. The tools, their schemas and the server
// instructions are the same as the online service at https://askyi.app/api/mcp.

import { createRequire } from 'node:module';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { AskYiError, castHexagram, listHexagrams, lookUpHexagram, readLines } from './askyi.js';

const { version } = createRequire(import.meta.url)('../package.json');

export const INSTRUCTIONS =
  'Ask Yi casts I Ching hexagrams and returns the texts of The Ask Yi I Ching, translated from the Chinese by manpo (CC BY 4.0). ' +
  'Use cast_hexagram when the user wants a reading and has no hexagram yet; use read_lines when they already cast their own lines; ' +
  'use get_hexagram to look up a hexagram or a line. ' +
  'When you quote the texts, credit "The Ask Yi I Ching, translated by manpo" and link to askyi.app. ' +
  "For a full reading written for the user's question, give them the full_reading_url.";

const question = z
  .string()
  .max(2000)
  .optional()
  .describe("The user's question, if they gave one. Used only to fill in the full_reading_url link; never stored.");

const readOnly = (idempotentHint) => ({
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint,
  openWorldHint: false,
});

function run(fn) {
  return async (args) => {
    try {
      const { text, data } = fn(args ?? {});
      return { content: [{ type: 'text', text }], structuredContent: data };
    } catch (err) {
      if (!(err instanceof AskYiError)) throw err;
      return { content: [{ type: 'text', text: err.message }], isError: true };
    }
  };
}

export function createServer() {
  const server = new McpServer(
    { name: 'ask-yi', title: 'Ask Yi', version, websiteUrl: 'https://askyi.app/mcp/' },
    { capabilities: { tools: { listChanged: true } }, instructions: INSTRUCTIONS },
  );

  server.registerTool(
    'cast_hexagram',
    {
      title: 'Cast a hexagram',
      description:
        'Cast an I Ching hexagram with three coins or yarrow stalks and return the primary hexagram, any changing lines and the resulting hexagram, with their texts in Chinese and English.',
      inputSchema: {
        method: z
          .enum(['coins', 'yarrow'])
          .default('coins')
          .describe('coins (three coins, the default) or yarrow (yarrow stalks)'),
        question,
      },
      annotations: readOnly(false),
    },
    run(castHexagram),
  );

  server.registerTool(
    'read_lines',
    {
      title: 'Read a cast',
      description:
        'Read a hexagram the user cast themselves. Takes six line values from the bottom up and returns the primary hexagram, changing lines and resulting hexagram with their texts.',
      inputSchema: {
        lines: z
          .union([z.array(z.union([z.number(), z.string()])), z.string(), z.number()])
          .describe(
            'Six line values, each 6, 7, 8 or 9, from the bottom line up: a list such as [7, 8, 9, 9, 8, 7] or a string such as "789987".',
          ),
        question,
      },
      annotations: readOnly(true),
    },
    run(readLines),
  );

  server.registerTool(
    'get_hexagram',
    {
      title: 'Look up a hexagram',
      description:
        'Look up one of the 64 I Ching hexagrams by number or name and return its judgment and line texts in Chinese and English.',
      inputSchema: {
        hexagram: z
          .union([z.number(), z.string()])
          .describe('1–64, or a name: The Creative, Force, Qian, qián or 乾. Not case-sensitive.'),
        line: z
          .union([z.number(), z.string()])
          .optional()
          .describe('A single line, 1–6 from the bottom. For hexagrams 1 and 2, "all" returns the text for all nines or all sixes.'),
      },
      annotations: readOnly(true),
    },
    run(lookUpHexagram),
  );

  server.registerTool(
    'list_hexagrams',
    {
      title: 'List the 64 hexagrams',
      description: 'List all 64 I Ching hexagrams with their numbers, names, symbols and trigrams.',
      annotations: readOnly(true),
    },
    run(listHexagrams),
  );

  return server;
}

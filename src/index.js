#!/usr/bin/env node
// ask-yi-mcp: run the Ask Yi MCP server over stdio. Works offline.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from './server.js';

const server = createServer();
await server.connect(new StdioServerTransport());
process.stderr.write('ask-yi-mcp running on stdio\n');

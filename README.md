# ask-yi-mcp

[![ask-yi-mcp MCP server](https://glama.ai/mcp/servers/manpoai/ask-yi-mcp/badges/score.svg)](https://glama.ai/mcp/servers/manpoai/ask-yi-mcp)

Cast I Ching hexagrams and quote The Ask Yi I Ching, manpo's Chinese–English translation, from any MCP client.

A local [Model Context Protocol](https://modelcontextprotocol.io) server that runs over stdio with `npx -y ask-yi-mcp`. It works offline: the texts ship with it. Its tools, inputs and answers are the same as the hosted Ask Yi service at `https://askyi.app/api/mcp`.

## Tools

| Tool | What it does | Parameters |
| --- | --- | --- |
| `cast_hexagram` | Casts a hexagram and returns the primary hexagram, any changing lines and the resulting hexagram, with their texts in Chinese and English, plus a link to a full reading on askyi.app. | `method` (optional): `coins` (default) or `yarrow`. `question` (optional): the user's question, used only to fill in the reading link. |
| `read_lines` | Reads a hexagram the user cast themselves. | `lines` (required): six values from the bottom up, each 6, 7, 8 or 9, as a list `[7, 8, 9, 9, 8, 7]` or a string `"789987"`. `question` (optional), as above. |
| `get_hexagram` | Looks up one of the 64 hexagrams: judgment and line texts in Chinese and English. | `hexagram` (required): 1–64, or a name such as `The Creative`, `Force`, `Qian`, `qián` or `乾`. `line` (optional): 1–6, or `all` for the extra text of hexagrams 1 and 2. |
| `list_hexagrams` | Lists all 64 hexagrams with numbers, names, symbols and trigrams. | none |

Every answer carries the credit "The Ask Yi I Ching, translated by manpo (CC BY 4.0)" with a link to askyi.app, as text and as `structuredContent`. Nothing is stored or sent anywhere; the question only goes into the `full_reading_url` link.

## Install

Needs Node.js 18 or later.

### Claude Desktop

Add this to `claude_desktop_config.json` (Settings → Developer → Edit Config), then restart Claude Desktop:

```json
{
  "mcpServers": {
    "ask-yi": {
      "command": "npx",
      "args": ["-y", "ask-yi-mcp"]
    }
  }
}
```

### Cursor

Add this to `~/.cursor/mcp.json` (all projects) or `.cursor/mcp.json` (one project):

```json
{
  "mcpServers": {
    "ask-yi": {
      "command": "npx",
      "args": ["-y", "ask-yi-mcp"]
    }
  }
}
```

### VS Code

Add this to `.vscode/mcp.json` in your workspace, or run **MCP: Open User Configuration** to add it for every workspace:

```json
{
  "servers": {
    "ask-yi": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "ask-yi-mcp"]
    }
  }
}
```

Other clients that run stdio servers take the same command: `npx -y ask-yi-mcp`.

## Use it without installing

Connect your client to the hosted server instead:

```
https://askyi.app/api/mcp
```

It is free, read-only and needs no account. Setup for each client is at [askyi.app/mcp](https://askyi.app/mcp/).

## Examples

| Ask | Tool it calls |
| --- | --- |
| "Cast an I Ching hexagram for me. Should I take the new job?" | `cast_hexagram` |
| "I tossed coins and got 7, 8, 9, 9, 8, 7 from the bottom line up. What does it say?" | `read_lines` |
| "What does the third line of the Creative say, in Chinese and English?" | `get_hexagram` |
| "Which hexagrams have Water over Heaven or Heaven over Water?" | `list_hexagrams` |

## Text and license

The texts are **The Ask Yi I Ching, translated by manpo**, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). You may use them for anything, including commercially, as long as you credit them, for example: "The Ask Yi I Ching, translated by manpo (askyi.app)". Read the whole translation online or as a PDF at [askyi.app/i-ching-pdf](https://askyi.app/i-ching-pdf/).

The texts come from the data package [`ask-yi-i-ching`](https://www.npmjs.com/package/ask-yi-i-ching); this repository holds no copy of its own.

The code in this repository is [MIT](LICENSE).

## Links

- Ask Yi: [askyi.app](https://askyi.app)
- Hosted MCP server and setup: [askyi.app/mcp](https://askyi.app/mcp/)
- Official MCP Registry: `app.askyi/ask-yi` ([registry entry](https://registry.modelcontextprotocol.io/v0/servers?search=app.askyi/ask-yi))
- Glama: this server at [glama.ai/mcp/servers/manpoai/ask-yi-mcp](https://glama.ai/mcp/servers/manpoai/ask-yi-mcp); the hosted server at [glama.ai/mcp/connectors/app.askyi/ask-yi](https://glama.ai/mcp/connectors/app.askyi/ask-yi)
- Data package: [`ask-yi-i-ching`](https://www.npmjs.com/package/ask-yi-i-ching) on npm, source at [github.com/manpoai/ask-yi-i-ching](https://github.com/manpoai/ask-yi-i-ching)

## Development

```sh
npm install
npm test                 # runs the server over stdio and checks it against answers recorded from askyi.app
npm run compare:live     # compares with the hosted server now (needs network; --full for every line)
npm run inspect          # opens MCP Inspector on the local server
```

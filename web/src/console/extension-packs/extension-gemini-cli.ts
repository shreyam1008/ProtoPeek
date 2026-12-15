import type { ExtensionPack } from '../extension-pack';

const extension = {
  tool: 'Gemini CLI',
  download: 'https://geminicli.com/docs/get-started/installation/',
  guide: 'https://geminicli.com/docs/tools/mcp-server/',
  setup: 'Install Gemini CLI with Node.js 20+ and sign in.',
  afterSetup: 'Pair locally, then merge the mcpServers snippet into settings.json.',
  notes: ['Check folder trust before connecting.'],
  client: 'gemini-cli',
} satisfies ExtensionPack;

export default extension;

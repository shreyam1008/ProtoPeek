import type { ExtensionPack } from '../extension-pack';

const extension = {
  tool: 'OpenCode',
  download: 'https://opencode.ai/docs/',
  guide: 'https://opencode.ai/docs/mcp-servers/',
  setup: 'Install OpenCode and configure a provider.',
  afterSetup: 'Pair locally, then merge the MCP snippet into your configuration.',
  notes: ['WSL uses different paths and networking than Windows.'],
  client: 'opencode',
} satisfies ExtensionPack;

export default extension;

import type { ExtensionPack } from '../extension-pack';

const extension = {
  tool: 'Claude Code CLI',
  download: 'https://code.claude.com/docs/en/setup',
  guide: 'https://code.claude.com/docs/en/mcp',
  setup: 'Install Claude Code and sign in. On Windows choose native or WSL.',
  afterSetup: 'Pair locally, then merge the mcpServers snippet into your settings.',
  notes: ['Approve ProtoPeek in your trusted project.'],
  client: 'claude-code',
} satisfies ExtensionPack;

export default extension;

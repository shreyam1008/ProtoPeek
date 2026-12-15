import type { ExtensionPack } from '../extension-pack';

const extension = {
  tool: 'Codex CLI',
  download: 'https://learn.chatgpt.com/docs/codex/cli',
  guide: 'https://learn.chatgpt.com/docs/extend/mcp',
  setup: 'Install Codex CLI and sign in.',
  afterSetup: 'Pair locally, then merge the TOML snippet into your configuration.',
  notes: ['Use the pairing file path. Keep its token out of chat.'],
  client: 'codex',
} satisfies ExtensionPack;

export default extension;

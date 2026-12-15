import type { ExtensionPack } from '../extension-pack';

const extension = {
  tool: 'ChatGPT web (external)',
  download: 'https://chatgpt.com/',
  guide: 'https://help.openai.com/en/articles/11487775-connected-apps-in-chatgpt',
  setup: 'Open ChatGPT in your browser.',
  afterSetup: 'Copy the prompt. Review any evidence before sharing.',
  notes: ['Web chat has no local connection. For stdio, set up Codex CLI.'],
  commands: [
    {
      label: 'Companion prompt — no service data',
      text: 'Help me plan a local service check with ProtoPeek. Ask which protocol and evidence I need. Do not assume access to my computer or run any action.',
    },
  ],
} satisfies ExtensionPack;

export default extension;

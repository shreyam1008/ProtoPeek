import type { ExtensionPack } from '../extension-pack';

const extension = {
  tool: 'ollama CLI',
  download: 'https://ollama.com/download',
  guide: 'https://docs.ollama.com/api/introduction',
  setup: 'Install Ollama. Check available memory before adding models.',
  afterSetup: 'Start Ollama and list models. Downloads are separate.',
  notes: ['Keep the model port private. Ollama streams JSON rather than SSE.'],
  endpoint: {
    url: 'http://127.0.0.1:11434/api/tags',
    notice: 'Check the local server and authentication.',
  },
} satisfies ExtensionPack;

export default extension;

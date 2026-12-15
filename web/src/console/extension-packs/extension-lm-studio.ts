import type { ExtensionPack } from '../extension-pack';

const extension = {
  client: 'lm-studio',
  tool: 'lms CLI',
  download: 'https://lmstudio.ai/download',
  guide: 'https://lmstudio.ai/docs/developer/openai-compat',
  setup: {
    windows: 'Install LM Studio for your CPU/GPU.',
    darwin: 'Use an Apple Silicon Mac.',
    linux: 'Install the supported Linux build.',
  },
  afterSetup: 'Start the server in LM Studio and load models there.',
  notes: ['Finding the CLI does not check the server. Keep its port private.'],
  endpoint: {
    url: 'http://127.0.0.1:1234/v1/models',
    notice: 'Confirm the port and authentication before sending.',
  },
} satisfies ExtensionPack;

export default extension;

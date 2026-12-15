import type { ExtensionPack } from '../extension-pack';

const extension = {
  tool: 'ngrok',
  download: 'https://ngrok.com/download',
  guide: 'https://ngrok.com/docs/getting-started/',
  setup: 'Install ngrok and sign in.',
  afterSetup: 'Check audience and authentication before publishing.',
  notes: [
    'This command creates a public endpoint. Keep admin and model ports private and tokens in ngrok.',
  ],
  commands: [
    {
      label: 'Example: publish your chosen HTTP service',
      text: 'ngrok http http://127.0.0.1:8080',
    },
  ],
} satisfies ExtensionPack;

export default extension;

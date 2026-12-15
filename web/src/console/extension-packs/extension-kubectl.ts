import type { ExtensionPack } from '../extension-pack';

const extension = {
  tool: 'kubectl',
  download: 'https://kubernetes.io/docs/tasks/tools/',
  guide: 'https://kubernetes.io/docs/reference/kubectl/generated/kubectl_port-forward/',
  setup: 'Get kubectl above or use a compatible version on PATH. Choose your cluster context.',
  afterSetup: 'Select the namespace and replace service/example with your service.',
  notes: ['Stop the local forward when finished.'],
  commands: [
    {
      label: 'Check the managed client version',
      text: 'pp extensions run kubectl version --client',
    },
    {
      label: 'Example: loopback-only service forward',
      text: 'pp extensions run kubectl port-forward --address 127.0.0.1 service/example 8080:80',
    },
  ],
  endpoint: {
    url: 'http://127.0.0.1:8080/',
    notice: 'Verify the service and local port before sending.',
  },
} satisfies ExtensionPack;

export default extension;

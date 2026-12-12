import product from '../../../product.json';
import { searchGuides } from './guide-search';

type WebMCPTool = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (input?: Record<string, unknown>) => unknown;
};

type WebMCPContext = {
  registerTool?: (tool: WebMCPTool) => Promise<void> | void;
  provideContext?: (context: { tools: WebMCPTool[] }) => Promise<void> | void;
};

declare global {
  interface Document {
    modelContext?: WebMCPContext;
  }

  interface Navigator {
    modelContext?: WebMCPContext;
  }
}

const publicResources = {
  docs: '/docs/',
  markdownGuides: '/markdown/docs.md',
  install: '/install/',
  aiAgents: '/ai-agents/',
  llms: '/llms.txt',
  skills: '/.well-known/agent-skills/index.json',
  apiCatalog: '/.well-known/api-catalog',
  openapi: '/openapi.json',
};

export async function registerWebMCP() {
  const context = document.modelContext ?? navigator.modelContext;
  if (!context?.registerTool && !context?.provideContext) return;
  const { version, url } = product.latestRelease;
  const tools: WebMCPTool[] = [
    {
      name: 'get_protopeek_release',
      description: 'Return the current stable ProtoPeek release and its GitHub release URL.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      execute: () => ({ version, url }),
    },
    {
      name: 'open_protopeek_resource',
      description: 'Open a public ProtoPeek guide or machine-readable discovery resource.',
      inputSchema: {
        type: 'object',
        properties: { resource: { type: 'string', enum: Object.keys(publicResources) } },
        required: ['resource'],
        additionalProperties: false,
      },
      execute: ({ resource } = {}) => {
        const path =
          typeof resource === 'string' && Object.hasOwn(publicResources, resource)
            ? publicResources[resource as keyof typeof publicResources]
            : publicResources.docs;
        const resourceUrl = new URL(path, window.location.origin).href;
        window.open(resourceUrl, '_blank', 'noopener,noreferrer');
        return { url: resourceUrl };
      },
    },
    {
      name: 'search_protopeek_guides',
      description:
        'Find public ProtoPeek task guides by tool or workflow. Returns up to six links without opening a tab.',
      inputSchema: {
        type: 'object',
        properties: { query: { type: 'string', minLength: 1, maxLength: 160 } },
        required: ['query'],
        additionalProperties: false,
      },
      execute: ({ query } = {}) => {
        const list = document.querySelector<HTMLElement>('#guide-results ul');
        if (!list || typeof query !== 'string' || query.length > 160) return { guides: [] };
        const matches = searchGuides(list, query) ?? [];
        return {
          guides: matches.slice(0, 6).map(({ title, description, path }) => ({
            title,
            description,
            url: new URL(path, window.location.origin).href,
          })),
        };
      },
    },
  ];
  if (context.registerTool) {
    await Promise.allSettled(tools.map(async (tool) => context.registerTool?.(tool)));
  } else {
    try {
      await context.provideContext?.({ tools });
    } catch {
      // An unavailable experimental API must not interrupt the site.
    }
  }
}

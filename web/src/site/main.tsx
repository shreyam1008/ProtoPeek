import './protopeek.css';
import { enhanceSite } from './enhance-site';
import { registerWebMCP } from './webmcp';

void registerWebMCP();

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('ProtoPeek site root element not found.');
}

// Production ships the prerendered document. Only the Vite dev server starts
// with an empty root and needs React to render the same markup.
if (import.meta.env.DEV && !rootElement.firstElementChild) {
  const [{ createRoot }, { App }] = await Promise.all([
    import('react-dom/client'),
    import('./App'),
  ]);
  createRoot(rootElement).render(<App />);
} else {
  enhanceSite(rootElement);
}

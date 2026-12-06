import { StrictMode } from 'react';
import { hydrateRoot } from 'react-dom/client';

import './protopeek.css';

import { App } from './App';
import { registerWebMCP } from './webmcp';

// Register before hydration so browser agents can discover the read-only tools
// during the initial page-load pass.
void registerWebMCP();

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('ProtoPeek site root element not found.');
}

hydrateRoot(
  rootElement,
  <StrictMode>
    <App />
  </StrictMode>
);

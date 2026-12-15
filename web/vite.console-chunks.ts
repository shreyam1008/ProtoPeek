const pathSeparatorPattern = /\\/g;
// These are the small icon modules Rollup otherwise repeats as one request per shared icon.
// Feature-only icons are deliberately absent so their route chunks remain self-contained and lazy.
const sharedLucideIcons = new Set([
  'activity',
  'arrow-right',
  'braces',
  'check',
  'circle-check',
  'clock-3',
  'copy',
  'earth',
  'file-braces-corner',
  'folder-open',
  'gauge',
  'history',
  'key-round',
  'lock-keyhole',
  'map',
  'play',
  'plus',
  'refresh-cw',
  'route',
  'save',
  'send',
  'server',
  'shield-check',
  'square',
  'trash-2',
  'triangle-alert',
  'upload',
]);

// Shared only by lazy workspaces. Keep these out of startup and avoid separate
// module requests for each Files action (download, retry, warnings, removal).
const workspaceIcons = new Set([
  'arrow-down-to-line',
  'box',
  'pin',
  'radio',
  'rotate-ccw',
  'terminal',
  'trash',
  'triangle-exclamation-point',
]);

function normalizeModuleID(moduleID: string) {
  return moduleID.replace(pathSeparatorPattern, '/');
}

// Let route-only Store versions follow their consumers. The router's actual
// Store dependency joins core through its imports, without hoisting Table's Store.
const routerPackagePattern = /\/node_modules\/@tanstack\/(?:history|react-router|router-core)\//;

function iconName(moduleID: string) {
  const id = normalizeModuleID(moduleID);
  return id.match(/\/node_modules\/lucide-react\/dist\/esm\/icons\/([^/]+)\.m?js$/)?.[1] ?? '';
}

export function isSharedLucideIconModule(moduleID: string) {
  return sharedLucideIcons.has(iconName(moduleID));
}

export function isWorkspaceIconModule(moduleID: string) {
  return workspaceIcons.has(iconName(moduleID));
}

const eagerlyLoadedChunkPattern = /(?:^|\/)(?:console-core|rolldown-runtime)-[^/]+\.js$/;

export function consolePreloadDependencies(
  _filename: string,
  dependencies: string[],
  context: { hostType: 'html' | 'js' }
) {
  if (context.hostType === 'html') return dependencies;
  return dependencies.filter((dependency) => !eagerlyLoadedChunkPattern.test(dependency));
}

/**
 * Keep the console's already-eager framework/runtime modules in one stable cache unit.
 * Route-only code, including TanStack's navigation blocker, must remain lazy.
 */
export function isConsoleCoreModule(moduleID: string) {
  const id = normalizeModuleID(moduleID);
  if (id.endsWith('/node_modules/@tanstack/react-router/dist/esm/useBlocker.js')) return false;

  return (
    id.includes('/node_modules/react/') ||
    id.includes('/node_modules/react-dom/') ||
    routerPackagePattern.test(id) ||
    (id.includes('/node_modules/lucide-react/') && !id.includes('/icons/')) ||
    id.endsWith('/web/src/shared/runtime.ts')
  );
}

import { useLocation, useRouterState } from '@tanstack/react-router';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import type { DestinationDefinition } from '../app/feature-registry';
import { destinationForPath, featureForPath } from '../app/feature-registry';
import { AppBar } from './AppBar';
import { persistSidebarCollapsed, readSidebarCollapsed } from './navigation-preferences';
import { SessionTabs } from './SessionTabs';
import { StatusRail } from './StatusRail';
import { emptySessionState, sessionReferenceForPath, visitSession } from './shell-state';
import { readDestinationRoutes, saveDestinationRoutes } from './tool-navigation';

export type DesktopShellProps = {
  children: ReactNode;
  destinations: readonly DestinationDefinition[];
  modifier: string;
  resolvedTheme: 'light' | 'dark';
  navigationOpen: boolean;
  onInspect: () => void;
  onOpenNavigation: () => void;
  onCloseNavigation: () => void;
  onOpenCommand: () => void;
  onOpenActivity: () => void;
  onOpenHelp: () => void;
  onOpenTour: () => void;
  onToggleTheme: () => void;
};

export function DesktopShell({
  children,
  destinations,
  modifier,
  resolvedTheme,
  navigationOpen,
  onInspect,
  onOpenNavigation,
  onCloseNavigation,
  onOpenCommand,
  onOpenActivity,
  onOpenHelp,
  onOpenTour,
  onToggleTheme,
}: DesktopShellProps) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const routeLoading = useRouterState({ select: (state) => state.isLoading });
  const canvasRef = useRef<HTMLElement | null>(null);
  const previousPathRef = useRef(pathname);
  const sessionPathRef = useRef(pathname);
  const [sessions, setSessions] = useState(() =>
    visitSession(emptySessionState, sessionReferenceForPath(pathname))
  );
  const currentReference = sessionReferenceForPath(pathname);
  const [destinationRoutes, setDestinationRoutes] = useState(readDestinationRoutes);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readSidebarCollapsed);
  const activeDestination = destinationForPath(pathname);
  const currentLabel = currentReference?.label ?? activeDestination?.label ?? 'Home';

  useEffect(() => {
    if (routeLoading) return;
    const feature = featureForPath(pathname);
    if (!feature || feature.id === 'network') return;
    setDestinationRoutes((current) => {
      if (current[feature.destination] === feature.route) return current;
      const next = { ...current, [feature.destination]: feature.route };
      saveDestinationRoutes(next);
      return next;
    });
  }, [pathname, routeLoading]);

  useEffect(() => {
    if (sessionPathRef.current === pathname) return;
    sessionPathRef.current = pathname;
    setSessions((current) => visitSession(current, sessionReferenceForPath(pathname)));
  }, [pathname]);

  // Route focus is intentionally one frame and one query only. It catches the resolved lazy route
  // without waiting on network-backed content or taking focus later in a user's interaction.
  useEffect(() => {
    if (routeLoading) return;
    if (previousPathRef.current === pathname) return;
    previousPathRef.current = pathname;
    const frame = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      const active = document.activeElement;
      if (
        canvas &&
        active instanceof HTMLElement &&
        active !== document.body &&
        canvas.contains(active)
      ) {
        return;
      }
      const heading = canvas?.querySelector<HTMLElement>('h1');
      const focusTarget = heading ?? canvas;
      if (!focusTarget) return;
      focusTarget.tabIndex = -1;
      focusTarget.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, routeLoading]);

  return (
    <div className="pp-workbench-shell" data-sidebar-collapsed={sidebarCollapsed}>
      <AppBar
        destinations={destinations}
        destinationRoutes={destinationRoutes}
        activeDestinationId={activeDestination?.id}
        activeLabel={currentLabel}
        modifier={modifier}
        resolvedTheme={resolvedTheme}
        navigationOpen={navigationOpen}
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={() => {
          setSidebarCollapsed((collapsed) => {
            const next = !collapsed;
            persistSidebarCollapsed(next);
            return next;
          });
        }}
        onOpenNavigation={onOpenNavigation}
        onCloseNavigation={onCloseNavigation}
        onInspect={onInspect}
        onOpenCommand={onOpenCommand}
        onOpenActivity={onOpenActivity}
        onOpenHelp={onOpenHelp}
        onOpenTour={onOpenTour}
        onToggleTheme={onToggleTheme}
      >
        <SessionTabs
          references={sessions.references}
          activeId={sessions.activeId}
          onActivate={onCloseNavigation}
          onRemove={(reference) => {
            setSessions((current) => ({
              ...current,
              references: current.references.filter((candidate) => candidate.id !== reference.id),
              announcement: `${reference.label} removed from recent tools.`,
            }));
          }}
        />
      </AppBar>
      <main
        id="pp-workbench-canvas"
        ref={canvasRef}
        className="pp-protocol-surface pp-workbench-canvas"
        tabIndex={-1}
        aria-label={`${currentLabel} workspace`}
        data-destination={activeDestination?.id}
        data-feature={featureForPath(pathname)?.id}
      >
        {children}
      </main>
      <StatusRail currentLabel={currentLabel} />
      <span className="pp-shell-announcement" aria-live="polite">
        {sessions.announcement}
      </span>
    </div>
  );
}

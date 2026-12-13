import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { BootstrapService } from '@/shared/types';

import { ServiceNavigator } from './ServiceNavigator';

describe('ServiceNavigator runtime work budget', () => {
  it('browses from search and selects only a single current match on explicit Enter', () => {
    const method = {
      name: 'Watch',
      fullName: 'health.Service/Watch',
      description: '',
      clientStreaming: false,
      serverStreaming: true,
      requestType: 'Check',
      responseType: 'Status',
    };
    const service = { name: 'health.Service', description: '', methods: [method] };
    const props = {
      selectedMethod: 'health.Service/Check',
      filter: 'all' as const,
      activeView: 'compose' as const,
      historyCount: 0,
      savedCount: 0,
      onSelectMethod: vi.fn(),
      onSearchChange: vi.fn(),
      onFilterChange: vi.fn(),
      onViewChange: vi.fn(),
      onExport: vi.fn(),
      onImport: vi.fn(),
    };
    const { rerender } = render(
      <ServiceNavigator {...props} services={[service]} searchText="other" />
    );
    const search = screen.getByLabelText('Filter services and methods');
    fireEvent.keyDown(search, { key: 'Enter' });
    rerender(<ServiceNavigator {...props} services={[service]} searchText="watch" />);
    for (const options of [{ ctrlKey: true }, { isComposing: true }, { repeat: true }])
      fireEvent.keyDown(search, { key: 'Enter', ...options });
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    expect(screen.getByRole('button', { name: /Watch Server/ })).toHaveFocus();
    expect(props.onSelectMethod).not.toHaveBeenCalled();
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(props.onSelectMethod).toHaveBeenCalledExactlyOnceWith(method.fullName);
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(props.onSearchChange).toHaveBeenCalledWith('');
    rerender(
      <ServiceNavigator
        {...props}
        services={[service]}
        searchText="watch"
        selectedMethod={method.fullName}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Watch Server/ }));
    expect(props.onSelectMethod).toHaveBeenCalledOnce();
    expect(props.onViewChange).toHaveBeenCalledWith('compose');
  });

  it('does not revisit the method catalog for an unrelated parent update', () => {
    let catalogReads = 0;
    const services = Array.from({ length: 64 }, (_, index) => {
      const methods = [
        {
          name: 'Check',
          fullName: `catalog.v1.Service${index}/Check`,
          description: '',
          clientStreaming: false,
          serverStreaming: false,
          requestType: 'catalog.v1.CheckRequest',
          responseType: 'catalog.v1.CheckResponse',
        },
      ];
      return {
        name: `catalog.v1.Service${index}`,
        description: '',
        get methods() {
          catalogReads += 1;
          return methods;
        },
      } satisfies BootstrapService;
    });
    const handlers = {
      onSearchChange: vi.fn(),
      onFilterChange: vi.fn(),
      onViewChange: vi.fn(),
      onExport: vi.fn(),
      onImport: vi.fn(),
    };
    const selectedFromFrame: number[] = [];

    function Harness() {
      const [healthFrame, setHealthFrame] = useState(0);
      return (
        <>
          <button type="button" onClick={() => setHealthFrame((value) => value + 1)}>
            Advance health frame
          </button>
          <output aria-label="Health frame">{healthFrame}</output>
          <ServiceNavigator
            services={services}
            selectedMethod="catalog.v1.Service0/Check"
            searchText=""
            filter="all"
            activeView="tests"
            historyCount={0}
            savedCount={0}
            onSelectMethod={() => selectedFromFrame.push(healthFrame)}
            {...handlers}
          />
        </>
      );
    }

    render(<Harness />);
    const readsAfterInitialRender = catalogReads;
    expect(readsAfterInitialRender).toBeGreaterThanOrEqual(services.length);

    fireEvent.click(screen.getByRole('button', { name: 'Advance health frame' }));

    expect(screen.getByLabelText('Health frame')).toHaveTextContent('1');
    expect(catalogReads).toBe(readsAfterInitialRender);
    fireEvent.click(screen.getByText('Check'));
    expect(selectedFromFrame).toEqual([1]);
  });
});

import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ActivityPage from '../ActivityPage';
import type { ActivityLogResponse } from '../../domains/activity/activity.types';

const mocks = vi.hoisted(() => ({
  admin: true, refetch: vi.fn(), handleExport: vi.fn(), selectLog: vi.fn(),
}));
vi.mock('../../domains/auth/AuthContext', () => ({
  useAuth: () => ({ user: { is_superuser: mocks.admin }, hasAnyRole: () => mocks.admin }),
}));
const log: ActivityLogResponse = {
  id: 'log-1', event_id: 'event-1', event_type: 'auth.login_success', user_id: 'user-1',
  ip_address: '127.0.0.1', user_agent: null, payload: { provider: 'google' },
  created_at: '2026-11-04T12:00:00Z',
};
vi.mock('../../domains/activity/useActivityLogs', () => ({
  useActivityLogs: () => ({
    logs: [log], totalInMemory: 1, hasMore: false, loading: false, exporting: false,
    error: null, selectedLog: null, setSelectedLog: mocks.selectLog,
    applyFilter: vi.fn(), resetFilter: vi.fn(), loadMore: vi.fn(),
    refetch: mocks.refetch, handleExport: mocks.handleExport,
  }),
}));
beforeEach(() => { vi.clearAllMocks(); mocks.admin = true; });

describe('ActivityPage vista de logs', () => {
  it('usa tarjeta administrativa rectangular y conserva exportacion y refresco', () => {
    render(<ActivityPage />);
    const card = screen.getByRole('region', { name: 'Actividad' });
    expect(card).toHaveClass('border', 'bg-surface', 'font-sans');
    expect(card).not.toHaveClass('rounded-xl', 'record-card-table');
    expect(card).toHaveAccessibleDescription(/Registro cronológico/);
    fireEvent.click(within(card).getByRole('button', { name: 'Exportar CSV' }));
    fireEvent.click(within(card).getByRole('button', { name: 'Refrescar' }));
    expect(mocks.handleExport).toHaveBeenCalledOnce();
    expect(mocks.refetch).toHaveBeenCalledOnce();
  });

  it('mantiene una sola tabla continua tambien en movil y abre detalles una sola vez', () => {
    render(<ActivityPage />);
    const table = screen.getByRole('table');
    expect(table).not.toHaveClass('record-card-table');
    expect(table.parentElement).toHaveAttribute('tabindex', '0');
    expect(table.parentElement).not.toHaveClass('hidden', 'md:block');
    expect(table.querySelector('tbody')).toHaveClass('divide-y');
    const eventType = screen.getByText('auth.login_success');
    expect(eventType).toHaveClass('font-mono', 'text-xs');
    expect(eventType).not.toHaveClass('border', 'bg-muted', 'rounded-md', 'px-2', 'py-1');
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(screen.getAllByRole('columnheader')).toHaveLength(6);
    for (const header of screen.getAllByRole('columnheader')) {
      expect(header).toHaveAttribute('scope', 'col');
    }
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalle' }));
    expect(mocks.selectLog).toHaveBeenCalledExactlyOnceWith(log);
    expect(screen.getByText(/Mostrando 1 de 1/)).toBeInTheDocument();
  });

  it('oculta la tarjeta administrativa a otros roles', () => {
    mocks.admin = false;
    render(<ActivityPage />);
    expect(screen.queryByRole('region', { name: 'Actividad' })).not.toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
  });
});

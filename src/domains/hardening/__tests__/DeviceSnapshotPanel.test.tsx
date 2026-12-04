import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditReport, ExportFormat } from '../hardening.types';
import type { LatestSnapshotStatus } from '../useHardening';
import { DeviceSnapshotPanel } from '../components/DeviceSnapshotPanel';

const mocks = vi.hoisted(() => ({
  exportAuditReport: vi.fn(),
  exportAuditReportPayload: vi.fn(),
  refetch: vi.fn(),
  useLatestSnapshot: vi.fn(),
}));

let snapshotState: { status: LatestSnapshotStatus; selectedReport: AuditReport | null; error: string | null };

vi.mock('../useHardening', () => ({
  useLatestSnapshot: (deviceId?: string) => {
    mocks.useLatestSnapshot(deviceId);
    return { ...snapshotState, refetch: mocks.refetch };
  },
  useRulesCatalog: () => [{ id: 'rule-1', code: 'CIS-FGT-1.1', description: 'Verifica DNS' }],
  useAuditReportExport: () => ({
    exportAuditReport: mocks.exportAuditReport,
    exportAuditReportPayload: mocks.exportAuditReportPayload,
    exporting: false,
    error: null,
  }),
}));

vi.mock('../shared/AuditSummaryMetrics', () => ({
  AuditSummaryMetrics: ({
    report,
    onExport,
  }: {
    report: AuditReport;
    onExport: (format: ExportFormat) => void;
  }) => (
    <div>
      <span data-testid="metrics-score">{report.score}</span>
      <button type="button" onClick={() => onExport('pdf')}>Exportar PDF</button>
    </div>
  ),
}));

vi.mock('../shared/AuditFindingsTable', () => ({
  AuditFindingsTable: ({ findings, catalogRules = [] }: { findings: unknown[]; catalogRules?: unknown[] }) => (
    <div>
      <div data-testid="findings-count">{findings.length}</div>
      <div data-testid="catalog-count">{catalogRules.length}</div>
    </div>
  ),
}));

const snapshot = {
  id: 'report-1',
  device_id: 'device-1',
  partition_id: null,
  execution_type: 'ASSIGNED_PROFILE',
  profile_name: 'CIS FortiGate',
  score: 80,
  total_passed: 4,
  total_partial: 0,
  total_failed: 1,
  total_not_applicable: 0,
  executed_at: '2026-10-26T12:00:00Z',
  findings: [{ id: 'f1' }, { id: 'f2' }],
} as unknown as AuditReport;

afterEach(cleanup);

describe('DeviceSnapshotPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the saved snapshot and exports it by report id', () => {
    snapshotState = { status: 'found', selectedReport: snapshot, error: null };

    render(<DeviceSnapshotPanel deviceId="device-1" />);

    expect(mocks.useLatestSnapshot).toHaveBeenCalledWith('device-1');
    expect(screen.getByTestId('catalog-count')).toHaveTextContent('1');
    expect(screen.queryByTestId('latest-snapshot-banner')).not.toBeInTheDocument();
    expect(screen.getByTestId('findings-count')).toHaveTextContent('2');

    fireEvent.click(screen.getByRole('button', { name: 'Exportar PDF' }));
    expect(mocks.exportAuditReport).toHaveBeenCalledWith('report-1', 'pdf');
  });

  it('shows the empty state when the device has no previous audits', () => {
    snapshotState = { status: 'empty', selectedReport: null, error: null };

    render(<DeviceSnapshotPanel deviceId="device-1" />);

    expect(screen.getByTestId('no-snapshot-state')).toHaveTextContent(
      'Sin auditorías previas para este dispositivo',
    );
    expect(screen.queryByTestId('latest-snapshot-banner')).not.toBeInTheDocument();
  });

  it('shows a loading indicator while fetching', () => {
    snapshotState = { status: 'loading', selectedReport: null, error: null };

    render(<DeviceSnapshotPanel deviceId="device-1" />);

    expect(screen.getByRole('status')).toHaveTextContent('Cargando el último snapshot');
  });

  it('shows the error and allows retrying', () => {
    snapshotState = { status: 'error', selectedReport: null, error: 'Fallo de red' };

    render(<DeviceSnapshotPanel deviceId="device-1" />);

    expect(screen.getByRole('alert')).toHaveTextContent('Fallo de red');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });

  it('shows one tab per partition for a partitioned device and exports the active scope', () => {
    const partitioned = {
      ...snapshot,
      score: 62.5,
      findings: [
        { rule_id: 'g1', status: 'PASSED', severity: 'HIGH', compliance_score: 100, scope: 'GLOBAL' },
        {
          rule_id: 'r1', status: 'FAILED', severity: 'HIGH', compliance_score: 0,
          scope: 'VDOM', partition_id: 'p-root', partition_name: 'root',
        },
        {
          rule_id: 'r2', status: 'PASSED', severity: 'LOW', compliance_score: 100,
          scope: 'VDOM', partition_id: 'p-root', partition_name: 'root',
        },
        {
          rule_id: 'c1', status: 'FAILED', severity: 'LOW', compliance_score: 0,
          scope: 'VDOM', partition_id: 'p-cliente', partition_name: 'cliente-a',
        },
      ],
    } as unknown as AuditReport;
    snapshotState = { status: 'found', selectedReport: partitioned, error: null };

    render(<DeviceSnapshotPanel deviceId="device-1" />);

    const tabs = screen.getAllByRole('tab').map((tab) => tab.textContent);
    expect(tabs).toEqual([
      'Consolidado (62.5%)',
      'Chasis Global (100%)',
      'cliente-a (0%)',
      'root (50%)',
    ]);
    expect(screen.getByTestId('findings-count')).toHaveTextContent('4');

    fireEvent.click(screen.getByRole('tab', { name: /root/ }));
    expect(screen.getByRole('tab', { name: /root/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('findings-count')).toHaveTextContent('2');
    expect(screen.getByTestId('metrics-score')).toHaveTextContent('50');

    fireEvent.click(screen.getByRole('button', { name: 'Exportar PDF' }));
    expect(mocks.exportAuditReport).not.toHaveBeenCalled();
    const [payload, format] = mocks.exportAuditReportPayload.mock.calls[0];
    expect(format).toBe('pdf');
    expect(payload.sections).toHaveLength(1);
    expect(payload.sections[0].name).toBe('Partición: root');
    expect(payload.findings).toHaveLength(2);

    fireEvent.click(screen.getByRole('tab', { name: /Consolidado/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Exportar PDF' }));
    const [consolidated] = mocks.exportAuditReportPayload.mock.calls[1];
    expect(consolidated.sections.map((section: { name: string }) => section.name)).toEqual([
      'Chasis Maestro (Global)',
      'Partición: cliente-a',
      'Partición: root',
    ]);
  });

  it('does not render scope tabs for non-partitioned devices', () => {
    snapshotState = { status: 'found', selectedReport: snapshot, error: null };

    render(<DeviceSnapshotPanel deviceId="device-1" />);

    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
  });
});

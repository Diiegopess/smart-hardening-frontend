import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DeviceSnapshotPanel } from '../components/DeviceSnapshotPanel';

vi.mock('../useHardening', () => ({
  useLatestSnapshot: () => ({
    status: 'found',
    error: null,
    refetch: vi.fn(),
    selectedReport: {
      id: 'snapshot-1',
      execution_type: 'ASSIGNED_PROFILE',
      score: 0,
      total_passed: 0,
      total_failed: 1,
      total_not_applicable: 0,
      executed_at: '2026-10-26T12:00:00Z',
      findings: [{
        rule_id: null,
        rule_code: '1.2',
        rule_name: 'Control histórico',
        rule_description: 'Descripción histórica',
        rule_rationale: 'Riesgo histórico',
        status: 'FAILED',
        severity: 'HIGH',
        compliance_score: 0,
        remediation_cmd: 'set protection enable',
      }],
    },
  }),
  useRulesCatalog: () => [],
  useAuditReportExport: () => ({
    exportAuditReport: vi.fn(),
    exportAuditReportPayload: vi.fn(),
    exporting: false,
    error: null,
  }),
}));

describe('remediación del snapshot', () => {
  it('muestra la definición histórica sin depender del catálogo', () => {
    render(<DeviceSnapshotPanel deviceId="device-1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Remediación' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByRole('heading', { name: /1\.2.*Control histórico/ })).toBeInTheDocument();
    expect(dialog.getByText('Descripción histórica')).toBeInTheDocument();
    expect(dialog.getByText('Riesgo histórico')).toBeInTheDocument();
    expect(dialog.getByText('set protection enable')).toBeInTheDocument();
  });
});

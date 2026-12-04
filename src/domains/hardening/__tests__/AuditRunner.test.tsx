import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FullDeviceAuditReport } from '../hardening.types';
import { AuditRunner } from '../components/AuditRunner';
import { AdHocBuilder } from '../components/AdHocBuilder';
import { hardeningService } from '../hardeningService';

vi.mock('../../devices/deviceService', () => ({
  deviceService: { getDevicePartitions: vi.fn().mockResolvedValue([]) },
}));

vi.mock('../hardeningService', () => ({
  hardeningService: { auditBackupFile: vi.fn() },
}));

const auditMocks = vi.hoisted(() => ({
  executeDeviceAudit: vi.fn(),
  executePartitionAudit: vi.fn(),
  executeFullDeviceAudit: vi.fn(),
}));

let mockFullReport: FullDeviceAuditReport | null = null;

vi.mock('../useHardening', () => ({
  useHardening: () => ({
    ...auditMocks,
    fullReport: mockFullReport,
    report: null,
    loading: false,
    exporting: false,
    error: null,
  }),
}));

vi.mock('../shared/AuditSummaryMetrics', () => ({
  AuditSummaryMetrics: ({ report }: { report: { total_partial?: number } }) => (
    <div data-testid="partial-count">{report.total_partial ?? 0}</div>
  ),
}));

const fullReport: FullDeviceAuditReport = {
  id: 'full-report',
  device_id: 'device-1',
  execution_type: 'ASSIGNED_PROFILE',
  profile_id: 'profile-1',
  firmware_version_evaluated: '7.2.8',
  overall_score: 50,
  executed_at: '2026-10-26T12:00:00Z',
  executed_by: null,
  global_chassis_report: {
    id: 'global-report',
    execution_type: 'ASSIGNED_PROFILE',
    score: 50,
    total_passed: 0,
    total_partial: 1,
    total_failed: 0,
    total_not_applicable: 0,
    executed_at: '2026-10-26T12:00:00Z',
    findings: [],
  },
  partition_reports: [{
    partition_id: 'root-id',
    partition_name: 'root',
    report_id: 'root-report',
    score: 50,
    total_passed: 0,
    total_partial: 2,
    total_failed: 0,
    total_not_applicable: 0,
    findings: [{
      rule_id: 'rule-1', scope: 'VDOM', status: 'PARTIAL',
      severity: 'HIGH', compliance_score: 50,
    }],
  }],
};

afterEach(cleanup);

describe('AuditRunner full-device results', () => {
  beforeEach(() => {
    mockFullReport = fullReport;
  });

  it('disables live audit and shows the active device lock', () => {
    render(
      <AuditRunner
        profiles={[{
          id: 'profile-1',
          name: 'Baseline',
          description: null,
          standard: 'CIS',
          is_default: false,
          code: null,
          version: null,
          target_platform: null,
          category: null,
          profile_type: null,
          rules: [],
        }]}
        devices={[{
          id: 'device-1',
          name: 'Test firewall',
          host: '192.0.2.1',
          port: 443,
          platform_type: 'HARDWARE',
          interfaces: [],
          fortios_version: '7.2.8',
          serial_number: null,
          has_vdom_enabled: false,
          is_active: true,
          active_operation: 'live_audit',
          is_live_audit_running: true,
          created_at: fullReport.executed_at,
          updated_at: fullReport.executed_at,
          partitions: [],
        }]}
      />,
    );
    fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 'device-1' } });
    fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: 'profile-1' } });

    expect(screen.getByRole('status')).toHaveTextContent('Auditoría en vivo en curso');
    expect(screen.getByRole('button', { name: 'Ejecutar Evaluación' })).toBeDisabled();
  });

  it('preserves partial totals in consolidated, global and VDOM tabs', async () => {
    render(
      <AuditRunner
        profiles={[]}
        devices={[{
          id: 'device-1',
          name: 'Test firewall',
          host: '192.0.2.1',
          port: 443,
          platform_type: 'HARDWARE',
          interfaces: [],
          fortios_version: '7.2.8',
          serial_number: null,
          has_vdom_enabled: true,
          is_active: true,
          created_at: fullReport.executed_at,
          updated_at: fullReport.executed_at,
          partitions: [],
        }]}
      />
    );
    fireEvent.change(screen.getAllByRole('combobox')[0], {
      target: { value: 'device-1' },
    });

    await screen.findByRole('button', { name: /Visión General Consolidada/ });
    expect(screen.getByTestId('partial-count').textContent).toBe('3');

    fireEvent.click(screen.getByRole('button', { name: /Chasis Maestro/ }));
    expect(screen.getByTestId('partial-count').textContent).toBe('1');

    fireEvent.click(screen.getByRole('button', { name: /root/ }));
    expect(screen.getByTestId('partial-count').textContent).toBe('2');
  });

  it.each([
    ['profile', AuditRunner],
    ['ad-hoc', AdHocBuilder],
  ] as const)('shows partition names in consolidated and individual %s results', async (_name, Component) => {
    render(
      <Component
        profiles={[]}
        devices={[{
          id: 'device-1', name: 'Test firewall', host: '192.0.2.1', port: 443,
          platform_type: 'HARDWARE', interfaces: [],
          fortios_version: '7.2.8', serial_number: null, has_vdom_enabled: true,
          is_active: true, created_at: fullReport.executed_at,
          updated_at: fullReport.executed_at, partitions: [],
        }]}
      />
    );
    fireEvent.change(screen.getAllByRole('combobox')[0], {
      target: { value: 'device-1' },
    });
    await screen.findByRole('button', { name: /Visión General Consolidada/ });
    expect(screen.getByText('VDOM · root')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /root/ }));
    expect(screen.getByText('VDOM · root')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Chasis Maestro/ }));
    expect(screen.queryByText('VDOM · root')).not.toBeInTheDocument();
  });

  it.each([
    ['en vivo', AuditRunner],
    ['ad-hoc', AdHocBuilder],
  ] as const)('presenta los datos de remediación del hallazgo %s', async (_name, Component) => {
    mockFullReport = {
      ...fullReport,
      partition_reports: [{
        ...fullReport.partition_reports[0],
        findings: [{
          ...fullReport.partition_reports[0].findings[0],
          rule_code: '1.2', rule_name: 'Control auditado',
          rule_description: 'Descripción auditada', rule_rationale: 'Riesgo auditado',
          remediation_cmd: 'set protection enable',
        }],
      }],
    };
    render(
      <Component profiles={[]} devices={[{
        id: 'device-1', name: 'Test firewall', host: '192.0.2.1', port: 443,
        platform_type: 'HARDWARE', interfaces: [], fortios_version: '7.2.8',
        serial_number: null, has_vdom_enabled: true, is_active: true,
        created_at: fullReport.executed_at, updated_at: fullReport.executed_at, partitions: [],
      }]} />
    );
    fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 'device-1' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Remediación' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByRole('heading', { name: /1\.2.*Control auditado/ })).toBeInTheDocument();
    expect(dialog.getByText('Descripción auditada')).toBeInTheDocument();
    expect(dialog.getByText('Riesgo auditado')).toBeInTheDocument();
    expect(dialog.getByText('set protection enable')).toBeInTheDocument();
  });

  it('presenta los datos de remediación en ad-hoc por archivo', async () => {
    vi.mocked(hardeningService.auditBackupFile).mockResolvedValue({
      device_info: {
        model: 'FortiGate', firmware_version: '7.2.8', vdom_enabled: false,
        scope_evaluated: 'GLOBAL',
      },
      score: 0, overall_score: 0, total_passed: 0, total_partial: 0,
      total_failed: 1, total_not_applicable: 0, total_rules_evaluated: 1,
      findings: [{
        rule_id: 'rule-1', rule_code: '1.2', rule_name: 'Control de archivo',
        rule_description: 'Descripción de archivo', rule_rationale: 'Riesgo de archivo',
        status: 'FAILED', severity: 'HIGH', compliance_score: 0,
        remediation_cmd: 'set protection enable',
      }],
      vdom_reports: [],
    });
    const { container } = render(<AdHocBuilder catalogRules={[{
      id: 'rule-1', code: '1.2', name: 'Control de archivo',
      description: null, category: null, standard: 'CIS',
      default_severity: 'HIGH', scope: 'GLOBAL', target_entity: null, compatibility: null,
    }]} />);
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [new File(['config'], 'backup.conf')] },
    });
    fireEvent.click(screen.getByText('Control de archivo'));
    fireEvent.click(screen.getByRole('button', { name: /Ejecutar Ad-hoc/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Remediación' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByRole('heading', { name: /1\.2.*Control de archivo/ })).toBeInTheDocument();
    expect(dialog.getByText('Descripción de archivo')).toBeInTheDocument();
    expect(dialog.getByText('Riesgo de archivo')).toBeInTheDocument();
    expect(dialog.getByText('set protection enable')).toBeInTheDocument();
  });
});

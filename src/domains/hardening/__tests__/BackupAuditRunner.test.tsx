import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackupAuditResponse, Finding, HardeningProfile, RuleCatalogItem } from '../hardening.types';
import { hardeningService } from '../hardeningService';
import { BackupAuditRunner } from '../components/BackupAuditRunner';

vi.mock('../hardeningService', () => ({
  hardeningService: {
    auditBackupFile: vi.fn(),
    runDeviceBackupAudit: vi.fn(),
    runPartitionBackupAudit: vi.fn(),
    getLatestDeviceSnapshot: vi.fn(),
  },
}));

const mockedHardening = vi.mocked(hardeningService);
const profiles = [
  { id: 'profile-1', name: 'CIS FortiGate', standard: 'CIS', is_enabled: true },
] as HardeningProfile[];

const result: BackupAuditResponse = {
  device_info: {
    model: 'FGT60F',
    firmware_version: '7.2.8',
    vdom_enabled: false,
    scope_evaluated: 'GLOBAL',
    vdom_evaluated: 'global',
  },
  score: 100,
  overall_score: 100,
  total_passed: 0,
  total_partial: 0,
  total_failed: 0,
  total_not_applicable: 0,
  total_rules_evaluated: 0,
  findings: [],
  vdom_reports: [],
};

const confFile = () => new File(['config system global\nend'], 'branch.conf');

afterEach(cleanup);

describe('BackupAuditRunner in-memory evaluation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedHardening.auditBackupFile.mockResolvedValue(result);
  });

  it('only offers file evaluation without registered-device or mode selectors', () => {
    render(<BackupAuditRunner profiles={profiles} />);

    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.queryByText(/Dispositivo registrado/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
    expect(screen.getByText(/No se guardan el archivo ni los resultados/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Auditar Archivo' })).toBeDisabled();
  });

  it('evaluates the uploaded file and selected profile without requesting persistence', async () => {
    const { container } = render(<BackupAuditRunner profiles={profiles} />);
    const file = confFile();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'profile-1' } });
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [file] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Auditar Archivo' }));

    expect(await screen.findByText('Chasis Maestro (Scope GLOBAL)')).toBeInTheDocument();
    expect(mockedHardening.auditBackupFile).toHaveBeenCalledExactlyOnceWith(
      file, 'profile-1', 'CIS', undefined, false,
    );
    expect(mockedHardening.runDeviceBackupAudit).not.toHaveBeenCalled();
    expect(mockedHardening.runPartitionBackupAudit).not.toHaveBeenCalled();
    expect(mockedHardening.getLatestDeviceSnapshot).not.toHaveBeenCalled();
  });

  it('supports dropping a file and using the default catalog', async () => {
    render(<BackupAuditRunner profiles={profiles} />);
    const file = confFile();
    fireEvent.drop(screen.getByRole('button', { name: /Arrastra aquí/ }), {
      dataTransfer: { files: [file] },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Auditar Archivo' }));

    await waitFor(() => expect(mockedHardening.auditBackupFile).toHaveBeenCalledExactlyOnceWith(
      file, undefined, undefined, undefined, false,
    ));
    await screen.findByText('Chasis Maestro (Scope GLOBAL)');
  });

  it('muestra la remediación con metadatos de la auditoría por archivo', async () => {
    mockedHardening.auditBackupFile.mockResolvedValue({
      ...result, score: 0, total_failed: 1, total_rules_evaluated: 1,
      findings: [{
        rule_id: 'rule-1', rule_code: '1.2', rule_name: 'Control de archivo',
        rule_description: 'Descripción de archivo', rule_rationale: 'Riesgo de archivo',
        status: 'FAILED', severity: 'HIGH', compliance_score: 0,
        remediation_cmd: 'set protection enable',
      }],
    });
    const { container } = render(<BackupAuditRunner profiles={profiles} />);
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [confFile()] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Auditar Archivo' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Remediación' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByRole('heading', { name: /1\.2.*Control de archivo/ })).toBeInTheDocument();
    expect(dialog.getByText('Descripción de archivo')).toBeInTheDocument();
    expect(dialog.getByText('Riesgo de archivo')).toBeInTheDocument();
    expect(dialog.getByText('set protection enable')).toBeInTheDocument();
  });

  it('counts partially compliant GLOBAL controls and never uses a description as a command', async () => {
    const partial: Finding = {
      rule_id: 'rule-1', rule_code: 'TEST-1', status: 'PARTIAL', severity: 'HIGH',
      compliance_score: 50, details: { finding_translation: 'Configuración parcial' }, remediation_cmd: null,
    };
    const catalog: RuleCatalogItem = {
      id: 'rule-1', code: 'TEST-1', name: 'Test', description: 'Esto no es un comando',
      category: null, standard: 'CIS', default_severity: 'HIGH', scope: 'GLOBAL',
      target_entity: 'system/global', compatibility: null,
    };
    mockedHardening.auditBackupFile.mockResolvedValue({
      ...result, score: 50, overall_score: 50, total_partial: 1, total_failed: 0, total_rules_evaluated: 1,
      findings: [partial],
      global_report: {
        score: 50, total_passed: 0, total_partial: 1, total_failed: 0,
        total_not_applicable: 0, findings: [partial],
      },
      vdom_reports: [{
        vdom_name: 'root', score: 0, total_passed: 0, total_partial: 0,
        total_failed: 0, total_not_applicable: 0, findings: [],
      }],
    });
    const { container } = render(<BackupAuditRunner profiles={profiles} catalogRules={[catalog]} />);
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [confFile()] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Auditar Archivo' }));
    fireEvent.click(await screen.findByRole('button', { name: /Chasis Maestro \(50%\)/ }));

    const summaryHeading = screen.getByText('Resumen de Cumplimiento');
    const consolidatedTab = screen.getByRole('button', { name: /Visión General Consolidada/ });
    const activeTab = screen.getByRole('button', { name: /Chasis Maestro \(50%\)/ });
    const metrics = screen.getByRole('list', { name: 'Resumen de controles' });
    expect(summaryHeading.compareDocumentPosition(consolidatedTab) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(consolidatedTab.compareDocumentPosition(metrics) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(activeTab).toHaveClass('font-bold');
    expect(activeTab).not.toHaveClass('border-b-2');
    expect(screen.queryByText('Score Consolidado del Respaldo:')).not.toBeInTheDocument();
    expect(screen.getByText('Parciales: 1/1')).toBeInTheDocument();
    expect(screen.getByText('Parcial')).toBeInTheDocument();
    expect(screen.getByText('Evaluadas: 1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remediación' })).not.toBeInTheDocument();
  });

  it('shows evaluation errors without loading a saved snapshot', async () => {
    mockedHardening.auditBackupFile.mockRejectedValue(new Error('Configuración inválida'));
    const { container } = render(<BackupAuditRunner profiles={profiles} />);
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [confFile()] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Auditar Archivo' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Configuración inválida');
    expect(mockedHardening.getLatestDeviceSnapshot).not.toHaveBeenCalled();
  });

  it('rejects invalid extensions before sending the file', () => {
    const { container } = render(<BackupAuditRunner profiles={profiles} />);
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [new File(['x'], 'backup.txt')] },
    });

    expect(screen.getByRole('alert')).toHaveTextContent(/\.conf/);
    expect(screen.getByRole('button', { name: 'Auditar Archivo' })).toBeDisabled();
    expect(mockedHardening.auditBackupFile).not.toHaveBeenCalled();
  });

  it('allows removing a selected file', () => {
    const { container } = render(<BackupAuditRunner profiles={profiles} />);
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [confFile()] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Quitar archivo' }));

    expect(screen.queryByText('branch.conf')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Auditar Archivo' })).toBeDisabled();
  });
});

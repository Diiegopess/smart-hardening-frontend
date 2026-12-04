import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AuditReport, BackupAuditResponse, Finding } from '../hardening.types';
import { AuditHistoryTable } from '../components/AuditHistoryTable';
import { BackupAuditRunner } from '../components/BackupAuditRunner';
import { AuditFindingsTable } from '../shared/AuditFindingsTable';
import { AuditSummaryMetrics } from '../shared/AuditSummaryMetrics';
import { AuditResultsFilterProvider } from '../shared/AuditResultsFilterContext';
import { hardeningService } from '../hardeningService';
import { resultScopeButtonClass } from '../utils/hardeningUI';

vi.mock('../hardeningService', () => ({
  hardeningService: {
    getAuditReports: vi.fn(),
    getAuditReportById: vi.fn(),
    auditBackupFile: vi.fn(),
  },
}));

vi.mock('../useHardening', () => ({
  useHardening: () => ({ catalogRules: [], exporting: false }),
}));

const finding: Finding = {
  rule_id: 'custom-rule-1',
  scope: 'VDOM',
  status: 'PASSED',
  severity: 'HIGH',
  compliance_score: 100,
};

const report: AuditReport = {
  id: 'report-1',
  device_id: 'device-1',
  partition_id: 'partition-uuid',
  partition_name: 'CONTABLE',
  execution_type: 'ASSIGNED_PROFILE',
  executed_at: '2026-10-26T12:00:00Z',
  score: 100,
  total_passed: 1,
  total_failed: 0,
  total_not_applicable: 0,
  findings: [finding],
};

describe('partition display', () => {
  it('keeps navigation controls simple and marks the active scope bold', () => {
    const active = resultScopeButtonClass(true, true);
    const inactive = resultScopeButtonClass(false, true);

    expect(active).toContain('font-bold');
    expect(inactive).not.toContain('font-bold');
    expect(active).not.toContain('hover:font-bold');
    expect(inactive).not.toContain('hover:font-bold');
  });

  it.each([
    ['CRITICAL', 'Crítico', 'text-red-800'],
    ['HIGH', 'Alto', 'text-orange-800'],
    ['MEDIUM', 'Medio', 'text-amber-600'],
    ['LOW', 'Bajo', 'text-blue-800'],
  ] as const)('shows %s severity from the evaluated finding', (severity, label, color) => {
    render(<AuditFindingsTable findings={[{ ...finding, severity }]} />);

    expect(screen.getByRole('columnheader', { name: 'Severidad' })).toHaveAttribute('scope', 'col');
    expect(screen.getByText(label)).toHaveClass(color);
    expect(screen.getByText(label)).not.toHaveClass('border', 'bg-red-100', 'bg-orange-100', 'bg-amber-100', 'bg-blue-100');
    expect(screen.getAllByRole('columnheader')).toHaveLength(8);
    expect(screen.queryByText('Sin descripción disponible')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /custom-rule-1/ }));
    expect(screen.getByText('Sin descripción disponible').closest('td')).toHaveAttribute('colspan', '5');
  });

  it('shows actual failed checks and their returned values without inventing remediation', () => {
    const failed: Finding = {
      ...finding,
      status: 'FAILED',
      compliance_score: 0,
      current_value: 'status: disable',
    };
    render(
      <AuditResultsFilterProvider>
        <AuditFindingsTable findings={[failed]} />
        <AuditSummaryMetrics report={{
          ...report, score: 0, total_passed: 0, total_failed: 1, findings: [failed],
        }} />
      </AuditResultsFilterProvider>,
    );

    expect(screen.getByText('No cumple')).toBeInTheDocument();
    expect(screen.getByText(failed.current_value!)).toBeInTheDocument();
    expect(screen.getByText('Fallidas: 1/1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remediación' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Fallidas:/ }));
    expect(screen.getByText(failed.current_value!)).toBeInTheDocument();
  });

  it('shows backend technical evidence instead of a default-value badge', () => {
    const technicalEvidence = 'Métodos de administración permitidos: https';
    render(<AuditFindingsTable findings={[{
      ...finding,
      status: 'FAILED',
      observed_summary: 'No cumple: se detectaron condiciones fuera del criterio.',
      technical_evidence: technicalEvidence,
      defaulted_fields: { 'system/global.admin-lockout-threshold': 3 },
    }]} />);

    expect(screen.getByText(technicalEvidence)).toBeInTheDocument();
    expect(screen.queryByText('No cumple: se detectaron condiciones fuera del criterio.')).not.toBeInTheDocument();
    expect(screen.queryByText('Valor predeterminado aplicado')).not.toBeInTheDocument();
  });

  it('shows backend remediation guidance even when there is no command', () => {
    const guidance = 'Cambie el protocolo administrativo a una opción segura.';
    render(
      <AuditFindingsTable
        findings={[{
          ...finding,
          status: 'FAILED',
          remediation: guidance,
          remediation_cmd: null,
        }]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Remediación' }));

    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(guidance)).toBeInTheDocument();
    expect(dialog.queryByRole('pre')).not.toBeInTheDocument();
  });

  it('renders structured observed values instead of summaries or operator names', () => {
    render(<AuditFindingsTable findings={[{
      ...finding,
      status: 'FAILED',
      is_collection: true,
      observed_summary: 'Resumen reservado para exportación.',
      technical_evidence: 'Ninguna de las condiciones opcionales (any_of) se cumplió.',
      compliance_criterion: 'Descripción larga del control repetida.',
      details: {
        evidence: [{
          subject: '990',
          subject_label: 'Política',
          matched: false,
          observations: [{
            field: 'internet-service',
            field_label: 'Servicio ISDB de destino',
            expected: 'Habilitado',
            expected_display: 'Habilitado',
            observed: 'disable',
            observed_display: 'Deshabilitado',
            matched: false,
          }],
        }],
      },
    }]} />);

    const observedCell = within(screen.getAllByRole('row')[1]).getAllByRole('cell')[5];
    const criterionCell = within(screen.getAllByRole('row')[1]).getAllByRole('cell')[6];
    expect(observedCell).toHaveTextContent('Política 990');
    expect(observedCell).toHaveTextContent('Servicio ISDB de destino: Deshabilitado');
    expect(observedCell).not.toHaveTextContent('Habilitado');
    expect(observedCell).not.toHaveTextContent('Encontrado:');
    expect(observedCell).not.toHaveTextContent('coincide');
    expect(criterionCell).toHaveTextContent('Descripción larga del control repetida.');
    expect(criterionCell).toHaveTextContent('Servicio ISDB de destino: Habilitado');
    expect(screen.getByText('Deshabilitado')).toBeInTheDocument();
    expect(screen.queryByText('Resumen reservado para exportación.')).not.toBeInTheDocument();
    expect(screen.queryByText(/any_of|equals/)).not.toBeInTheDocument();
  });

  it('shows detailed evidence for each compliant collection item', () => {
    render(<AuditFindingsTable findings={[{
      ...finding,
      status: 'PASSED',
      is_collection: true,
      current_value: 'Todos los elementos evaluados (2) cumplen con la directriz',
      details: {
        evidence: ['admin-a', 'admin-b'].map((subject) => ({
          subject,
          subject_label: 'Nombre',
          matched: true,
          observations: [{
            field: 'accprofile',
            observed: subject === 'admin-a' ? 'super_admin' : 'readonly',
            matched: true,
          }],
        })),
      },
    }]} />);

    const observedCell = within(screen.getAllByRole('row')[1]).getAllByRole('cell')[5];
    expect(observedCell).toHaveTextContent('Nombre admin-a');
    expect(observedCell).toHaveTextContent('Accprofile: super_admin');
    expect(observedCell).toHaveTextContent('Nombre admin-b');
    expect(observedCell).toHaveTextContent('Accprofile: readonly');
    expect(observedCell).not.toHaveTextContent('Todos los elementos evaluados');
    fireEvent.click(observedCell);
    expect(observedCell.firstElementChild).not.toHaveClass('line-clamp-3');
  });

  it('merges repeated field evidence while retaining distinct expectations', () => {
    render(<AuditFindingsTable findings={[{
      ...finding,
      details: {
        evidence: [
          {
            matched: true,
            observations: [{
              field: 'hostname',
              field_label: 'Nombre del dispositivo',
              expected: 'Configurado (no vacío)',
              observed: 'FortiGate',
              matched: true,
            }],
          },
          {
            matched: true,
            observations: [{
              field: 'hostname',
              field_label: 'Nombre del dispositivo',
              expected: 'Distinto del patrón de fábrica',
              observed: 'FortiGate',
              matched: true,
            }],
          },
        ],
      },
    }]} />);

    const observedCell = within(screen.getAllByRole('row')[1]).getAllByRole('cell')[5];
    expect(observedCell).toHaveTextContent(
      'Nombre del dispositivo: FortiGate'
    );
    expect(within(observedCell).getAllByText('FortiGate')).toHaveLength(1);
    const criterionCell = within(screen.getAllByRole('row')[1]).getAllByRole('cell')[6];
    expect(criterionCell).toHaveTextContent(
      'Nombre del dispositivo: Configurado (no vacío); Distinto del patrón de fábrica'
    );
    expect(observedCell).not.toHaveTextContent('Encontrado:');
  });

  it('uses collection evidence instead of its duplicate compliance percentage', () => {
    const collectionFinding: Finding = {
      ...finding,
      status: 'PARTIAL',
      is_collection: true,
      compliance_score: 50,
      current_value: '[wan1] allowaccess: https',
      technical_evidence: 'Resultado de la evaluación de la colección: Parcial (50.0%).',
      rule_description: 'Las interfaces WAN no deben exponer servicios administrativos.',
      expected_value: 'allowaccess sin [https]\n(1/2 conformes)',
    };
    render(<AuditFindingsTable findings={[collectionFinding]} />);

    const row = screen.getAllByRole('row')[1];
    const cells = within(row).getAllByRole('cell');
    expect(cells[5]).toHaveTextContent('[wan1] allowaccess: https');
    expect(cells[5]).not.toHaveTextContent('50.0%');
    expect(cells[6]).toHaveTextContent('allowaccess sin [https]');
    expect(cells[6]).not.toHaveTextContent('1/2 conformes');
  });

  it('lists every expected field value in the criterion column', () => {
    render(<AuditFindingsTable findings={[{
      ...finding,
      compliance_criterion: 'Verifica que los DNS sean válidos.',
      details: {
        evidence: [{
          matched: true,
          observations: [
            {
              field: 'primary',
              field_label: 'Servidor DNS primario',
              expected: 'Ninguno de: No configurado',
              observed: '172.16.5.214',
              matched: true,
            },
            {
              field: 'secondary',
              field_label: 'Servidor DNS secundario',
              expected: 'Ninguno de: No configurado',
              observed: '172.16.5.100',
              matched: true,
            },
          ],
        }],
      },
    }]} />);

    const row = screen.getAllByRole('row')[1];
    const cells = within(row).getAllByRole('cell');
    expect(cells[5]).toHaveTextContent('Servidor DNS primario: 172.16.5.214');
    expect(cells[5]).toHaveTextContent('Servidor DNS secundario: 172.16.5.100');
    expect(cells[6]).toHaveTextContent('Servidor DNS primario: Ninguno de: No configurado');
    expect(cells[6]).toHaveTextContent('Servidor DNS secundario: Ninguno de: No configurado');
    expect(cells[6]).toHaveTextContent('Verifica que los DNS sean válidos.');
  });

  it('adds visual spacing before every backend current-value entry', () => {
    render(<AuditFindingsTable findings={[{
      ...finding,
      technical_evidence: [
        'El valor observado para «Estado» no cumple el requisito.',
        'Valor actual (status): Deshabilitado',
        'El valor observado para «Umbral» no cumple el requisito.',
        'Valor actual (threshold): 0',
      ].join('\n'),
      compliance_criterion: 'Condición uno\nCondición dos',
    }]} />);

    const evidence = within(screen.getAllByRole('row')[1]).getAllByRole('cell')[5];
    expect(evidence.textContent).toContain(
      'El valor observado para «Estado» no cumple el requisito.\n\nValor actual (status): Deshabilitado'
    );
    expect(evidence.textContent).toContain(
      'El valor observado para «Umbral» no cumple el requisito.\n\nValor actual (threshold): 0'
    );

    const resultRow = screen.getAllByRole('row')[1];
    const criterionCell = within(resultRow).getAllByRole('cell')[6];
    expect(criterionCell.firstElementChild).toHaveClass('leading-relaxed');
  });

  it('shows only the control description when expanding a finding', () => {
    render(<AuditFindingsTable findings={[{
      ...finding,
      rule_name: 'Nombre del control',
      rule_description: 'Descripción del control',
      observed_summary: 'Resultado observado',
      compliance_criterion: 'Criterio esperado',
      finding_explanation: 'Interpretación del hallazgo',
      rationale: 'Riesgo del control',
      technical_evidence: 'Evidencia técnica',
    }]} />);

    expect(screen.queryByText('Descripción del control')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /custom-rule-1/ }));

    expect(screen.getByText('Descripción del control')).toBeInTheDocument();
    expect(screen.queryByText('Interpretación del hallazgo')).not.toBeInTheDocument();
    expect(screen.queryByText('Nombre del control')).not.toBeInTheDocument();
    const descriptionRow = screen.getByText('Descripción del control').closest('tr')!;
    const descriptionCells = within(descriptionRow).getAllByRole('cell');
    expect(descriptionCells).toHaveLength(2);
    expect(descriptionCells[0]).toHaveAttribute('colspan', '5');
    expect(descriptionCells[1]).toHaveAttribute('colspan', '3');
    expect(descriptionRow.previousElementSibling).toHaveTextContent('custom-rule-1');
    expect(descriptionRow).toHaveClass('bg-canvas');
    expect(within(descriptionRow).queryByText('Resultado observado')).not.toBeInTheDocument();
    expect(within(descriptionRow).queryByText('Criterio esperado')).not.toBeInTheDocument();
    expect(descriptionRow).toHaveTextContent('Descripción del control');
    expect(within(descriptionRow).queryByText('Riesgo del control')).not.toBeInTheDocument();
    expect(within(descriptionRow).queryByText('Evidencia técnica')).not.toBeInTheDocument();
  });

  it('explains empty scopes rather than presenting zero as a confirmed failure', () => {
    render(<AuditSummaryMetrics report={{
      ...report, score: 0, total_passed: 0, total_failed: 0, findings: [],
    }} />);
    expect(screen.getByText(/Sin reglas efectivamente evaluadas/)).toBeInTheDocument();
  });

  it('uses applicable rules as the partial denominator and shows only the not-applicable count', () => {
    render(<AuditSummaryMetrics report={{
      ...report,
      total_passed: 43,
      total_partial: 8,
      total_failed: 53,
      total_not_applicable: 50,
    }} />);

    expect(screen.getByText('Aprobadas: 43/104')).toBeInTheDocument();
    expect(screen.getByText('Parciales: 8/104')).toBeInTheDocument();
    expect(screen.getByText('Fallidas: 53/104')).toBeInTheDocument();
    expect(screen.getByText('No Aplican: 50')).toBeInTheDocument();
  });

  it('muestra métricas de resumen en cuadros suaves y exportaciones dentro de opciones', () => {
    const onExport = vi.fn();
    const { rerender } = render(<AuditSummaryMetrics report={report} onExport={onExport} />);
    const scope = screen.getByText('Partición: CONTABLE');
    expect(scope).toHaveClass('text-purple-800');
    expect(scope).not.toHaveClass('border', 'rounded', 'bg-purple-100');
    expect(screen.getByText('Resumen de Cumplimiento').closest('.flex.flex-col'))
      .not.toHaveClass('border-b', 'border-ui');
    const metrics = screen.getByRole('list', { name: 'Resumen de controles' });
    expect(metrics).toHaveClass('flex', 'divide-x', 'divide-ui', 'text-center', 'border-y', 'border-ui');
    const metricItems = within(metrics).getAllByRole('listitem');
    expect(metricItems.map((item) => item.textContent)).toEqual([
      'Evaluadas: 1',
      'Aprobadas: 1/1',
      'Parciales: 0/1',
      'Fallidas: 0/1',
      'No Aplican: 0',
    ]);
    expect(within(metricItems[0]).getByRole('button')).toHaveClass('hover:bg-muted');
    for (const item of metricItems.slice(1)) {
      expect(within(item).getByRole('button')).toHaveClass('font-bold');
      expect(item).not.toHaveClass('bg-emerald-50', 'bg-amber-50', 'bg-rose-50', 'bg-slate-50', 'border');
    }
    expect(within(metricItems[1]).getByRole('button')).toHaveClass('hover:bg-emerald-50');
    expect(within(metricItems[2]).getByRole('button')).toHaveClass('hover:bg-amber-50');
    expect(within(metricItems[3]).getByRole('button')).toHaveClass('hover:bg-rose-50');
    expect(within(metricItems[4]).getByRole('button')).toHaveClass('hover:bg-slate-50');
    for (const item of metricItems) {
      expect(within(item).getByRole('button')).toHaveClass('dark:hover:bg-muted');
      expect(within(item).getByRole('button').className).not.toMatch(
        /dark:hover:bg-(emerald|amber|rose|slate)-/,
      );
    }
    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Opciones de exportación' }));
    expect(screen.getByRole('menuitem', { name: 'PDF' })).toHaveClass('hover:bg-muted');
    expect(screen.getByRole('menuitem', { name: 'DOCX' })).toHaveClass('hover:bg-muted');
    fireEvent.click(screen.getByRole('menuitem', { name: 'PDF' }));
    expect(onExport).toHaveBeenLastCalledWith('pdf');
    fireEvent.click(screen.getByRole('button', { name: 'Opciones de exportación' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'DOCX' }));
    expect(onExport).toHaveBeenLastCalledWith('docx');
    rerender(<AuditSummaryMetrics report={report} onExport={onExport} exporting />);
    fireEvent.click(screen.getByRole('button', { name: 'Opciones de exportación' }));
    expect(screen.getByRole('menuitem', { name: 'PDF' })).toBeDisabled();
    expect(screen.getByRole('menuitem', { name: 'DOCX' })).toBeDisabled();
  });

  it('conserva colores de cumplimiento y remediacion sin recuadros', () => {
    const findings = [
      { ...finding, status: 'PASSED' },
      { ...finding, rule_id: 'partial', status: 'PARTIAL' },
      { ...finding, rule_id: 'failed', status: 'FAILED', remediation_cmd: 'config system global', reason: 'Motivo' },
    ] satisfies Finding[];
    render(
      <AuditResultsFilterProvider>
        <AuditSummaryMetrics report={{
          ...report,
          total_passed: 1,
          total_partial: 1,
          total_failed: 1,
          findings,
        }} />
        <AuditFindingsTable findings={findings} />
      </AuditResultsFilterProvider>,
    );
    expect(screen.getByText('Cumple')).toHaveClass('text-emerald-800');
    expect(screen.getByText('Parcial')).toHaveClass('text-amber-600');
    expect(screen.getByText('No cumple')).toHaveClass('text-rose-800');
    const table = screen.getByRole('table');
    expect(table).not.toHaveClass('record-card-table');
    const findingsRegion = screen.getByRole('region', { name: 'Resultados por regla' });
    expect(findingsRegion).toHaveAttribute('tabindex', '0');
    expect(findingsRegion).toHaveClass('border', 'border-ui/60', 'rounded-sm');
    expect(table).toHaveClass('text-xs');
    expect(screen.getByRole('columnheader', { name: 'Opciones' })).toHaveAttribute('scope', 'col');
    const remediation = screen.getByRole('button', { name: 'Remediación' });
    expect(remediation).toHaveClass('text-secondary');
    expect(remediation).not.toHaveClass('border', 'bg-rose-50', 'bg-rose-100', 'rounded-md');
    fireEvent.click(remediation);
    const dialog = screen.getByRole('dialog');
    const dialogContent = within(dialog);
    expect(dialog).toHaveClass('rounded-xl');
    expect(dialogContent.getByText('config system global')).toHaveClass('rounded-lg', 'text-slate-100');
    expect(dialogContent.queryByText('Comando de remediación')).not.toBeInTheDocument();
    expect(dialogContent.queryByRole('button', { name: /copiar/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    fireEvent.click(screen.getByRole('button', { name: /Fallidas:/ }));
    expect(screen.getByRole('button', { name: /Fallidas:/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('PASSED')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Todas' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Evaluadas:/ }));
    expect(screen.getByText('Cumple')).toBeInTheDocument();
  });

  it('usa filas neutras que siguen el tema y conserva los colores de estado en modo oscuro', () => {
    const passedFinding = { ...finding, status: 'PASSED' as const };
    const failedFinding = { ...finding, rule_id: 'failed-rule', status: 'FAILED' as const };
    render(
      <div className="dark">
        <AuditResultsFilterProvider>
          <AuditSummaryMetrics report={{
            ...report,
            total_passed: 1,
            total_failed: 1,
            findings: [passedFinding, failedFinding],
          }} />
          <AuditFindingsTable findings={[passedFinding, failedFinding]} />
        </AuditResultsFilterProvider>
      </div>,
    );

    const summary = screen.getByRole('list', { name: 'Resumen de controles' });
    const resultsRegion = screen.getByRole('region', { name: 'Resultados por regla' });
    const passedRow = screen.getByRole('row', { name: /custom-rule-1/ });
    const failedRow = screen.getByRole('row', { name: /failed-rule/ });

    expect(summary.closest('.audit-control-row-light')).toBeNull();
    expect(resultsRegion).not.toHaveClass('audit-results-light', 'audit-control-row-light');
    expect(passedRow).toHaveClass('bg-emerald-50/70', 'dark:bg-surface', 'dark:hover:bg-muted');
    expect(failedRow).toHaveClass('bg-rose-50/70', 'dark:bg-surface', 'dark:hover:bg-muted');
    expect(screen.getByText('Cumple')).toHaveClass('dark:text-emerald-300');
    expect(screen.getByText('No cumple')).toHaveClass('dark:text-rose-300');
    expect(within(summary).getByRole('button', { name: /Aprobadas:/ }).className).toContain('dark:hover:bg-muted');
  });

  it('no cambia el fondo de evidencia y valor esperado al pasar el cursor', () => {
    render(<AuditFindingsTable findings={[{
      ...finding,
      status: 'FAILED',
      current_value: 'valor actual',
      expected_value: 'valor esperado',
    }]} />);

    for (const cell of screen.getAllByTitle('Haz clic para alternar vista completa')) {
      expect(cell).not.toHaveClass('hover:bg-muted/60', 'transition-colors');
    }
  });

  it('expande evidencia y criterio sin mostrar la descripción del control', () => {
    render(<AuditFindingsTable findings={[{
      ...finding,
      status: 'FAILED',
      current_value: 'valor actual',
      expected_value: 'valor esperado',
      rule_description: 'Descripción del control',
    }]} />);

    const [currentCell, expectedCell] = screen.getAllByTitle('Haz clic para alternar vista completa');
    const currentValue = currentCell.querySelector('div');
    const expectedValue = expectedCell.querySelector('div');

    fireEvent.click(currentCell);

    expect(currentValue).not.toHaveClass('line-clamp-3');
    expect(expectedValue).not.toHaveClass('line-clamp-3');
    expect(screen.queryByText('Descripción del control')).not.toBeInTheDocument();

    fireEvent.click(expectedCell);

    expect(currentValue).toHaveClass('line-clamp-3');
    expect(expectedValue).toHaveClass('line-clamp-3');
    expect(screen.queryByText('Descripción del control')).not.toBeInTheDocument();

    fireEvent.click(expectedCell);

    expect(currentValue).not.toHaveClass('line-clamp-3');
    expect(expectedValue).not.toHaveClass('line-clamp-3');
    expect(screen.queryByText('Descripción del control')).not.toBeInTheDocument();

    fireEvent.click(currentCell);

    expect(currentValue).toHaveClass('line-clamp-3');
    expect(expectedValue).toHaveClass('line-clamp-3');
    expect(screen.queryByText('Descripción del control')).not.toBeInTheDocument();
  });

  it('muestra la evidencia del hallazgo y el rationale después del comando', () => {
    const evaluatedFinding: Finding = {
      ...finding,
      rule_code: '1.2',
      rule_name: 'Control evaluado',
      rule_description: 'Descripción de la evaluación',
      rule_rationale: 'Previene riesgos del sistema.',
      status: 'FAILED',
      observed_summary: 'Configuración observada',
      compliance_criterion: 'Criterio esperado',
      finding_explanation: 'La configuración no cumple.',
      reason: 'Interpretación anterior',
      technical_evidence: 'Evidencia interna del dispositivo',
      remediation_cmd: 'set protection enable',
    };
    render(<AuditFindingsTable findings={[evaluatedFinding]} catalogRules={[{
      id: 'custom-rule-1', code: '1.2', name: 'Control actual',
      description: 'Descripción actual', category: null, standard: null,
      default_severity: 'HIGH', scope: 'VDOM', target_entity: null, compatibility: null,
    }]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Remediación' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByRole('heading', { name: /1\.2.*Control evaluado/ })).toBeInTheDocument();
    const complianceCriterion = dialog.getByText('Criterio esperado');
    const observedEvidence = dialog.getByText(/Evidencia observada:/).closest('p')!;
    const rationale = dialog.getByText('Previene riesgos del sistema.');
    const command = dialog.getByText('set protection enable');
    expect(complianceCriterion.closest('p')?.nextElementSibling).toBe(observedEvidence.closest('p'));
    expect(observedEvidence).toHaveTextContent('Evidencia interna del dispositivo');
    expect(observedEvidence.closest('p')?.nextElementSibling).toBe(command);
    expect(command.nextElementSibling).toBe(rationale);
    expect(dialog.queryByText('Configuración observada')).not.toBeInTheDocument();
    expect(dialog.queryByText('La configuración no cumple.')).not.toBeInTheDocument();
    expect(dialog.queryByText('Interpretación anterior')).not.toBeInTheDocument();
    expect(dialog.queryByText('Motivo del resultado, no rationale')).not.toBeInTheDocument();
    expect(dialog.queryByText('Descripción de la evaluación')).not.toBeInTheDocument();
    expect(dialog.queryByText('Descripción actual')).not.toBeInTheDocument();
    expect(dialog.queryByText(/Justificación:/)).not.toBeInTheDocument();
  });

  it('omite datos secundarios en remediación cuando no hay criterio o rationale', () => {
    render(<AuditFindingsTable findings={[{
      ...finding, rule_code: '1.2', status: 'FAILED', remediation_cmd: 'execute fix',
      reason: 'Motivo del resultado',
    }]} catalogRules={[{
      id: 'custom-rule-1', code: '1.2', name: 'Control',
      description: 'Descripción del catálogo', category: null, standard: null,
      default_severity: 'HIGH', scope: 'VDOM', target_entity: null, compatibility: null,
    }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remediación' }));
    const dialog = within(screen.getByRole('dialog'));
    const command = dialog.getByText('execute fix');
    expect(dialog.queryByText('Descripción del catálogo')).not.toBeInTheDocument();
    expect(dialog.queryByText('Motivo del resultado')).not.toBeInTheDocument();
    expect(dialog.queryByText(/Criterio de cumplimiento:/)).not.toBeInTheDocument();
    expect(dialog.queryByText(/Resultado observado:/)).not.toBeInTheDocument();
    expect(command.nextElementSibling).toBeNull();
    expect(dialog.queryByText('Riesgo / propósito:')).not.toBeInTheDocument();
  });

  it('no inventa descripción ni rationale cuando no hay metadatos de la regla', () => {
    render(<AuditFindingsTable findings={[{
      ...finding, status: 'FAILED', remediation_cmd: 'execute fix', rule_rationale: '   ',
      reason: 'Motivo del resultado',
    }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remediación' }));
    const dialog = within(screen.getByRole('dialog'));
    const command = dialog.getByText('execute fix');
    expect(dialog.queryByText('Motivo del resultado')).not.toBeInTheDocument();
    expect(dialog.queryByText('Sin descripción disponible')).not.toBeInTheDocument();
    expect(command.nextElementSibling).toBeNull();
    expect(dialog.queryByText('Riesgo / propósito:')).not.toBeInTheDocument();
  });
  it('ordena las reglas No Aplican al final de la tabla', () => {
    render(<AuditFindingsTable findings={[
      { ...finding, rule_id: 'not-applicable', status: 'NOT_APPLICABLE' },
      { ...finding, rule_id: 'passed', status: 'PASSED' },
    ]} />);

    const notApplicableRow = screen.getByText('No aplica').closest('tr')!;
    expect(within(notApplicableRow).getByText('No aplica')).toBeInTheDocument();
  });

  it('renders NOT_APPLICABLE findings without the reason/warning box', () => {
    const { container } = render(<AuditFindingsTable findings={[{
      ...finding,
      status: 'NOT_APPLICABLE',
      compliance_score: 0,
      current_value: null,
      reason: 'Fuera del rango de versiones',
      expected_value: 'FortiOS >= 7.4',
    }]} />);

    expect(screen.getByText('No aplica')).toHaveClass('text-secondary', 'font-bold', 'uppercase');
    expect(screen.getByText('No aplica')).not.toHaveClass('border', 'bg-muted', 'rounded');
    expect(screen.getAllByText('No disponible').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Motivo:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/requisitos de compatibilidad/)).not.toBeInTheDocument();
    expect(container.querySelector('.bg-amber-50')).toBeNull();
  });
  it('distinguishes identical rules evaluated in different partitions', () => {
    render(<AuditFindingsTable findings={[
      { ...finding, partition_name: 'root' },
      { ...finding, partition_name: 'CONTABLE' },
      { ...finding, scope: 'GLOBAL', partition_name: null },
    ]} />);
    expect(screen.getByText('root')).toBeInTheDocument();
    expect(screen.getByText('CONTABLE')).toHaveClass('text-purple-700');
    expect(screen.getByText('CONTABLE')).not.toHaveClass('border', 'rounded', 'bg-purple-100');
    expect(screen.getByText('GLOBAL')).toBeInTheDocument();
  });

  it('uses the report partition name without truncating it', () => {
    render(<AuditSummaryMetrics report={report} />);
    expect(screen.getByText('Partición: CONTABLE')).toBeInTheDocument();
    expect(screen.queryByText(/partition-uuid/)).not.toBeInTheDocument();
  });

  it('does not guess unknown scope from a rule ID', () => {
    render(<AuditFindingsTable findings={[{ ...finding, scope: null }]} />);
    expect(screen.getAllByText('No disponible').length).toBeGreaterThan(0);
    expect(screen.queryByText('GLOBAL')).not.toBeInTheDocument();
  });

  it('shows the partition name in history and its detail', async () => {
    vi.mocked(hardeningService.getAuditReports).mockResolvedValue([{
      ...report,
      total_passed: 0,
      total_partial: 2,
      device_id: report.device_id ?? null,
      partition_id: report.partition_id ?? null,
    }]);
    vi.mocked(hardeningService.getAuditReportById).mockResolvedValue(report);
    render(<AuditHistoryTable />);
    expect(await screen.findByText('PARTITION · CONTABLE')).toBeInTheDocument();
    expect(screen.getByText('PARTITION · CONTABLE')).not.toHaveClass('border', 'rounded', 'bg-purple-100');
    expect(screen.getByRole('columnheader', { name: 'Opciones' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Historial de evaluaciones' })).toHaveAttribute('tabindex', '0');
    const reportRow = screen.getByRole('button', { name: 'Ver Detalle' }).closest('tr');
    expect(within(reportRow!).getByText('2', { exact: true })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver Detalle' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Partición: CONTABLE')).toBeInTheDocument();
    expect(within(dialog).getByText('CONTABLE')).toBeInTheDocument();
  });

  it('preserves partition names in consolidated and individual backup results', async () => {
    const rootFinding = { ...finding, partition_name: 'root' };
    const contableFinding = { ...finding, partition_name: 'CONTABLE' };
    const backup: BackupAuditResponse = {
      device_info: {
        model: 'FortiGate', firmware_version: '7.2.8', vdom_enabled: true,
        scope_evaluated: 'FULL_BACKUP', vdom_evaluated: 'ALL',
      },
      score: 100, overall_score: 100, total_passed: 2, total_partial: 0,
      total_failed: 0, total_not_applicable: 0, total_rules_evaluated: 2,
      findings: [rootFinding, contableFinding],
      global_report: {
        score: 100, total_passed: 0, total_failed: 0,
        total_not_applicable: 0, findings: [],
      },
      vdom_reports: ['root', 'CONTABLE'].map((name) => ({
        vdom_name: name, score: 100, total_passed: 1, total_partial: 0,
        total_failed: 0, total_not_applicable: 0,
        findings: [{ ...finding, partition_name: name }],
      })),
    };
    vi.mocked(hardeningService.auditBackupFile).mockResolvedValue(backup);
    const { container } = render(<BackupAuditRunner profiles={[]} />);
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [new File(['config'], 'backup.conf')] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Auditar Archivo' }));
    expect(await screen.findByText('root')).toBeInTheDocument();
    expect(screen.getByText('CONTABLE')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /VDOM: CONTABLE/ }));
    expect(screen.getByText('Partición: CONTABLE')).toBeInTheDocument();
    expect(screen.getByText('CONTABLE')).toBeInTheDocument();
    expect(screen.queryByText('root')).not.toBeInTheDocument();
  });

  it.each(['GLOBAL', 'VDOM'] as const)('labels a single-scope %s backup correctly', async (scope) => {
    const isPartition = scope === 'VDOM';
    vi.mocked(hardeningService.auditBackupFile).mockResolvedValue({
      device_info: {
        model: 'FortiGate', firmware_version: '7.2.8', vdom_enabled: isPartition,
        scope_evaluated: scope, vdom_evaluated: isPartition ? 'CONTABLE' : 'global',
      },
      score: 100, overall_score: 100, total_passed: 1, total_partial: 0,
      total_failed: 0, total_not_applicable: 0, total_rules_evaluated: 1,
      findings: [{
        ...finding, scope, partition_name: isPartition ? 'CONTABLE' : null,
      }],
      vdom_reports: [],
    });
    const { container } = render(<BackupAuditRunner profiles={[]} />);
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [new File(['config'], 'backup.conf')] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Auditar Archivo' }));
    expect(await screen.findByText(
      isPartition ? 'Partición: CONTABLE' : 'Chasis Maestro (Scope GLOBAL)'
    )).toBeInTheDocument();
    expect(screen.getByText(isPartition ? 'CONTABLE' : 'GLOBAL')).toBeInTheDocument();
    expect(screen.queryByText('Dispositivo Completo (Integral)')).not.toBeInTheDocument();
  });
});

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
import { enrichFindings } from '../utils/enrichFindings';
import { buildRuleLookup } from '../utils/ruleOrdering';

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
  total_partial: 0,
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
    fireEvent.click(within(screen.getAllByRole('row')[1]).getAllByRole('cell')[0].querySelector('button')!);
    expect(screen.getByText('Sin descripción disponible').closest('td')).toHaveAttribute('colspan', '5');
  });

  it('shows actual failed checks and their returned values without inventing remediation', () => {
    const failed: Finding = {
      ...finding,
      status: 'FAILED',
      compliance_score: 0,
      details: { finding_translation: 'status: disable' },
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
    expect(screen.getByText('status: disable')).toBeInTheDocument();
    expect(screen.getByText('Fallidas: 1/1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remediación' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Fallidas:/ }));
    expect(screen.getByText('status: disable')).toBeInTheDocument();
  });

  it('keeps the observed result separate from the remediation command', () => {
    const command = 'config system global\n    set protection enable\nend';
    const observed = 'config system global\n    set protection disable\nend';
    render(<AuditFindingsTable findings={[{
      ...finding,
      status: 'FAILED',
      expected_value: 'Protección habilitada',
      remediation_cmd: command,
      details: {
        finding_translation: 'La protección está deshabilitada.',
        evidence_summary: observed,
        evidence: [{
          subject: 'global',
          matched: false,
          observations: [{
            field: 'protection', observed: 'disable', expected: 'enable', matched: false,
          }],
        }],
      },
    }]} />);

    const cells = within(screen.getAllByRole('row')[1]).getAllByRole('cell');
    expect(cells[5]).toHaveTextContent('La protección está deshabilitada.');
    expect(cells[5]).toHaveTextContent('Evidencia observada:');
    expect(cells[5]).toHaveTextContent('protection: disable');
    expect(cells[5].textContent).not.toContain(command);
    expect(cells[5]).not.toHaveTextContent(observed);
    expect(cells[5]).not.toHaveTextContent('enable');
    expect(cells[5]).not.toHaveTextContent('No cumple');
    fireEvent.click(screen.getByRole('button', { name: 'Remediación' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getAllByText('config system global', { exact: false })).toHaveLength(1);
    expect(dialog.queryByText(/Evidencia observada:/)).not.toBeInTheDocument();
  });

  it('shows the backend result and observed configuration', () => {
    const evidence = 'config system global\n    set hostname "FortiGate"\nend';
    render(<AuditFindingsTable findings={[{
      ...finding,
      status: 'FAILED',
      expected_value: 'Configurar un nombre válido',
      details: {
        finding_translation: 'El nombre requiere revisión.',
        evidence_summary: evidence,
      },
    }]} />);

    const cells = within(screen.getAllByRole('row')[1]).getAllByRole('cell');
    expect(cells[5]).toHaveTextContent('El nombre requiere revisión.');
    expect(cells[5].textContent).toContain(evidence);
    expect(cells[6]).toHaveTextContent('Configurar un nombre válido');
  });

  it('shows only observed evidence values without expected values or comparison results', () => {
    render(<AuditFindingsTable findings={[{
      ...finding,
      status: 'FAILED',
      details: {
        summary: 'Política de acceso remoto restringida.',
        finding_translation: 'Resultado legado.',
        evidence_summary: 'Acceso permitido desde una red no confiable.',
        evidence: [{
          subject: 'wan1',
          matched: false,
          observations: [
            { field: 'allowaccess', observed: 'ping', expected: 'https', matched: false },
            { field: 'status', observed: 'up', expected: 'up', matched: true },
          ],
        }],
      },
    }]} />);

    const observedCell = within(screen.getAllByRole('row')[1]).getAllByRole('cell')[5];
    expect(observedCell).toHaveTextContent('Política de acceso remoto restringida.');
    expect(observedCell).not.toHaveTextContent('Resultado legado.');
    expect(observedCell).not.toHaveTextContent('Acceso permitido desde una red no confiable.');
    expect(observedCell).toHaveTextContent('allowaccess: ping');
    expect(observedCell).toHaveTextContent('status: up');
    expect(observedCell).not.toHaveTextContent('https');
    expect(observedCell).not.toHaveTextContent('esperado');
    expect(observedCell).not.toHaveTextContent('Cumple');
  });

  it('identifies firmware defaults without exposing field names or values', () => {
    render(<AuditFindingsTable findings={[{
      ...finding,
      details: { finding_translation: 'Resultado', evidence_summary: 'Configuración' },
      defaulted_fields: { 'system/global.password': 'synthetic-secret' },
    }]} />);

    const observedCell = within(screen.getAllByRole('row')[1]).getAllByRole('cell')[5];
    expect(observedCell).toHaveTextContent('Evidencia observada (configuración predeterminada):');
    expect(observedCell).not.toHaveTextContent('system/global.password');
    expect(observedCell).not.toHaveTextContent('synthetic-secret');
  });

  it('does not mark ordinary evidence as default configuration', () => {
    render(<AuditFindingsTable findings={[{
      ...finding, details: { evidence_summary: 'Configuración observada' },
    }]} />);
    const observedCell = within(screen.getAllByRole('row')[1]).getAllByRole('cell')[5];
    expect(observedCell).toHaveTextContent('Evidencia observada:');
    expect(observedCell).not.toHaveTextContent('configuración predeterminada');
  });

  it('indicates defaults even when separate evidence is unavailable', () => {
    render(<AuditFindingsTable findings={[{
      ...finding,
      details: { finding_translation: 'Resultado' },
      defaulted_fields: { 'system/global.hostname': 'default' },
    }]} />);
    const observedCell = within(screen.getAllByRole('row')[1]).getAllByRole('cell')[5];
    expect(observedCell).toHaveTextContent('Evidencia observada (configuración predeterminada):');
    expect(observedCell).toHaveTextContent('No disponible');
    expect(observedCell).not.toHaveTextContent('system/global.hostname');
  });

  it('does not duplicate evidence that matches the result when defaults apply', () => {
    render(<AuditFindingsTable findings={[{
      ...finding,
      details: { finding_translation: 'Configuración observada', evidence_summary: 'Configuración observada' },
      defaulted_fields: { 'system/global.hostname': 'default' },
    }]} />);
    const observedCell = within(screen.getAllByRole('row')[1]).getAllByRole('cell')[5];
    expect(observedCell).toHaveTextContent('Evidencia observada (configuración predeterminada):');
    expect(within(observedCell).getAllByText('Configuración observada')).toHaveLength(1);
    expect(observedCell).not.toHaveTextContent('No disponible');
  });

  it('does not present a description as the compliance criterion', () => {
    render(<AuditFindingsTable findings={[{
      ...finding, rule_description: 'Descripción del control',
    }]} />);
    const cells = within(screen.getAllByRole('row')[1]).getAllByRole('cell');
    expect(cells[6]).toHaveTextContent('No disponible');
    expect(cells[6]).not.toHaveTextContent('Descripción del control');
  });

  it('expands only the control description and keeps result and criterion truncated', () => {
    render(<AuditFindingsTable findings={[{
      ...finding,
      rule_description: 'Descripción del control',
      expected_value: 'Criterio de cumplimiento',
      details: { summary: 'Resumen del resultado', evidence_summary: 'Evidencia observada' },
    }]} />);

    const row = screen.getAllByRole('row')[1];
    const cells = within(row).getAllByRole('cell');
    const result = cells[5].firstElementChild;
    const criterion = cells[6].firstElementChild;
    const expand = within(cells[0]).getByRole('button');
    expect(result).toHaveClass('line-clamp-3');
    expect(criterion).toHaveClass('line-clamp-3');
    expect(screen.queryByText('Descripción del control')).not.toBeInTheDocument();

    fireEvent.click(expand);
    expect(screen.getByText('Descripción del control')).toBeInTheDocument();
    expect(result).toHaveClass('line-clamp-3');
    expect(criterion).toHaveClass('line-clamp-3');

    fireEvent.click(expand);
    expect(screen.queryByText('Descripción del control')).not.toBeInTheDocument();
    expect(result).toHaveClass('line-clamp-3');
    expect(criterion).toHaveClass('line-clamp-3');
  });

  it('toggles result, evidence and criterion together independently for each finding', () => {
    render(<AuditFindingsTable findings={[
      {
        ...finding, rule_description: 'Descripción', expected_value: 'Criterio',
        details: { summary: 'Resumen', evidence_summary: 'Evidencia' },
      },
      {
        ...finding, rule_id: 'other-rule',
        details: { summary: 'Otro resumen', evidence_summary: 'Otra evidencia' },
      },
    ]} />);

    const first = screen.getByRole('row', { name: /custom-rule-1/ });
    const second = screen.getByRole('row', { name: /other-rule/ });
    const result = within(first).getAllByRole('cell')[5].firstElementChild;
    const criterion = within(first).getAllByRole('cell')[6].firstElementChild!;
    const otherResult = within(second).getAllByRole('cell')[5].firstElementChild;
    const description = within(first).getByRole('button', { name: /custom-rule-1/ });
    const toggle = within(first).getAllByRole('cell')[5].querySelector('[role="button"]')!;
    expect(toggle).toHaveAttribute('tabindex', '0');
    expect(within(first).queryByText(/Ver más|Ver menos/)).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(criterion).toHaveAttribute('aria-expanded', 'true');
    expect(result).not.toHaveClass('line-clamp-3');
    expect(criterion).not.toHaveClass('line-clamp-3');
    expect(result).toHaveTextContent('Resumen');
    expect(result).toHaveTextContent('Evidencia');
    expect(otherResult).toHaveClass('line-clamp-3');
    expect(description).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(description);
    expect(screen.getByText('Descripción')).toBeInTheDocument();
    expect(result).not.toHaveClass('line-clamp-3');
    fireEvent.keyDown(criterion, { key: 'Enter' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(criterion).toHaveAttribute('aria-expanded', 'false');
    expect(result).toHaveClass('line-clamp-3');
    expect(criterion).toHaveClass('line-clamp-3');
    expect(description).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(toggle, { key: ' ' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(result).not.toHaveClass('line-clamp-3');
    expect(criterion).not.toHaveClass('line-clamp-3');
  });

  it('expands a criterion even when there is no result', () => {
    render(<AuditFindingsTable findings={[{ ...finding, expected_value: 'Criterio' }]} />);
    const cells = within(screen.getByRole('row', { name: /custom-rule-1/ })).getAllByRole('cell');
    fireEvent.click(cells[6]);
    expect(cells[5].firstElementChild).not.toHaveClass('line-clamp-3');
    expect(cells[6].firstElementChild).not.toHaveClass('line-clamp-3');
  });

  it('does not invent severity or a score when the API omits them', () => {
    const malformed: Finding[] = JSON.parse('[{"rule_id":"missing","status":"FAILED"}]');
    const [result] = enrichFindings(malformed, buildRuleLookup([]));
    expect(result.severity).toBeUndefined();
    expect(result.compliance_score).toBeUndefined();
    render(<AuditFindingsTable findings={[result]} />);
    const cells = within(screen.getAllByRole('row')[1]).getAllByRole('cell');
    expect(cells[3]).toHaveTextContent('No disponible');
    expect(cells[4]).toHaveTextContent('No disponible');
  });

  it('provides keyboard-accessible sort, expansion and remediation controls', () => {
    render(<AuditFindingsTable findings={[{
      ...finding, status: 'FAILED', remediation_cmd: 'execute fix',
      details: { finding_translation: 'Resultado', evidence_summary: 'Evidencia' },
    }]} />);

    const sort = screen.getByRole('button', { name: /Regla \/ ID/ });
    expect(sort.closest('th')).toHaveAttribute('aria-sort', 'ascending');
    fireEvent.click(sort);
    expect(sort.closest('th')).toHaveAttribute('aria-sort', 'descending');

    const expand = screen.getByRole('button', { name: /custom-rule-1/ });
    expect(expand).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(expand);
    expect(expand).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Evidencia')).toHaveClass('whitespace-pre-wrap');
    expect(screen.getByText('Evidencia')).not.toHaveClass('overflow-x-auto');

    const remediation = screen.getByRole('button', { name: 'Remediación' });
    remediation.focus();
    fireEvent.click(remediation);
    expect(expand).toHaveAttribute('aria-expanded', 'true');
    const dialog = screen.getByRole('dialog', { name: /custom-rule-1/ });
    const close = within(dialog).getByRole('button', { name: 'Cerrar' });
    expect(close).toHaveFocus();
    fireEvent.keyDown(close, { key: 'Tab' });
    expect(close).toHaveFocus();
    const outerEscape = vi.fn();
    document.addEventListener('keydown', outerEscape);
    fireEvent.keyDown(close, { key: 'Escape' });
    document.removeEventListener('keydown', outerEscape);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(remediation).toHaveFocus();
    expect(outerEscape).not.toHaveBeenCalled();
  });

  it('preserves collection indentation and does not repeat identical evidence', () => {
    const evidence = '    edit "zone-1"\n        set intrazone allow\n    next';
    const { rerender } = render(<AuditFindingsTable findings={[{
      ...finding,
      status: 'FAILED',
      details: { evidence_summary: evidence },
    }]} />);

    let observedCell = within(screen.getAllByRole('row')[1]).getAllByRole('cell')[5];
    expect(observedCell.querySelector('.font-mono')?.textContent).toBe(evidence);

    rerender(<AuditFindingsTable findings={[{
      ...finding,
      status: 'FAILED',
      details: { finding_translation: 'Resultado observado', evidence_summary: 'Resultado observado' },
    }]} />);
    observedCell = within(screen.getAllByRole('row')[1]).getAllByRole('cell')[5];
    expect(within(observedCell).getAllByText('Resultado observado')).toHaveLength(1);
  });

  it('uses observed field values when no textual result is available', () => {
    render(<AuditFindingsTable findings={[{
      ...finding,
      status: 'FAILED',
      details: {
        evidence: [{
          matched: false,
          observations: [{ field: 'status', observed: 'disable', matched: false }],
        }],
      },
    }]} />);

    const observedCell = within(screen.getAllByRole('row')[1]).getAllByRole('cell')[5];
    expect(observedCell).toHaveTextContent('status: disable');
    expect(observedCell).not.toHaveTextContent('No disponible');
    expect(observedCell).not.toHaveTextContent('config system global');
  });

  it('does not classify observations without a match result as failed', () => {
    render(<AuditFindingsTable findings={[{
      ...finding,
      status: 'FAILED',
      details: {
        evidence: [{
          observations: [{ field: 'status', observed: 'unknown', matched: null }],
        }],
      },
    }]} />);

    const observedCell = within(screen.getAllByRole('row')[1]).getAllByRole('cell')[5];
    expect(observedCell).toHaveTextContent('No disponible');
    expect(observedCell).not.toHaveTextContent('status: unknown');
  });

  it('uses the not-applicable explanation from the backend template', () => {
    render(<AuditFindingsTable findings={[{
      ...finding,
      status: 'NOT_APPLICABLE',
      details: { finding_translation: 'La versión no admite este control.' },
    }]} />);

    expect(screen.getByText('La versión no admite este control.')).toBeInTheDocument();
  });

  it('shows firmware evidence for incompatible findings', () => {
    render(<AuditFindingsTable findings={[{
      ...finding,
      status: 'NOT_APPLICABLE',
      details: {
        finding_translation: 'Fuera del rango de versiones.',
        evidence_summary: 'Firmware: 7.2.8',
      },
    }]} />);

    const observedCell = within(screen.getAllByRole('row')[1]).getAllByRole('cell')[5];
    expect(observedCell).toHaveTextContent('Fuera del rango de versiones.');
    expect(observedCell).toHaveTextContent('Firmware: 7.2.8');
  });

  it('shows only the control description when expanding a finding', () => {
    render(<AuditFindingsTable findings={[{
      ...finding,
      rule_name: 'Nombre del control',
      rule_description: 'Descripción del control',
      expected_value: 'Criterio esperado',
      rule_rationale: 'Riesgo del control',
      details: { finding_translation: 'Resultado observado', evidence_summary: 'Evidencia técnica' },
    }]} />);

    expect(screen.queryByText('Descripción del control')).not.toBeInTheDocument();
    fireEvent.click(within(screen.getAllByRole('row')[1]).getAllByRole('cell')[0].querySelector('button')!);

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

  it('uses applicable rules as the denominator and shows only the not-applicable count', () => {
    render(<AuditSummaryMetrics report={{
      ...report,
      total_passed: 43,
      total_failed: 61,
      total_not_applicable: 50,
    }} />);

    expect(screen.getByText('Aprobadas: 43/104')).toBeInTheDocument();
    expect(screen.getByText('Fallidas: 61/104')).toBeInTheDocument();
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
      { ...finding, rule_id: 'failed', status: 'FAILED', remediation_cmd: 'config system global', reason: 'Motivo' },
    ] satisfies Finding[];
    render(
      <AuditResultsFilterProvider>
        <AuditSummaryMetrics report={{
          ...report,
          total_passed: 1,
          total_failed: 1,
          findings,
        }} />
        <AuditFindingsTable findings={findings} />
      </AuditResultsFilterProvider>,
    );
    expect(screen.getByText('Cumple')).toHaveClass('text-emerald-800');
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

  it('filters partial findings and keeps remediation separate from the observed result', () => {
    const partial = {
      ...finding, rule_id: 'partial-zone', status: 'PARTIAL' as const,
      compliance_score: 87.5, remediation_cmd: 'set intrazone deny',
      details: { finding_translation: '7/8 zonas cumplen', evidence_summary: 'intrazone allow' },
    };
    const findings = [finding, partial];
    render(
      <AuditResultsFilterProvider>
        <AuditSummaryMetrics report={{ ...report, total_partial: 1, findings }} />
        <AuditFindingsTable findings={findings} />
      </AuditResultsFilterProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Parciales: 1/2' }));
    expect(screen.getByText('Parcial')).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /custom-rule-1/ })).not.toBeInTheDocument();
    expect(screen.getByText('7/8 zonas cumplen')).toBeInTheDocument();
    expect(screen.queryByText('set intrazone deny')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remediación' }));
    expect(within(screen.getByRole('dialog')).getByText('set intrazone deny')).toBeInTheDocument();
  });

  it.each([34.9, (7000 / 20001) * 100])(
    'shows score %s below the partial threshold without rounding it to 35',
    (score) => {
      const findings = [
        { ...finding, rule_id: 'below', status: 'FAILED' as const, compliance_score: score },
        { ...finding, rule_id: 'boundary', status: 'PARTIAL' as const, compliance_score: 35 },
      ];
      render(
        <AuditResultsFilterProvider>
          <AuditSummaryMetrics report={{
            ...report, total_passed: 0, total_partial: 1, total_failed: 1, findings,
          }} />
          <AuditFindingsTable findings={findings} />
        </AuditResultsFilterProvider>,
      );
      const below = screen.getByRole('row', { name: /below/ });
      const boundary = screen.getByRole('row', { name: /boundary/ });
      expect(within(below).getByText('No cumple')).toBeInTheDocument();
      expect(within(below).getByText(`${score}%`)).toBeInTheDocument();
      expect(within(boundary).getByText('Parcial')).toBeInTheDocument();
      expect(within(boundary).getByText('35%')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Fallidas: 1/2' }));
      expect(screen.getByRole('row', { name: /below/ })).toBeInTheDocument();
      expect(screen.queryByRole('row', { name: /boundary/ })).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Parciales: 1/2' }));
      expect(screen.getByRole('row', { name: /boundary/ })).toBeInTheDocument();
      expect(screen.queryByRole('row', { name: /below/ })).not.toBeInTheDocument();
    },
  );

  it('no cambia el fondo de evidencia y valor esperado al pasar el cursor', () => {
    render(<AuditFindingsTable findings={[{
      ...finding,
      status: 'FAILED',
      details: { finding_translation: 'valor actual' },
      expected_value: 'valor esperado',
    }]} />);

    const cells = within(screen.getByRole('row', { name: /custom-rule-1/ })).getAllByRole('cell');
    for (const cell of [cells[5], cells[6]]) {
      expect(cell).not.toHaveClass('hover:bg-muted/60', 'transition-colors');
    }
  });

  it('expands and collapses the control description by clicking its row', () => {
    render(<AuditFindingsTable findings={[{
      ...finding,
      status: 'FAILED',
      details: { finding_translation: 'valor actual' },
      expected_value: 'valor esperado',
      rule_description: 'Descripción del control',
    }]} />);

    const control = screen.getByRole('button', { name: /custom-rule-1/ });
    const cells = within(screen.getByRole('row', { name: /custom-rule-1/ })).getAllByRole('cell');
    const currentCell = cells[5];
    const expectedCell = cells[6];
    const currentValue = currentCell.querySelector('div');
    const expectedValue = expectedCell.querySelector('div');

    expect(control).toHaveAttribute('aria-expanded', 'false');
    expect(currentValue).toHaveClass('line-clamp-3');
    expect(expectedValue).toHaveClass('line-clamp-3');
    expect(screen.queryByText('Descripción del control')).not.toBeInTheDocument();

    fireEvent.click(currentCell);
    expect(control).toHaveAttribute('aria-expanded', 'false');
    expect(currentValue).not.toHaveClass('line-clamp-3');
    expect(expectedValue).not.toHaveClass('line-clamp-3');
    expect(screen.queryByText('Descripción del control')).not.toBeInTheDocument();

    fireEvent.click(expectedCell);
    expect(control).toHaveAttribute('aria-expanded', 'false');
    expect(currentValue).toHaveClass('line-clamp-3');
    expect(expectedValue).toHaveClass('line-clamp-3');

    fireEvent.click(expectedCell);
    expect(control).toHaveAttribute('aria-expanded', 'false');
    expect(currentValue).not.toHaveClass('line-clamp-3');
    expect(expectedValue).not.toHaveClass('line-clamp-3');
    expect(screen.queryByText('Descripción del control')).not.toBeInTheDocument();

    fireEvent.click(control);
    fireEvent.click(screen.getByText('Descripción del control'));
    expect(control).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Descripción del control')).not.toBeInTheDocument();
  });

  it('opens remediation without expanding or collapsing the row', () => {
    render(<AuditFindingsTable findings={[{
      ...finding, status: 'FAILED', remediation_cmd: 'execute fix',
    }]} />);
    const row = screen.getByRole('row', { name: /custom-rule-1/ });
    const control = within(row).getByRole('button', { name: /custom-rule-1/ });
    const remediation = within(row).getByRole('button', { name: 'Remediación' });
    fireEvent.click(remediation);
    expect(control).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cerrar' }));
    fireEvent.click(row);
    expect(control).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(remediation);
    expect(control).toHaveAttribute('aria-expanded', 'true');
  });

  it('expands each control independently', () => {
    const otherFinding = { ...finding, rule_id: 'other-rule' };
    render(<AuditFindingsTable findings={[finding, otherFinding]} />);
    const first = screen.getByRole('button', { name: /custom-rule-1/ });
    const second = screen.getByRole('button', { name: /other-rule/ });
    fireEvent.click(first);
    expect(first).toHaveAttribute('aria-expanded', 'true');
    expect(second).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(second);
    expect(first).toHaveAttribute('aria-expanded', 'true');
    expect(second).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(first);
    expect(first).toHaveAttribute('aria-expanded', 'false');
    expect(second).toHaveAttribute('aria-expanded', 'true');
  });

  it('muestra el criterio y el rationale sin repetir la evidencia en remediación', () => {
    const evaluatedFinding: Finding = {
      ...finding,
      rule_code: '1.2',
      rule_name: 'Control evaluado',
      rule_description: 'Descripción de la evaluación',
      rule_rationale: 'Previene riesgos del sistema.',
      status: 'FAILED',
      expected_value: 'Criterio esperado',
      details: { evidence_summary: 'Evidencia interna del dispositivo' },
      reason: 'Interpretación anterior',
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
    const rationale = dialog.getByText('Previene riesgos del sistema.');
    const command = dialog.getByText('set protection enable');
    expect(complianceCriterion.closest('p')?.nextElementSibling).toBe(command);
    expect(command.nextElementSibling).toBe(rationale);
    expect(dialog.queryByText(/Evidencia observada:/)).not.toBeInTheDocument();
    expect(dialog.queryByText('Evidencia interna del dispositivo')).not.toBeInTheDocument();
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

  it('renders the reason for NOT_APPLICABLE findings without a warning box', () => {
    const { container } = render(<AuditFindingsTable findings={[{
      ...finding,
      status: 'NOT_APPLICABLE',
      compliance_score: 0,
      reason: 'Fuera del rango de versiones',
      expected_value: 'FortiOS >= 7.4',
    }]} />);

    expect(screen.getByText('No aplica')).toHaveClass('text-secondary', 'font-bold', 'uppercase');
    expect(screen.getByText('No aplica')).not.toHaveClass('border', 'bg-muted', 'rounded');
    expect(screen.getByText('Fuera del rango de versiones')).toBeInTheDocument();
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
      total_failed: 2,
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
        score: 100, total_passed: 0, total_partial: 0, total_failed: 0,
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

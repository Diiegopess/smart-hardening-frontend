import { describe, expect, it } from 'vitest';

import {
  buildAuditReportExportPayload,
  buildFullDeviceReportFromSnapshot,
  buildFullDeviceScopeExportPayload,
} from '../auditExport';
import type { Finding, FullDeviceAuditReport } from '../hardening.types';

const finding = (partition_name: string | null): Finding => ({
  rule_id: 'rule',
  rule_rationale: 'Protege el sistema',
  status: 'FAILED',
  severity: 'HIGH',
  compliance_score: 0,
  partition_name,
});

const report: FullDeviceAuditReport = {
  id: 'master',
  device_id: 'device',
  execution_type: 'FULL_STANDARD',
  profile_id: null,
  firmware_version_evaluated: null,
  executed_by: null,
  overall_score: 50,
  executed_at: '2026-01-01T00:00:00Z',
  global_chassis_report: {
    id: 'master',
    execution_type: 'FULL_STANDARD',
    score: 100,
    total_passed: 1,
    total_partial: 0,
    total_failed: 0,
    total_not_applicable: 0,
    executed_at: '2026-01-01T00:00:00Z',
    findings: [finding(null)],
  },
  partition_reports: [
    {
      partition_id: 'p-root',
      report_id: 'master',
      partition_name: 'root',
      score: 0,
      total_passed: 0,
      total_partial: 0,
      total_failed: 1,
      total_not_applicable: 0,
      findings: [finding('root')],
    },
  ],
};

describe('buildFullDeviceScopeExportPayload', () => {
  it.each([
    { globalFindings: [] },
    { globalFindings: [{ ...finding(null), status: 'NOT_APPLICABLE' as const, compliance_score: 100 }] },
  ])(
    'uses the evaluator score for an empty or all-N/A global scope ($globalFindings)',
    ({ globalFindings }) => {
      const rebuilt = buildFullDeviceReportFromSnapshot({
        ...report.global_chassis_report,
        score: 0,
        total_passed: 0,
        total_failed: 1,
        findings: [
          ...globalFindings,
          { ...finding('root'), partition_id: 'p-root' },
        ],
      });

      expect(rebuilt?.overall_score).toBe(0);
      expect(rebuilt?.global_chassis_report.score).toBe(100);
      expect(rebuilt?.partition_reports[0].score).toBe(0);
      expect(buildFullDeviceScopeExportPayload(rebuilt!, 'GLOBAL').score).toBe(100);
    }
  );

  it('counts partial controls and averages their scores when rebuilding a scope', () => {
    const rebuilt = buildFullDeviceReportFromSnapshot({
      ...report.global_chassis_report,
      findings: [
        { ...finding(null), status: 'PASSED', compliance_score: 100 },
        { ...finding(null), status: 'PARTIAL', compliance_score: 50 },
        { ...finding('root'), partition_id: 'p-root' },
      ],
    });

    expect(rebuilt?.global_chassis_report.score).toBe(75);
    expect(rebuilt?.global_chassis_report.total_partial).toBe(1);
    expect(rebuilt?.global_chassis_report.total_failed).toBe(0);
    const payload = buildFullDeviceScopeExportPayload(rebuilt!, 'GLOBAL');
    expect(payload.total_partial).toBe(1);
    expect(payload.sections?.[0].total_partial).toBe(1);
    expect(payload.findings[1].status).toBe('PARTIAL');
  });

  it('exports only the selected partition of the unified master report', () => {
    const payload = buildFullDeviceScopeExportPayload(report, 'p-root');

    expect(payload.score).toBe(0);
    expect(payload.total_failed).toBe(1);
    expect(payload.findings).toEqual([finding('root')]);
    expect(payload.sections?.[0].findings[0].rule_rationale).toBe('Protege el sistema');
    expect(payload.sections?.[0].name).toBe('Partición: root');
  });

  it('exports only the global chassis scope', () => {
    const payload = buildFullDeviceScopeExportPayload(report, 'GLOBAL');

    expect(payload.score).toBe(100);
    expect(payload.findings).toEqual([finding(null)]);
    expect(payload.sections?.[0].name).toBe('Chasis Maestro (Global)');
  });
});

describe('buildAuditReportExportPayload', () => {
  const single = { ...report.global_chassis_report, device_id: 'device', findings: [finding(null)] };

  it('exports a volatile chassis report from in-memory data', () => {
    const payload = buildAuditReportExportPayload(single);

    expect(payload).toMatchObject({ id: 'master', device_id: 'device', score: 100, total_passed: 1 });
    expect(payload.findings).toHaveLength(1);
    expect(payload.sections?.[0].findings[0].rule_rationale).toBe('Protege el sistema');
    expect(payload.sections?.map((section) => section.name)).toEqual(['Chasis Maestro (Global)']);
  });

  it('names the section after the evaluated partition', () => {
    const payload = buildAuditReportExportPayload({ ...single, partition_name: 'CONTABLE' });

    expect(payload.sections?.[0].name).toBe('Partición: CONTABLE');
  });
});
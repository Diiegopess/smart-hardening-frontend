import type {
  AuditReport,
  AuditReportExportPayload,
  BackupAuditResponse,
  ExecutionType,
  Finding,
  FullDeviceAuditReport,
  PartitionAuditSummary,
} from './hardening.types';

// Replica el cálculo del evaluador: promedio de cumplimiento excluyendo N/A (0 si no hay evaluables).
const summarizeScopeFindings = (findings: Finding[]) => {
  const evaluable = findings.filter((finding) => finding.status !== 'NOT_APPLICABLE');
  const score = evaluable.length
    ? Math.round(
        (evaluable.reduce((total, finding) => total + (finding.compliance_score ?? 0), 0) /
          evaluable.length) *
          100
      ) / 100
    : 0;
  return {
    score,
    total_passed: findings.filter((finding) => finding.status === 'PASSED').length,
    total_partial: findings.filter((finding) => finding.status === 'PARTIAL').length,
    total_failed: findings.filter((finding) => finding.status === 'FAILED').length,
    total_not_applicable: findings.filter((finding) => finding.status === 'NOT_APPLICABLE').length,
  };
};

/**
 * Reconstruye la vista por ámbitos (chasis GLOBAL + particiones) de un reporte maestro persistido,
 * agrupando sus hallazgos por `partition_id`. Retorna null si el reporte no contiene particiones.
 */
export const buildFullDeviceReportFromSnapshot = (
  report: AuditReport
): FullDeviceAuditReport | null => {
  const partitions = new Map<string, { name: string; findings: Finding[] }>();
  const globalFindings: Finding[] = [];

  for (const finding of report.findings) {
    if (!finding.partition_id) {
      globalFindings.push(finding);
      continue;
    }
    const entry = partitions.get(finding.partition_id) ?? {
      name: finding.partition_name || finding.partition_id,
      findings: [],
    };
    entry.findings.push(finding);
    partitions.set(finding.partition_id, entry);
  }

  if (partitions.size === 0) return null;

  const partitionReports: PartitionAuditSummary[] = [...partitions.entries()]
    .map(([partitionId, { name, findings }]) => ({
      partition_id: partitionId,
      report_id: report.id,
      partition_name: name,
      ...summarizeScopeFindings(findings),
      findings,
    }))
    .sort((a, b) => a.partition_name.localeCompare(b.partition_name));

  return {
    id: report.id,
    device_id: report.device_id ?? '',
    execution_type: report.execution_type,
    profile_id: report.profile_id ?? null,
    firmware_version_evaluated: report.firmware_version_evaluated ?? null,
    overall_score: report.score,
    global_chassis_report: {
      ...report,
      partition_id: null,
      partition_name: null,
      ...summarizeScopeFindings(globalFindings),
      findings: globalFindings,
    },
    partition_reports: partitionReports,
    executed_at: report.executed_at,
    executed_by: report.executed_by ?? null,
  };
};

export const buildFullDeviceExportPayload = (
  report: FullDeviceAuditReport
): AuditReportExportPayload => {
  const global = report.global_chassis_report;
  const sections = [
    {
      name: 'Chasis Maestro (Global)',
      score: global.score,
      total_passed: global.total_passed,
      total_partial: global.total_partial ?? 0,
      total_failed: global.total_failed,
      total_not_applicable: global.total_not_applicable,
      findings: global.findings,
    },
    ...report.partition_reports.map((partition) => ({
      name: `Partición: ${partition.partition_name}`,
      score: partition.score,
      total_passed: partition.total_passed,
      total_partial: partition.total_partial ?? 0,
      total_failed: partition.total_failed,
      total_not_applicable: partition.total_not_applicable,
      findings: partition.findings,
    })),
  ];
  const findings = sections.flatMap((section) => section.findings);

  return {
    id: report.id,
    device_id: report.device_id,
    execution_type: report.execution_type,
    profile_id: report.profile_id,
    firmware_version_evaluated: report.firmware_version_evaluated,
    score: report.overall_score,
    total_passed: sections.reduce((total, section) => total + section.total_passed, 0),
    total_partial: sections.reduce((total, section) => total + (section.total_partial ?? 0), 0),
    total_failed: sections.reduce((total, section) => total + section.total_failed, 0),
    total_not_applicable: sections.reduce(
      (total, section) => total + section.total_not_applicable,
      0
    ),
    executed_at: report.executed_at,
    findings,
    sections,
  };
};

/**
 * Exporta un único ámbito (chasis GLOBAL o una partición) de la auditoría integral.
 * La auditoría integral no se persiste, por lo que se exporta desde los datos en memoria.
 */
export const buildFullDeviceScopeExportPayload = (
  report: FullDeviceAuditReport,
  scope: 'GLOBAL' | string
): AuditReportExportPayload => {
  const partition =
    scope === 'GLOBAL'
      ? undefined
      : report.partition_reports.find((item) => item.partition_id === scope);
  const section = partition ?? report.global_chassis_report;

  return {
    id: report.id,
    device_id: report.device_id,
    execution_type: report.execution_type,
    profile_id: report.profile_id,
    firmware_version_evaluated: report.firmware_version_evaluated,
    score: section.score,
    total_passed: section.total_passed,
    total_partial: section.total_partial ?? 0,
    total_failed: section.total_failed,
    total_not_applicable: section.total_not_applicable,
    executed_at: report.executed_at,
    findings: section.findings,
    sections: [
      {
        name: partition ? `Partición: ${partition.partition_name}` : 'Chasis Maestro (Global)',
        score: section.score,
        total_passed: section.total_passed,
        total_partial: section.total_partial ?? 0,
        total_failed: section.total_failed,
        total_not_applicable: section.total_not_applicable,
        findings: section.findings,
      },
    ],
  };
};

/**
 * Exporta un reporte de un único ámbito (chasis o partición) desde los datos en memoria.
 * Las auditorías del módulo Hardening son volátiles: no existe fila en BD para exportar por ID.
 */
export const buildAuditReportExportPayload = (report: AuditReport): AuditReportExportPayload => {
  const totals = {
    score: report.score,
    total_passed: report.total_passed,
    total_partial: report.total_partial ?? 0,
    total_failed: report.total_failed,
    total_not_applicable: report.total_not_applicable,
  };
  return {
    id: report.id,
    device_id: report.device_id ?? null,
    execution_type: report.execution_type,
    profile_id: report.profile_id ?? null,
    firmware_version_evaluated: report.firmware_version_evaluated ?? null,
    ...totals,
    executed_at: report.executed_at,
    findings: report.findings,
    sections: [
      {
        name: report.partition_name
          ? `Partición: ${report.partition_name}`
          : 'Chasis Maestro (Global)',
        ...totals,
        findings: report.findings,
      },
    ],
  };
};

export const buildBackupExportPayload = (
  result: BackupAuditResponse,
  fileName: string,
  executionType: ExecutionType,
  profileId?: string
): AuditReportExportPayload => {
  const global = result.global_report;
  const vdomReports = result.vdom_reports ?? [];
  const sections = global && vdomReports.length
    ? [
        {
          name: 'Chasis Maestro (Global)',
          score: global.score,
          total_passed: global.total_passed,
          total_partial: global.total_partial ?? 0,
          total_failed: global.total_failed,
          total_not_applicable: global.total_not_applicable,
          findings: global.findings,
        },
        ...vdomReports.map((vdom) => ({
          name: `VDOM: ${vdom.vdom_name}`,
          score: vdom.score,
          total_passed: vdom.total_passed,
          total_partial: vdom.total_partial ?? 0,
          total_failed: vdom.total_failed,
          total_not_applicable: vdom.total_not_applicable,
          findings: vdom.findings,
        })),
      ]
    : [];

  return {
    id: `backup_${Date.now()}`,
    device_name: result.device_info.model || fileName,
    execution_type: executionType,
    profile_id: profileId,
    score: result.overall_score ?? result.score,
    total_passed: result.total_passed,
    total_partial: result.total_partial,
    total_failed: result.total_failed,
    total_not_applicable: result.total_not_applicable,
    executed_at: new Date().toISOString(),
    findings: result.findings,
    sections: sections.length ? sections : undefined,
  };
};

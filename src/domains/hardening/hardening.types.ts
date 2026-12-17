export const ExecutionType = {
  FULL_STANDARD: 'FULL_STANDARD',
  ASSIGNED_PROFILE: 'ASSIGNED_PROFILE',
  CUSTOM_ADHOC: 'CUSTOM_ADHOC',
} as const;

export type ExecutionType = (typeof ExecutionType)[keyof typeof ExecutionType];

export const FindingStatus = {
  PASSED: 'PASSED',
  PARTIAL: 'PARTIAL',
  FAILED: 'FAILED',
  NOT_APPLICABLE: 'NOT_APPLICABLE',
} as const;

export type FindingStatus = (typeof FindingStatus)[keyof typeof FindingStatus];

export const RuleSeverity = {
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
  CRITICAL: 'CRITICAL',
} as const;

export type RuleSeverity = (typeof RuleSeverity)[keyof typeof RuleSeverity];

export const RuleScope = {
  GLOBAL: 'GLOBAL',
  PARTITION: 'PARTITION',
  VDOM: 'VDOM',
} as const;

export type RuleScope = (typeof RuleScope)[keyof typeof RuleScope];

export const ProfileCategory = {
  COMPLIANCE: 'compliance',
  THREAT_CAMPAIGN: 'threat_campaign',
  CUSTOM: 'custom',
} as const;

export type ProfileCategory =
  (typeof ProfileCategory)[keyof typeof ProfileCategory];

export type ExportFormat = 'pdf' | 'docx';
export type JsonObject = Record<string, unknown>;

export interface BaseAuditPayload {
  execution_type?: ExecutionType;
  profile_id?: string | null;
  adhoc_rule_ids?: string[] | null;
  standard?: string | null;
  raw_config?: unknown;
}

export interface DeviceAuditPayload extends BaseAuditPayload {
  device_id: string;
}

export interface PartitionAuditPayload extends BaseAuditPayload {
  partition_id: string;
}

export interface FullDeviceAuditPayload extends BaseAuditPayload {
  device_id: string;
  include_partition_ids?: string[] | null;
}

/** Origen de la configuración evaluada: API en vivo o archivo .conf cargado. */
export type AuditSource = 'LIVE' | 'BACKUP';

interface BaseBackupAuditPayload {
  file: File;
  profile_id?: string | null;
  standard?: string | null;
  adhoc_rule_ids?: string[] | null;
}

/** Auditoría volátil de un dispositivo registrado (chasis + VDOMs del archivo); no genera historial. */
export interface DeviceBackupAuditPayload extends BaseBackupAuditPayload {
  device_id: string;
}

/** Auditoría volátil de una única partición del dispositivo registrado; no genera historial. */
export interface PartitionBackupAuditPayload extends BaseBackupAuditPayload {
  partition_id: string;
}

export interface AuditExecutionPayload extends BaseAuditPayload {
  device_id?: string | null;
  partition_id?: string | null;
  target_scope?: string | null;
  connection_data?: JsonObject | null;
}

export interface Finding {
  /** UUID de la regla viva; null si la regla o su perfil fueron eliminados. */
  rule_id: string | null;
  /** Código funcional de la regla (p. ej. CIS-1.1), conservado en el historial. */
  rule_code?: string | null;
  scope?: RuleScope | null;
  /** Partición del hallazgo dentro del reporte maestro; null = chasis global. */
  partition_id?: string | null;
  partition_name?: string | null;
  rule_name?: string | null;
  rule_description?: string | null;
  rule_rationale?: string | null;
  status: FindingStatus;
  severity: RuleSeverity;
  compliance_score: number;
  expected_value?: string | null;
  remediation_cmd?: string | null;
  defaulted_fields?: Record<string, unknown>;
  category?: string | null;
  reason?: string | null;
  details?: FindingDetails | null;
}

export interface FindingObservation {
  field?: string | null;
  expected?: string | null;
  observed?: string | null;
  matched?: boolean | null;
}

export interface FindingEvidenceGroup {
  subject?: string | null;
  subject_label?: string | null;
  matched?: boolean | null;
  observations: FindingObservation[];
}

export interface FindingDetails extends JsonObject {
  evidence?: FindingEvidenceGroup[];
  summary?: string;
  finding_translation?: string;
  evidence_summary?: string;
}

export interface AuditReport {
  id: string;
  device_id?: string | null;
  partition_id?: string | null;
  partition_name?: string | null;
  execution_type: ExecutionType;
  profile_id?: string | null;
  profile_name?: string | null;
  firmware_version_evaluated?: string | null;
  score: number;
  total_passed: number;
  total_partial: number;
  total_failed: number;
  total_not_applicable: number;
  executed_at: string;
  executed_by?: string | null;
  findings: Finding[];
}

export interface SystemProfileSnapshot {
  profile_id: string;
  profile_name: string;
  standard: string;
  snapshot: AuditReport | null;
}

export interface SystemProfileAuditResult {
  report_id: string;
  profile_id: string;
  profile_name: string;
  score: number;
}

export interface AuditReportListItem {
  id: string;
  device_id: string | null;
  partition_id: string | null;
  partition_name?: string | null;
  execution_type: ExecutionType;
  profile_id?: string | null;
  profile_name?: string | null;
  score: number;
  total_passed: number;
  total_partial: number;
  total_failed: number;
  total_not_applicable: number;
  executed_at: string;
}

export interface PartitionAuditSummary {
  partition_id: string;
  /** ID del reporte maestro unificado del dispositivo (compartido por todas las particiones). */
  report_id: string;
  partition_name: string;
  score: number;
  total_passed: number;
  total_partial: number;
  total_failed: number;
  total_not_applicable: number;
  findings: Finding[];
}

export interface FullDeviceAuditReport {
  id: string;
  device_id: string;
  execution_type: ExecutionType;
  profile_id: string | null;
  firmware_version_evaluated: string | null;
  overall_score: number;
  global_chassis_report: AuditReport;
  partition_reports: PartitionAuditSummary[];
  executed_at: string;
  executed_by: string | null;
}

export interface AuditReportExportSection {
  name: string;
  score: number;
  total_passed: number;
  total_partial: number;
  total_failed: number;
  total_not_applicable: number;
  findings: Finding[];
}

export interface AuditReportExportPayload {
  id: string;
  device_id?: string | null;
  device_name?: string | null;
  execution_type: ExecutionType;
  profile_id?: string | null;
  firmware_version_evaluated?: string | null;
  score: number;
  total_passed: number;
  total_partial: number;
  total_failed: number;
  total_not_applicable: number;
  executed_at: string;
  findings: Finding[];
  sections?: AuditReportExportSection[];
}

export interface RuleCatalogItem {
  /** UUID de la regla (propiedad de un único perfil). */
  id: string;
  /** Código funcional de la regla; puede repetirse entre perfiles. */
  code: string;
  profile_id?: string;
  profile_name?: string | null;
  name: string;
  description: string | null;
  category: string | null;
  standard: string | null;
  default_severity: RuleSeverity | null;
  scope: RuleScope | null;
  target_entity: string | null;
  is_enabled?: boolean;
  compatibility: JsonObject | null;
  rationale?: string | null;
}

export interface RuleGroupResponse {
  category: string;
  count: number;
  rules: RuleCatalogItem[];
}

export interface HardeningProfile {
  id: string;
  name: string;
  description: string | null;
  standard: string;
  is_default: boolean;
  code: string | null;
  version: string | null;
  target_platform: string | null;
  category: string | null;
  profile_type: string | null;
  is_enabled?: boolean;
  rules: RuleCatalogItem[];
}

/** Origen de los perfiles que muestra cada pestaña: base del sistema o campañas importadas. */
export type ProfileListFilter = 'system' | 'campaign';

export interface FetchReportsParams {
  device_id?: string;
  partition_id?: string;
  limit?: number;
  offset?: number;
}

export type BackupFinding = Finding;

export interface BackupDeviceInfo extends JsonObject {
  model: string;
  firmware_version: string;
  build?: string | null;
  vdom_enabled: boolean;
  vdom_evaluated?: string | null;
  scope_evaluated?: 'GLOBAL' | 'VDOM' | 'FULL_BACKUP' | null;
}

export interface BackupScopeReport extends JsonObject {
  score: number;
  total_passed: number;
  total_partial: number;
  total_failed: number;
  total_not_applicable: number;
  findings: BackupFinding[];
}

export interface BackupVDOMSummary {
  vdom_name: string;
  score: number;
  total_passed: number;
  total_partial: number;
  total_failed: number;
  total_not_applicable: number;
  findings: BackupFinding[];
}

export interface BackupAuditResponse {
  device_info: BackupDeviceInfo;
  score: number;
  overall_score: number | null;
  total_passed: number;
  total_partial: number;
  total_failed: number;
  total_not_applicable: number;
  total_rules_evaluated: number;
  findings: BackupFinding[];
  global_report?: BackupScopeReport | null;
  vdom_reports: BackupVDOMSummary[];
}

export interface BackupAuditMultipartFields {
  file: File;
  profile_id?: string;
  standard?: string;
  vdom?: string;
  is_global?: boolean;
  adhoc_rule_ids?: string[];
}

export interface HardeningRuleItem {
  /** Código funcional de la regla (no su UUID). */
  id: string;
  title: string;
  description?: string | null;
  severity?: RuleSeverity;
  scope?: RuleScope;
  entity: string;
  fields?: string[];
  entities?: string[];
  quantifier?: 'all' | 'any';
  logic?: 'AND' | 'OR';
  checks: JsonObject[];
  where?: JsonObject;
  precondition?: JsonObject;
  require_non_empty?: boolean;
  aggregation?: string | null;
  requirement?: string | null;
  output_template?: JsonObject;
  min_version?: string | null;
  max_version?: string | null;
  remediation?: string | null;
  rationale?: string | null;
  category?: string | null;
  compatibility?: JsonObject | null;
}

export interface HardeningRuleDetail extends HardeningRuleItem {
  /** UUID de la regla. */
  database_id: string;
  profile_id: string;
  severity: RuleSeverity;
  scope: RuleScope;
  is_enabled?: boolean;
}

export interface HardeningProfileDetail {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  version: string;
  target_platform: string;
  category: string;
  standard: string;
  profile_type: 'SYSTEM' | 'CUSTOM';
  is_enabled?: boolean;
  created_at: string;
  updated_at: string;
  rules: HardeningRuleDetail[];
}

export interface HardeningProfileImportPayload {
  name: string;
  code: string;
  standard?: string | null;
  description?: string | null;
  version?: string;
  target_platform?: string;
  category?: ProfileCategory;
  rules: HardeningRuleItem[];
}

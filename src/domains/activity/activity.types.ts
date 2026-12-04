/**
 * API response for append-only activity log records.
 * The backend rejects UPDATE and DELETE; clients should treat these as immutable.
 */
export interface ActivityLogResponse {
  readonly id: string;
  readonly event_id: string | null;
  readonly event_type: string;
  readonly user_id: string | null;
  readonly ip_address: string | null;
  readonly user_agent: string | null;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly created_at: string;
}

export interface ActivityLogQueryParams {
  skip?: number;
  limit?: number;
  event_type?: string;
  user_id?: string;
  from_date?: string;
  to_date?: string;
}

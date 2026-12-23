import type { EntityId, Report } from './transit';
export interface AdminReport extends Report {
  is_hidden: boolean;
  stop_name: string;
  stop_mode: string;
  abuse_flag_count: number;
  needs_review: boolean;
  needs_review_reason: string | null;
  resolved_at: string | null;
  hidden_reason: string | null;
}
export interface ModerationLog {
  id: EntityId;
  report_id: EntityId;
  created_at: string;
  action: string;
  actor: string;
  reason: string | null;
}
export interface SourceMetadata {
  cached?: boolean;
  error?: string;
  last_verified_at: string | null;
  coverage: { total_routes: number; total_stops: number; total_transfers: number; by_mode: Record<string, { routes: number; stops: number }> };
  sources: { code: string; status: string; service_label: string; source_name: string; source_url: string | null; license: string | null; verified_at: string | null; coverage_notes: string | null; doc_path: string | null }[];
}

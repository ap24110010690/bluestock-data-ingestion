export type DatasetStatus = 'SUCCESS' | 'FAILED' | 'NOT LOADED';
export type ValidationStatus = 'PASS' | 'PASS WITH WARNINGS' | 'FAILED' | 'UNAVAILABLE' | 'INFO' | 'WARNING';

export interface DatasetInfo {
  index: string;
  key: string;
  canonical_filename: string;
  display_name: string;
  description: string;
  status: DatasetStatus;
  actual_filename: string | null;
  file_path: string | null;
  file_size_bytes: number;
  ingestion_timestamp: string | null;
  rows: number;
  columns: number;
  shape: [number, number];
  column_names: string[];
  dtypes: Record<string, string>;
  missing_values: Record<string, number>;
  total_missing_values: number;
  duplicate_rows: number;
  unique_values: Record<string, number>;
  memory_usage_bytes: number;
  memory_usage_mb: number;
  head: Record<string, unknown>[];
  preview_rows?: Record<string, unknown>[];
  preview_limit?: number;
  error: string | null;
}

export interface IngestionActivityEntry {
  timestamp: string;
  dataset_key: string;
  canonical_filename: string;
  actual_filename: string | null;
  status: string;
  rows: number;
  columns: number;
  message: string | null;
}

export interface DatasetsResponse {
  status: string;
  message?: string;
  expected_datasets: number;
  loaded_count: number;
  failed_count: number;
  not_loaded_count: number;
  total_rows: number;
  total_columns: number;
  last_ingestion_timestamp: string | null;
  raw_datasets_dir: string;
  datasets: DatasetInfo[];
  activity_log: IngestionActivityEntry[];
}

export interface NavSchemeSummary {
  scheme_code: string;
  label: string;
  scheme_name: string;
  fund_house: string | null;
  scheme_category: string | null;
  scheme_type: string | null;
  latest_nav: number | null;
  latest_nav_date: string | null;
  latest_iso_date?: string | null;
  previous_nav: number | null;
  previous_nav_date: string | null;
  nav_change: number | null;
  pct_change: number | null;
  total_records: number;
  skipped_invalid_records: number;
  json_saved: boolean;
  csv_saved: boolean;
  json_file?: string;
  csv_file?: string | null;
  last_fetch_timestamp: string | null;
  last_attempt_timestamp: string | null;
  fetch_status: 'SUCCESS' | 'FAILED' | 'NOT FETCHED';
  error: string | null;
  has_cached_data: boolean;
}

export interface NavHistoryPoint {
  date: string;
  iso_date: string;
  nav: number;
}

export interface NavSchemeDetail extends NavSchemeSummary {
  history: NavHistoryPoint[];
}

export interface NavSchemesResponse {
  status: string;
  message?: string;
  total_target_schemes: number;
  schemes_with_data: number;
  fetched_success_count: number;
  failed_count: number;
  last_batch_fetch_timestamp: string | null;
  schemes: NavSchemeSummary[];
}

export interface DistributionBucket {
  name: string;
  count: number;
}

export interface DimensionAnalysis {
  available: boolean;
  column_name: string | null;
  unique_count: number;
  unique_values: string[];
  distribution: DistributionBucket[];
  message: string | null;
}

export interface FundMasterAnalysisResponse {
  available: boolean;
  status: string;
  actual_filename?: string;
  analysis_timestamp: string;
  message?: string;
  total_rows?: number;
  columns?: string[];
  detected_columns?: Record<string, string | null>;
  total_unique_scheme_codes?: number | null;
  fund_houses?: DimensionAnalysis;
  categories?: DimensionAnalysis;
  sub_categories?: DimensionAnalysis;
  risk_grades?: DimensionAnalysis;
  table_columns?: string[];
  schemes?: Record<string, string | null>[];
  amfi_explanation: string;
}

export interface ValidationCheckItem {
  check_id: string;
  label: string;
  count: number;
  status: ValidationStatus;
  detail: string;
  sample_codes?: string[];
}

export interface ValidationMetrics {
  total_records_checked: number;
  fund_master_rows: number;
  nav_history_rows: number;
  total_unique_fund_master_schemes: number;
  total_unique_nav_history_schemes: number;
  valid_matched_scheme_codes: number;
  missing_from_nav_history_count: number;
  extra_in_nav_history_count: number;
  duplicate_fund_master_schemes_count: number;
  missing_scheme_codes_count: number;
  missing_nav_values_count: number;
  invalid_nav_values_count: number;
  invalid_nav_dates_count: number;
  duplicate_nav_records_count: number;
}

export interface ValidationReportResponse {
  available: boolean;
  overall_validation_status: ValidationStatus;
  validation_timestamp: string;
  message?: string;
  missing_datasets?: string[];
  fund_master_file?: string;
  nav_history_file?: string;
  detected_columns?: Record<string, string | null>;
  metrics: ValidationMetrics | null;
  checks: ValidationCheckItem[];
  missing_from_nav_history?: string[];
  extra_in_nav_history?: string[];
  duplicate_fund_master_codes?: string[];
}

export interface OverviewResponse {
  status: string;
  kpis: {
    expected_datasets: number;
    datasets_loaded: number;
    datasets_failed: number;
    datasets_not_loaded: number;
    total_records: number;
    total_columns: number;
    total_fund_houses: number | null;
    total_schemes: number | null;
    nav_schemes_fetched: number;
    nav_target_schemes: number;
    data_quality_status: ValidationStatus;
    last_ingestion_timestamp: string | null;
    last_nav_fetch_timestamp: string | null;
  };
  datasets: DatasetInfo[];
  activity_log: IngestionActivityEntry[];
  fund_master: {
    available: boolean;
    status: string;
    message?: string;
    categories: DimensionAnalysis | null;
    risk_grades: DimensionAnalysis | null;
  };
  nav_schemes: NavSchemeSummary[];
  validation: {
    available: boolean;
    overall_validation_status: ValidationStatus;
    validation_timestamp: string | null;
    metrics: ValidationMetrics | null;
  };
}

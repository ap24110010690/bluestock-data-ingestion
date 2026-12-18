import json
import logging
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent
RAW_DATASETS_DIR = PROJECT_ROOT / "data" / "raw" / "datasets"
PROCESSED_DIR = PROJECT_ROOT / "data" / "processed"
REPORTS_DIR = PROJECT_ROOT / "reports"
INGESTION_LOG_PATH = PROCESSED_DIR / "ingestion_log.json"
INSPECTION_JSON_PATH = REPORTS_DIR / "dataset_inspection_report.json"
INSPECTION_TXT_PATH = REPORTS_DIR / "dataset_inspection_report.txt"
INSPECTION_CSV_PATH = REPORTS_DIR / "dataset_inspection_summary.csv"

EXPECTED_DATASETS: List[Dict[str, str]] = [
    {
        "index": "01",
        "key": "01_fund_master",
        "canonical_filename": "01_fund_master.csv",
        "display_name": "Fund Master",
        "short_slug": "fund_master",
        "description": "Master mutual fund scheme catalog, AMFI codes, fund houses, categories, and risk grades.",
    },
    {
        "index": "02",
        "key": "02_nav_history",
        "canonical_filename": "02_nav_history.csv",
        "display_name": "NAV History",
        "short_slug": "nav_history",
        "description": "Historical Net Asset Value records mapped to AMFI scheme codes and valuation dates.",
    },
    {
        "index": "03",
        "key": "03_aum_by_fund_house",
        "canonical_filename": "03_aum_by_fund_house.csv",
        "display_name": "AUM by Fund House",
        "short_slug": "aum_by_fund_house",
        "description": "Assets Under Management aggregated by Asset Management Company (AMC).",
    },
    {
        "index": "04",
        "key": "04_monthly_sip_inflows",
        "canonical_filename": "04_monthly_sip_inflows.csv",
        "display_name": "Monthly SIP Inflows",
        "short_slug": "monthly_sip_inflows",
        "description": "Monthly Systematic Investment Plan contribution inflows across periods.",
    },
    {
        "index": "05_category_inflows",
        "index": "05",
        "key": "05_category_inflows",
        "canonical_filename": "05_category_inflows.csv",
        "display_name": "Category Inflows",
        "short_slug": "category_inflows",
        "description": "Net fund inflows segmented by mutual fund category.",
    },
    {
        "index": "06",
        "key": "06_industry_folio_count",
        "canonical_filename": "06_industry_folio_count.csv",
        "display_name": "Industry Folio Count",
        "short_slug": "industry_folio_count",
        "description": "Investor folio count metrics across mutual fund categories and periods.",
    },
    {
        "index": "07",
        "key": "07_scheme_performance",
        "canonical_filename": "07_scheme_performance.csv",
        "display_name": "Scheme Performance",
        "short_slug": "scheme_performance",
        "description": "Trailing return and performance metrics by mutual fund scheme.",
    },
    {
        "index": "08",
        "key": "08_investor_transactions",
        "canonical_filename": "08_investor_transactions.csv",
        "display_name": "Investor Transactions",
        "short_slug": "investor_transactions",
        "description": "Mutual fund purchase, redemption, and SIP transaction records.",
    },
    {
        "index": "09",
        "key": "09_portfolio_holdings",
        "canonical_filename": "09_portfolio_holdings.csv",
        "display_name": "Portfolio Holdings",
        "short_slug": "portfolio_holdings",
        "description": "Underlying equity and debt security allocations held by mutual fund schemes.",
    },
    {
        "index": "10",
        "key": "10_benchmark_indices",
        "canonical_filename": "10_benchmark_indices.csv",
        "display_name": "Benchmark Indices",
        "short_slug": "benchmark_indices",
        "description": "Market benchmark index series (e.g., NIFTY 50, BSE Sensex) for performance comparison.",
    },
]

# Clean any stray keys in EXPECTED_DATASETS
for _d in EXPECTED_DATASETS:
    _d.pop("05_category_inflows", None)


def _project_relative_path(path: Path) -> str:
    """Return a project-relative path when possible (Python 3.7+ compatible)."""
    try:
        return str(path.resolve().relative_to(PROJECT_ROOT.resolve()))
    except ValueError:
        return str(path)


def ensure_directories() -> None:
    RAW_DATASETS_DIR.mkdir(parents=True, exist_ok=True)
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def _json_safe_value(val: Any) -> Any:
    if val is None:
        return None
    if isinstance(val, (float, np.floating)):
        if np.isnan(val) or np.isinf(val):
            return None
        return float(val)
    if isinstance(val, (int, np.integer)):
        return int(val)
    if isinstance(val, (bool, np.bool_)):
        return bool(val)
    if isinstance(val, (pd.Timestamp, datetime)):
        return val.isoformat()
    if pd.isna(val):
        return None
    return str(val) if not isinstance(val, (str, int, float, bool)) else val


def _df_head_records(df: pd.DataFrame, n: int = 5) -> List[Dict[str, Any]]:
    head_df = df.head(n)
    records: List[Dict[str, Any]] = []
    for _, row in head_df.iterrows():
        record = {str(col): _json_safe_value(row[col]) for col in head_df.columns}
        records.append(record)
    return records


def identify_dataset_key(filename: str) -> Optional[str]:
    """
    Identify which canonical dataset (01..10) a filename corresponds to.
    Supports:
    - Canonical filenames: 01_fund_master.csv
    - Mentor timestamp-prefixed filenames:
      e.g. 20250315_103000_01_fund_master.csv, 1741234567_01_fund_master.csv,
           2025-03-15_10-30_fund_master.csv, upload_20250315_01_fund_master.csv
    """
    lower_name = Path(filename).name.lower()
    if not lower_name.endswith(".csv"):
        return None

    stem = lower_name[:-4]
    # Strip common leading timestamp prefixes like 20250315_123456_, 1740000000-, etc.
    cleaned = re.sub(r"^(?:upload_)?(?:\d{4}[-_]?\d{2}[-_]?\d{2}|\d{8,14})(?:[-_T]\d{2}[-_]?\d{2}[-_]?\d{2})?[-_]+", "", stem)

    for ds in EXPECTED_DATASETS:
        key = ds["key"].lower()
        slug = ds["short_slug"].lower()
        idx = ds["index"].lower()
        if stem == key or cleaned == key:
            return ds["key"]
        if stem.endswith(key) or cleaned.endswith(key):
            return ds["key"]
        if re.search(rf"(?:^|[_-]){idx}[_-]{slug}(?:$|[_-])", stem):
            return ds["key"]
        if re.search(rf"(?:^|[_-]){slug}(?:$|[_-])", cleaned):
            return ds["key"]
    return None


def resolve_dataset_file(dataset_key_or_name: str) -> Optional[Path]:
    """Locate the raw CSV file in data/raw/datasets/ matching canonical or timestamp-prefixed names."""
    ensure_directories()
    target_key = identify_dataset_key(dataset_key_or_name)
    if not target_key:
        # Try matching directly as key
        for ds in EXPECTED_DATASETS:
            if dataset_key_or_name in (ds["key"], ds["canonical_filename"], ds["short_slug"]):
                target_key = ds["key"]
                break
    if not target_key:
        return None

    ds_meta = next((d for d in EXPECTED_DATASETS if d["key"] == target_key), None)
    if not ds_meta:
        return None

    canonical_path = RAW_DATASETS_DIR / ds_meta["canonical_filename"]
    if canonical_path.is_file():
        return canonical_path

    candidates: List[Path] = []
    for p in RAW_DATASETS_DIR.iterdir():
        if p.is_file() and p.suffix.lower() == ".csv":
            if identify_dataset_key(p.name) == target_key:
                candidates.append(p)

    if not candidates:
        return None
    # Prefer the most recently modified matching file
    candidates.sort(key=lambda item: item.stat().st_mtime, reverse=True)
    return candidates[0]


def read_csv_safely(file_path: Path) -> Tuple[Optional[pd.DataFrame], Optional[str]]:
    """Read a CSV file safely with encoding fallback and validation."""
    if not file_path.exists():
        return None, f"File does not exist: {file_path.name}"
    if file_path.stat().st_size == 0:
        return None, f"CSV file is empty (0 bytes): {file_path.name}"

    last_error = None
    for encoding in ("utf-8", "utf-8-sig", "latin-1"):
        try:
            df = pd.read_csv(file_path, encoding=encoding)
            if df.columns.size == 0:
                return None, f"CSV file contains no columns: {file_path.name}"
            return df, None
        except pd.errors.EmptyDataError:
            return None, f"CSV file contains no parseable data: {file_path.name}"
        except UnicodeDecodeError as exc:
            last_error = f"Encoding error ({encoding}): {exc}"
            continue
        except pd.errors.ParserError as exc:
            return None, f"Malformed CSV format in {file_path.name}: {exc}"
        except Exception as exc:
            return None, f"Failed to read {file_path.name}: {exc}"
    return None, last_error or f"Unable to decode {file_path.name}"


def _append_activity_log(entries: List[Dict[str, Any]]) -> None:
    ensure_directories()
    existing: List[Dict[str, Any]] = []
    if INGESTION_LOG_PATH.exists():
        try:
            existing = json.loads(INGESTION_LOG_PATH.read_text(encoding="utf-8"))
            if not isinstance(existing, list):
                existing = []
        except Exception:
            existing = []
    combined = entries + existing
    INGESTION_LOG_PATH.write_text(
        json.dumps(combined[:100], indent=2), encoding="utf-8"
    )


def get_activity_log() -> List[Dict[str, Any]]:
    ensure_directories()
    if not INGESTION_LOG_PATH.exists():
        return []
    try:
        data = json.loads(INGESTION_LOG_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def inspect_single_dataset(
    ds_meta: Dict[str, str],
    print_terminal: bool = True,
    write_processed: bool = True,
) -> Dict[str, Any]:
    """Load, inspect, and summarize a single dataset without altering raw originals."""
    file_path = resolve_dataset_file(ds_meta["key"])
    now_iso = utc_now_iso()

    if file_path is None:
        if print_terminal:
            print(f"\n[{ds_meta['canonical_filename']}] STATUS: NOT LOADED (file not found in {RAW_DATASETS_DIR})")
        return {
            "index": ds_meta["index"],
            "key": ds_meta["key"],
            "canonical_filename": ds_meta["canonical_filename"],
            "display_name": ds_meta["display_name"],
            "description": ds_meta["description"],
            "status": "NOT LOADED",
            "actual_filename": None,
            "file_path": None,
            "file_size_bytes": 0,
            "ingestion_timestamp": None,
            "rows": 0,
            "columns": 0,
            "shape": [0, 0],
            "column_names": [],
            "dtypes": {},
            "missing_values": {},
            "total_missing_values": 0,
            "duplicate_rows": 0,
            "unique_values": {},
            "memory_usage_bytes": 0,
            "memory_usage_mb": 0.0,
            "head": [],
            "error": f"Expected CSV file '{ds_meta['canonical_filename']}' not found in data/raw/datasets/.",
        }

    df, err = read_csv_safely(file_path)
    if err is not None or df is None:
        if print_terminal:
            print(f"\n[{ds_meta['canonical_filename']}] STATUS: FAILED -> {err}")
        return {
            "index": ds_meta["index"],
            "key": ds_meta["key"],
            "canonical_filename": ds_meta["canonical_filename"],
            "display_name": ds_meta["display_name"],
            "description": ds_meta["description"],
            "status": "FAILED",
            "actual_filename": file_path.name,
            "file_path": _project_relative_path(file_path),
            "file_size_bytes": file_path.stat().st_size if file_path.exists() else 0,
            "ingestion_timestamp": now_iso,
            "rows": 0,
            "columns": 0,
            "shape": [0, 0],
            "column_names": [],
            "dtypes": {},
            "missing_values": {},
            "total_missing_values": 0,
            "duplicate_rows": 0,
            "unique_values": {},
            "memory_usage_bytes": 0,
            "memory_usage_mb": 0.0,
            "head": [],
            "error": err,
        }

    # Print required diagnostics in Python terminal
    if print_terminal:
        print(f"\n=== Dataset {ds_meta['index']}: {ds_meta['canonical_filename']} (Actual file: {file_path.name}) ===")
        print(df.shape)
        print(df.dtypes)
        print(df.head())

    missing_map = {str(col): int(df[col].isna().sum()) for col in df.columns}
    unique_map = {str(col): int(df[col].nunique(dropna=True)) for col in df.columns}
    dtype_map = {str(col): str(df[col].dtype) for col in df.columns}
    mem_bytes = int(df.memory_usage(deep=True).sum())
    dup_count = int(df.duplicated().sum())

    if write_processed:
        processed_path = PROCESSED_DIR / ds_meta["canonical_filename"]
        df.to_csv(processed_path, index=False)

    return {
        "index": ds_meta["index"],
        "key": ds_meta["key"],
        "canonical_filename": ds_meta["canonical_filename"],
        "display_name": ds_meta["display_name"],
        "description": ds_meta["description"],
        "status": "SUCCESS",
        "actual_filename": file_path.name,
        "file_path": _project_relative_path(file_path),
        "file_size_bytes": int(file_path.stat().st_size),
        "ingestion_timestamp": now_iso,
        "rows": int(df.shape[0]),
        "columns": int(df.shape[1]),
        "shape": [int(df.shape[0]), int(df.shape[1])],
        "column_names": [str(c) for c in df.columns],
        "dtypes": dtype_map,
        "missing_values": missing_map,
        "total_missing_values": int(sum(missing_map.values())),
        "duplicate_rows": dup_count,
        "unique_values": unique_map,
        "memory_usage_bytes": mem_bytes,
        "memory_usage_mb": round(mem_bytes / (1024 * 1024), 4),
        "head": _df_head_records(df, 5),
        "error": None,
    }


def _save_inspection_reports(summary_payload: Dict[str, Any]) -> None:
    ensure_directories()
    INSPECTION_JSON_PATH.write_text(
        json.dumps(summary_payload, indent=2), encoding="utf-8"
    )

    lines: List[str] = [
        "======================================================================",
        "BLUESTOCK MF ANALYTICS - DATASET INSPECTION REPORT",
        "======================================================================",
        f"Generated Timestamp (UTC): {summary_payload['last_ingestion_timestamp']}",
        f"Expected Datasets:         {summary_payload['expected_datasets']}",
        f"Successfully Loaded:       {summary_payload['loaded_count']}",
        f"Failed Datasets:           {summary_payload['failed_count']}",
        f"Not Loaded Datasets:       {summary_payload['not_loaded_count']}",
        f"Total Rows Ingested:       {summary_payload['total_rows']}",
        f"Total Columns Observed:    {summary_payload['total_columns']}",
        "======================================================================",
        "",
    ]

    csv_rows: List[Dict[str, Any]] = []
    for ds in summary_payload["datasets"]:
        lines.append(
            f"[{ds['index']}] {ds['canonical_filename']} | Status: {ds['status']} | Actual File: {ds['actual_filename'] or 'N/A'}"
        )
        if ds["status"] == "SUCCESS":
            lines.append(
                f"    Shape: ({ds['rows']}, {ds['columns']}) | Duplicates: {ds['duplicate_rows']} | Total Missing: {ds['total_missing_values']} | Memory: {ds['memory_usage_mb']} MB"
            )
            lines.append(f"    Columns: {', '.join(ds['column_names'])}")
            lines.append(f"    Missing Values per Column: {json.dumps(ds['missing_values'])}")
        else:
            lines.append(f"    Note/Error: {ds['error']}")
        lines.append("")

        csv_rows.append(
            {
                "index": ds["index"],
                "canonical_filename": ds["canonical_filename"],
                "display_name": ds["display_name"],
                "status": ds["status"],
                "actual_filename": ds["actual_filename"] or "",
                "rows": ds["rows"],
                "columns": ds["columns"],
                "total_missing_values": ds["total_missing_values"],
                "duplicate_rows": ds["duplicate_rows"],
                "memory_usage_mb": ds["memory_usage_mb"],
                "ingestion_timestamp": ds["ingestion_timestamp"] or "",
                "error": ds["error"] or "",
            }
        )

    INSPECTION_TXT_PATH.write_text("\n".join(lines), encoding="utf-8")
    pd.DataFrame(csv_rows).to_csv(INSPECTION_CSV_PATH, index=False)


def load_all_datasets(record_log: bool = True, print_terminal: bool = True) -> Dict[str, Any]:
    """Scan and load all 10 expected datasets from data/raw/datasets/."""
    ensure_directories()
    results: List[Dict[str, Any]] = []
    log_entries: List[Dict[str, Any]] = []
    run_timestamp = utc_now_iso()

    for ds_meta in EXPECTED_DATASETS:
        item = inspect_single_dataset(
            ds_meta, print_terminal=print_terminal, write_processed=True
        )
        results.append(item)
        if record_log:
            log_entries.append(
                {
                    "timestamp": run_timestamp,
                    "dataset_key": item["key"],
                    "canonical_filename": item["canonical_filename"],
                    "actual_filename": item["actual_filename"],
                    "status": item["status"],
                    "rows": item["rows"],
                    "columns": item["columns"],
                    "message": (
                        f"Ingested {item['rows']} rows x {item['columns']} cols from {item['actual_filename']}"
                        if item["status"] == "SUCCESS"
                        else item["error"]
                    ),
                }
            )

    if record_log and log_entries:
        _append_activity_log(log_entries)

    loaded_count = sum(1 for r in results if r["status"] == "SUCCESS")
    failed_count = sum(1 for r in results if r["status"] == "FAILED")
    not_loaded_count = sum(1 for r in results if r["status"] == "NOT LOADED")
    total_rows = sum(r["rows"] for r in results if r["status"] == "SUCCESS")
    total_columns = sum(r["columns"] for r in results if r["status"] == "SUCCESS")

    payload: Dict[str, Any] = {
        "expected_datasets": len(EXPECTED_DATASETS),
        "loaded_count": loaded_count,
        "failed_count": failed_count,
        "not_loaded_count": not_loaded_count,
        "total_rows": total_rows,
        "total_columns": total_columns,
        "last_ingestion_timestamp": run_timestamp,
        "raw_datasets_dir": _project_relative_path(RAW_DATASETS_DIR),
        "datasets": results,
        "activity_log": get_activity_log(),
    }
    _save_inspection_reports(payload)
    return payload


def get_datasets_overview() -> Dict[str, Any]:
    """Return latest dataset state by inspecting existing report or scanning directory."""
    ensure_directories()
    return load_all_datasets(record_log=False, print_terminal=False)


def inspect_dataset_by_name(dataset_name: str, limit: int = 100) -> Dict[str, Any]:
    """Inspect a specific dataset by key, canonical filename, or short slug."""
    ensure_directories()
    target_key = identify_dataset_key(
        dataset_name if dataset_name.lower().endswith(".csv") else f"{dataset_name}.csv"
    )
    ds_meta = None
    for d in EXPECTED_DATASETS:
        if dataset_name in (d["key"], d["canonical_filename"], d["short_slug"], d["index"]):
            ds_meta = d
            break
    if ds_meta is None and target_key is not None:
        ds_meta = next((d for d in EXPECTED_DATASETS if d["key"] == target_key), None)

    if ds_meta is None:
        raise ValueError(f"Unknown dataset identifier: {dataset_name}")

    summary = inspect_single_dataset(ds_meta, print_terminal=False, write_processed=False)
    if summary["status"] == "SUCCESS":
        file_path = resolve_dataset_file(ds_meta["key"])
        if file_path is not None:
            df, err = read_csv_safely(file_path)
            if df is not None and err is None:
                safe_limit = max(1, min(int(limit), 500))
                summary["preview_rows"] = _df_head_records(df, safe_limit)
                summary["preview_limit"] = safe_limit
    else:
        summary["preview_rows"] = []
        summary["preview_limit"] = 0
    return summary


def save_uploaded_csv(filename: str, content_bytes: bytes, dataset_override: Optional[str] = None) -> Dict[str, Any]:
    """
    Save an uploaded CSV file safely into data/raw/datasets/ without overwriting existing originals.
    """
    ensure_directories()
    safe_name = Path(filename).name
    if not safe_name.lower().endswith(".csv"):
        raise ValueError("Only .csv files are supported.")
    if not content_bytes:
        raise ValueError("Uploaded file is empty (0 bytes).")

    matched_key = dataset_override or identify_dataset_key(safe_name)
    if matched_key:
        ds_meta = next((d for d in EXPECTED_DATASETS if d["key"] == matched_key), None)
        if ds_meta and dataset_override:
            # Ensure filename carries the target dataset identifier if user explicitly selected a slot
            if identify_dataset_key(safe_name) != matched_key:
                safe_name = f"{ds_meta['key']}__{safe_name}"

    target_path = RAW_DATASETS_DIR / safe_name
    if target_path.exists():
        # Never overwrite original dataset files
        ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
        stem = target_path.stem
        target_path = RAW_DATASETS_DIR / f"{ts}_{stem}.csv"

    target_path.write_bytes(content_bytes)

    # Validate & inspect the uploaded file
    df, err = read_csv_safely(target_path)
    now_iso = utc_now_iso()
    if err is not None or df is None:
        _append_activity_log(
            [
                {
                    "timestamp": now_iso,
                    "dataset_key": matched_key or "unclassified",
                    "canonical_filename": safe_name,
                    "actual_filename": target_path.name,
                    "status": "FAILED",
                    "rows": 0,
                    "columns": 0,
                    "message": f"Uploaded {target_path.name} failed CSV validation: {err}",
                }
            ]
        )
        return {
            "status": "FAILED",
            "actual_filename": target_path.name,
            "matched_dataset_key": matched_key,
            "error": err,
        }

    if matched_key:
        ds_meta = next((d for d in EXPECTED_DATASETS if d["key"] == matched_key), None)
        if ds_meta:
            df.to_csv(PROCESSED_DIR / ds_meta["canonical_filename"], index=False)

    _append_activity_log(
        [
            {
                "timestamp": now_iso,
                "dataset_key": matched_key or "unclassified",
                "canonical_filename": (
                    next((d["canonical_filename"] for d in EXPECTED_DATASETS if d["key"] == matched_key), safe_name)
                ),
                "actual_filename": target_path.name,
                "status": "SUCCESS",
                "rows": int(df.shape[0]),
                "columns": int(df.shape[1]),
                "message": f"Uploaded and ingested {target_path.name} ({df.shape[0]} rows x {df.shape[1]} cols)",
            }
        ]
    )

    return {
        "status": "SUCCESS",
        "actual_filename": target_path.name,
        "matched_dataset_key": matched_key,
        "rows": int(df.shape[0]),
        "columns": int(df.shape[1]),
        "ingestion_timestamp": now_iso,
    }


def get_inspection_report() -> Dict[str, Any]:
    """Return saved inspection report or generate fresh inspection."""
    ensure_directories()
    if INSPECTION_JSON_PATH.exists():
        try:
            return json.loads(INSPECTION_JSON_PATH.read_text(encoding="utf-8"))
        except Exception:
            pass
    return load_all_datasets(record_log=False, print_terminal=False)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    summary = load_all_datasets(record_log=True, print_terminal=True)
    print(
        f"\nIngestion Complete: {summary['loaded_count']}/{summary['expected_datasets']} loaded, "
        f"{summary['failed_count']} failed, {summary['not_loaded_count']} not loaded."
    )

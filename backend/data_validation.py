import json
import logging
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import pandas as pd

from data_ingestion import (
    REPORTS_DIR,
    ensure_directories,
    read_csv_safely,
    resolve_dataset_file,
    utc_now_iso,
)

logger = logging.getLogger(__name__)

DATA_QUALITY_CSV_PATH = REPORTS_DIR / "data_quality_report.csv"
DATA_QUALITY_TXT_PATH = REPORTS_DIR / "data_quality_summary.txt"
DATA_QUALITY_JSON_PATH = REPORTS_DIR / "data_quality_report.json"


def _normalize_col(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", str(name).strip().lower()).strip("_")


def _detect_column(columns: List[str], candidates: List[str], substrings: List[str]) -> Optional[str]:
    norm_map = {_normalize_col(c): c for c in columns}
    for cand in candidates:
        if cand in norm_map:
            return norm_map[cand]
    for norm_col, orig_col in norm_map.items():
        if any(sub in norm_col for sub in substrings):
            return orig_col
    return None


def _clean_scheme_code_series(series: pd.Series) -> pd.Series:
    """Normalize scheme code strings cleanly (strip whitespace and trailing .0 from numeric imports)."""
    def _norm(val: Any) -> Optional[str]:
        if pd.isna(val):
            return None
        s = str(val).strip()
        if s == "" or s.lower() in {"nan", "none", "null", "na"}:
            return None
        if re.fullmatch(r"\d+\.0+", s):
            s = s.split(".")[0]
        return s

    return series.map(_norm)


def _is_valid_date_value(val: Any) -> bool:
    if pd.isna(val):
        return False
    s = str(val).strip()
    if s == "" or s.lower() in {"nan", "none", "null", "nat"}:
        return False
    # Try common mutual fund date formats first (ISO, DD-MM-YYYY, DD/MM/YYYY, YYYY/MM/DD)
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%Y/%m/%d", "%d-%b-%Y", "%d %b %Y"):
        try:
            datetime.strptime(s, fmt)
            return True
        except ValueError:
            continue
    try:
        parsed = pd.to_datetime(s, errors="raise")
        return not pd.isna(parsed)
    except Exception:
        return False


def run_amfi_validation() -> Dict[str, Any]:
    """
    Compare 01_fund_master.csv against 02_nav_history.csv, perform all 10 required data quality checks,
    and save reports/data_quality_report.csv and reports/data_quality_summary.txt.
    """
    ensure_directories()
    run_timestamp = utc_now_iso()

    fm_path = resolve_dataset_file("01_fund_master")
    nav_path = resolve_dataset_file("02_nav_history")

    if fm_path is None or nav_path is None:
        missing_parts = []
        if fm_path is None:
            missing_parts.append("01_fund_master.csv")
        if nav_path is None:
            missing_parts.append("02_nav_history.csv")
        msg = (
            f"Validation cannot run because required dataset(s) are not loaded: {', '.join(missing_parts)}. "
            "Place them in data/raw/datasets/ or upload via Data Ingestion."
        )
        unavailable_payload = {
            "available": False,
            "overall_validation_status": "UNAVAILABLE",
            "validation_timestamp": run_timestamp,
            "message": msg,
            "missing_datasets": missing_parts,
            "metrics": None,
            "checks": [],
        }
        DATA_QUALITY_JSON_PATH.write_text(json.dumps(unavailable_payload, indent=2), encoding="utf-8")
        return unavailable_payload

    fm_df, fm_err = read_csv_safely(fm_path)
    nav_df, nav_err = read_csv_safely(nav_path)

    if fm_err or fm_df is None or nav_err or nav_df is None:
        err_msg = f"Failed reading validation inputs. Fund Master: {fm_err or 'OK'}; NAV History: {nav_err or 'OK'}"
        error_payload = {
            "available": False,
            "overall_validation_status": "FAILED",
            "validation_timestamp": run_timestamp,
            "message": err_msg,
            "metrics": None,
            "checks": [],
        }
        DATA_QUALITY_JSON_PATH.write_text(json.dumps(error_payload, indent=2), encoding="utf-8")
        return error_payload

    fm_cols = [str(c) for c in fm_df.columns]
    nav_cols = [str(c) for c in nav_df.columns]

    fm_scheme_col = _detect_column(
        fm_cols,
        ["scheme_code", "amfi_scheme_code", "amfi_code", "scheme_id", "code"],
        ["scheme_code", "amfi", "scheme_id"],
    )
    nav_scheme_col = _detect_column(
        nav_cols,
        ["scheme_code", "amfi_scheme_code", "amfi_code", "scheme_id", "code"],
        ["scheme_code", "amfi", "scheme_id"],
    )
    nav_value_col = _detect_column(
        nav_cols,
        ["nav", "nav_value", "net_asset_value", "close_nav", "latest_nav", "price"],
        ["nav", "asset_value"],
    )
    nav_date_col = _detect_column(
        nav_cols,
        ["nav_date", "date", "as_of_date", "valuation_date", "price_date", "record_date"],
        ["date"],
    )

    if fm_scheme_col is None or nav_scheme_col is None:
        missing_cols = []
        if fm_scheme_col is None:
            missing_cols.append(f"scheme_code column in {fm_path.name} (columns found: {fm_cols})")
        if nav_scheme_col is None:
            missing_cols.append(f"scheme_code column in {nav_path.name} (columns found: {nav_cols})")
        err_msg = "Unable to locate scheme code column(s): " + "; ".join(missing_cols)
        error_payload = {
            "available": False,
            "overall_validation_status": "FAILED",
            "validation_timestamp": run_timestamp,
            "message": err_msg,
            "detected_columns": {
                "fund_master_scheme_col": fm_scheme_col,
                "nav_history_scheme_col": nav_scheme_col,
                "nav_value_col": nav_value_col,
                "nav_date_col": nav_date_col,
            },
            "metrics": None,
            "checks": [],
        }
        DATA_QUALITY_JSON_PATH.write_text(json.dumps(error_payload, indent=2), encoding="utf-8")
        return error_payload

    # Clean scheme codes
    fm_codes = _clean_scheme_code_series(fm_df[fm_scheme_col])
    nav_codes = _clean_scheme_code_series(nav_df[nav_scheme_col])

    # 6. Missing scheme codes
    fm_missing_code_count = int(fm_codes.isna().sum())
    nav_missing_code_count = int(nav_codes.isna().sum())
    total_missing_scheme_codes = fm_missing_code_count + nav_missing_code_count

    # Valid non-null sets
    fm_valid_codes = fm_codes.dropna()
    nav_valid_codes = nav_codes.dropna()

    fm_unique_set = set(fm_valid_codes.tolist())
    nav_unique_set = set(nav_valid_codes.tolist())

    # 1 & 2. Unique counts
    total_unique_fm = len(fm_unique_set)
    total_unique_nav = len(nav_unique_set)

    # 3. In fund master but missing from NAV history
    missing_from_nav = sorted(fm_unique_set - nav_unique_set)
    # 4. Extra codes in NAV history not in fund master
    extra_in_nav = sorted(nav_unique_set - fm_unique_set)
    # Matched valid scheme codes
    matched_codes = sorted(fm_unique_set & nav_unique_set)

    # 5. Duplicate scheme codes in fund master
    fm_dup_mask = fm_valid_codes.duplicated(keep=False)
    fm_duplicate_rows_count = int(fm_valid_codes.duplicated(keep="first").sum())
    fm_duplicate_codes = sorted(set(fm_valid_codes[fm_dup_mask].tolist()))

    # 7 & 8. Missing NAV values & Invalid/non-numeric NAV values
    missing_nav_values_count = 0
    invalid_nav_values_count = 0
    non_positive_nav_count = 0
    if nav_value_col is not None:
        raw_nav = nav_df[nav_value_col]
        is_blank_nav = raw_nav.isna() | (raw_nav.astype(str).str.strip() == "") | (
            raw_nav.astype(str).str.strip().str.lower().isin(["nan", "none", "null", "na"])
        )
        missing_nav_values_count = int(is_blank_nav.sum())

        non_blank_nav = raw_nav[~is_blank_nav]
        numeric_nav = pd.to_numeric(non_blank_nav, errors="coerce")
        non_numeric_count = int(numeric_nav.isna().sum())
        non_positive_nav_count = int((numeric_nav <= 0).sum()) if not numeric_nav.dropna().empty else 0
        invalid_nav_values_count = non_numeric_count + non_positive_nav_count

    # 9. Invalid NAV dates
    invalid_nav_dates_count = 0
    missing_nav_dates_count = 0
    if nav_date_col is not None:
        raw_dates = nav_df[nav_date_col]
        is_blank_date = raw_dates.isna() | (raw_dates.astype(str).str.strip() == "") | (
            raw_dates.astype(str).str.strip().str.lower().isin(["nan", "none", "null", "nat"])
        )
        missing_nav_dates_count = int(is_blank_date.sum())
        valid_date_mask = raw_dates[~is_blank_date].map(_is_valid_date_value)
        invalid_nav_dates_count = int((~valid_date_mask).sum()) + missing_nav_dates_count

    # 10. Duplicate NAV records (scheme_code + nav_date if available, else full row)
    if nav_date_col is not None:
        dup_key_df = pd.DataFrame(
            {
                "scheme_code": nav_codes,
                "nav_date": nav_df[nav_date_col].astype(str).str.strip(),
            }
        )
        # Only count rows with non-null scheme_code as key duplicates
        non_null_key_df = dup_key_df[dup_key_df["scheme_code"].notna()]
        duplicate_nav_records_count = int(non_null_key_df.duplicated().sum())
    else:
        duplicate_nav_records_count = int(nav_df.duplicated().sum())

    total_records_checked = int(len(fm_df) + len(nav_df))

    # Determine overall validation status with explicit rationale
    critical_issues = (
        total_missing_scheme_codes
        + fm_duplicate_rows_count
        + missing_nav_values_count
        + invalid_nav_values_count
        + invalid_nav_dates_count
        + duplicate_nav_records_count
    )
    coverage_gaps = len(missing_from_nav) + len(extra_in_nav)

    if critical_issues > 0:
        overall_status = "FAILED"
    elif coverage_gaps > 0:
        overall_status = "PASS WITH WARNINGS"
    else:
        overall_status = "PASS"

    checks: List[Dict[str, Any]] = [
        {
            "check_id": "total_unique_fund_master_schemes",
            "label": "Total Unique Scheme Codes in Fund Master",
            "count": total_unique_fm,
            "status": "INFO",
            "detail": f"Detected column '{fm_scheme_col}' in {fm_path.name}.",
        },
        {
            "check_id": "total_unique_nav_history_schemes",
            "label": "Total Unique Scheme Codes in NAV History",
            "count": total_unique_nav,
            "status": "INFO",
            "detail": f"Detected column '{nav_scheme_col}' in {nav_path.name}.",
        },
        {
            "check_id": "matched_scheme_codes",
            "label": "Valid Matched Scheme Codes (Master & NAV History)",
            "count": len(matched_codes),
            "status": "PASS" if len(matched_codes) > 0 else "WARNING",
            "detail": "Scheme codes present in both 01_fund_master.csv and 02_nav_history.csv.",
        },
        {
            "check_id": "missing_from_nav_history",
            "label": "Fund Master Schemes Missing from NAV History",
            "count": len(missing_from_nav),
            "status": "WARNING" if len(missing_from_nav) > 0 else "PASS",
            "detail": (
                "Present in fund master without corresponding records in 02_nav_history.csv (missing coverage; not automatically marked invalid AMFI codes)."
                if len(missing_from_nav) > 0
                else "All fund master scheme codes have NAV history coverage."
            ),
            "sample_codes": missing_from_nav[:50],
        },
        {
            "check_id": "extra_in_nav_history",
            "label": "Extra Scheme Codes in NAV History Not in Fund Master",
            "count": len(extra_in_nav),
            "status": "WARNING" if len(extra_in_nav) > 0 else "PASS",
            "detail": (
                "Present in 02_nav_history.csv without a matching entry in 01_fund_master.csv."
                if len(extra_in_nav) > 0
                else "No orphan scheme codes found in NAV history."
            ),
            "sample_codes": extra_in_nav[:50],
        },
        {
            "check_id": "duplicate_fund_master_schemes",
            "label": "Duplicate Scheme Codes in Fund Master",
            "count": fm_duplicate_rows_count,
            "status": "FAILED" if fm_duplicate_rows_count > 0 else "PASS",
            "detail": (
                f"{fm_duplicate_rows_count} duplicate row(s) across {len(fm_duplicate_codes)} scheme code(s)."
                if fm_duplicate_rows_count > 0
                else "All scheme codes in fund master are unique."
            ),
            "sample_codes": fm_duplicate_codes[:50],
        },
        {
            "check_id": "missing_scheme_codes",
            "label": "Missing / Null Scheme Codes",
            "count": total_missing_scheme_codes,
            "status": "FAILED" if total_missing_scheme_codes > 0 else "PASS",
            "detail": f"Fund Master missing: {fm_missing_code_count}, NAV History missing: {nav_missing_code_count}.",
        },
        {
            "check_id": "missing_nav_values",
            "label": "Missing NAV Values",
            "count": missing_nav_values_count,
            "status": (
                "UNAVAILABLE"
                if nav_value_col is None
                else ("FAILED" if missing_nav_values_count > 0 else "PASS")
            ),
            "detail": (
                f"Checked column '{nav_value_col}' in {nav_path.name}."
                if nav_value_col is not None
                else "No NAV value column detected in 02_nav_history.csv."
            ),
        },
        {
            "check_id": "invalid_nav_values",
            "label": "Invalid or Non-Numeric / Non-Positive NAV Values",
            "count": invalid_nav_values_count,
            "status": (
                "UNAVAILABLE"
                if nav_value_col is None
                else ("FAILED" if invalid_nav_values_count > 0 else "PASS")
            ),
            "detail": (
                f"Non-numeric or <= 0 NAV records in column '{nav_value_col}'."
                if nav_value_col is not None
                else "No NAV value column detected in 02_nav_history.csv."
            ),
        },
        {
            "check_id": "invalid_nav_dates",
            "label": "Invalid or Missing NAV Dates",
            "count": invalid_nav_dates_count,
            "status": (
                "UNAVAILABLE"
                if nav_date_col is None
                else ("FAILED" if invalid_nav_dates_count > 0 else "PASS")
            ),
            "detail": (
                f"Checked column '{nav_date_col}' in {nav_path.name}."
                if nav_date_col is not None
                else "No NAV date column detected in 02_nav_history.csv."
            ),
        },
        {
            "check_id": "duplicate_nav_records",
            "label": "Duplicate NAV Records",
            "count": duplicate_nav_records_count,
            "status": "FAILED" if duplicate_nav_records_count > 0 else "PASS",
            "detail": (
                f"Checked composite key ({nav_scheme_col}, {nav_date_col})."
                if nav_date_col is not None
                else "Checked full-row duplicates (date column unavailable)."
            ),
        },
    ]

    metrics = {
        "total_records_checked": total_records_checked,
        "fund_master_rows": int(len(fm_df)),
        "nav_history_rows": int(len(nav_df)),
        "total_unique_fund_master_schemes": total_unique_fm,
        "total_unique_nav_history_schemes": total_unique_nav,
        "valid_matched_scheme_codes": len(matched_codes),
        "missing_from_nav_history_count": len(missing_from_nav),
        "extra_in_nav_history_count": len(extra_in_nav),
        "duplicate_fund_master_schemes_count": fm_duplicate_rows_count,
        "missing_scheme_codes_count": total_missing_scheme_codes,
        "missing_nav_values_count": missing_nav_values_count,
        "invalid_nav_values_count": invalid_nav_values_count,
        "invalid_nav_dates_count": invalid_nav_dates_count,
        "duplicate_nav_records_count": duplicate_nav_records_count,
    }

    payload: Dict[str, Any] = {
        "available": True,
        "overall_validation_status": overall_status,
        "validation_timestamp": run_timestamp,
        "fund_master_file": fm_path.name,
        "nav_history_file": nav_path.name,
        "detected_columns": {
            "fund_master_scheme_col": fm_scheme_col,
            "nav_history_scheme_col": nav_scheme_col,
            "nav_value_col": nav_value_col,
            "nav_date_col": nav_date_col,
        },
        "metrics": metrics,
        "checks": checks,
        "missing_from_nav_history": missing_from_nav[:200],
        "extra_in_nav_history": extra_in_nav[:200],
        "duplicate_fund_master_codes": fm_duplicate_codes[:200],
    }

    _save_validation_reports(payload)
    return payload


def _save_validation_reports(payload: Dict[str, Any]) -> None:
    ensure_directories()
    DATA_QUALITY_JSON_PATH.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    # Save reports/data_quality_report.csv
    csv_rows = []
    for chk in payload["checks"]:
        csv_rows.append(
            {
                "check_id": chk["check_id"],
                "check_name": chk["label"],
                "count": chk["count"],
                "status": chk["status"],
                "detail": chk["detail"],
                "sample_codes": ", ".join(chk.get("sample_codes", [])[:15]),
            }
        )
    pd.DataFrame(csv_rows).to_csv(DATA_QUALITY_CSV_PATH, index=False)

    # Save reports/data_quality_summary.txt
    m = payload["metrics"]
    cols = payload["detected_columns"]
    lines = [
        "======================================================================",
        "BLUESTOCK MF ANALYTICS - AMFI SCHEME CODE & DATA QUALITY SUMMARY",
        "======================================================================",
        f"Validation Timestamp (UTC): {payload['validation_timestamp']}",
        f"Overall Validation Status:  {payload['overall_validation_status']}",
        f"Fund Master Source File:    {payload['fund_master_file']}",
        f"NAV History Source File:    {payload['nav_history_file']}",
        "",
        "Detected Schema Columns:",
        f"  - Fund Master Scheme Code Col: {cols['fund_master_scheme_col']}",
        f"  - NAV History Scheme Code Col: {cols['nav_history_scheme_col']}",
        f"  - NAV Value Column:            {cols['nav_value_col'] or 'NOT FOUND'}",
        f"  - NAV Date Column:             {cols['nav_date_col'] or 'NOT FOUND'}",
        "",
        "Summary Metrics:",
        f"  - Total Records Checked:              {m['total_records_checked']}",
        f"  - Unique Scheme Codes (Fund Master):  {m['total_unique_fund_master_schemes']}",
        f"  - Unique Scheme Codes (NAV History):  {m['total_unique_nav_history_schemes']}",
        f"  - Matched Valid Scheme Codes:         {m['valid_matched_scheme_codes']}",
        f"  - Missing from NAV History:           {m['missing_from_nav_history_count']}",
        f"  - Extra in NAV History:               {m['extra_in_nav_history_count']}",
        f"  - Duplicate Master Scheme Codes:      {m['duplicate_fund_master_schemes_count']}",
        f"  - Missing / Null Scheme Codes:        {m['missing_scheme_codes_count']}",
        f"  - Missing NAV Values:                 {m['missing_nav_values_count']}",
        f"  - Invalid / Non-Numeric NAV Values:   {m['invalid_nav_values_count']}",
        f"  - Invalid / Missing NAV Dates:        {m['invalid_nav_dates_count']}",
        f"  - Duplicate NAV Records:              {m['duplicate_nav_records_count']}",
        "",
        "Note on Coverage Gaps:",
        "  Scheme codes present in 01_fund_master.csv without rows in 02_nav_history.csv",
        "  are flagged as missing NAV history coverage and are not automatically marked",
        "  invalid AMFI scheme codes without explicit reason.",
        "======================================================================",
        "",
    ]

    if payload["missing_from_nav_history"]:
        lines.append(
            "Sample Scheme Codes Missing from NAV History (up to 50): "
            + ", ".join(payload["missing_from_nav_history"][:50])
        )
    if payload["extra_in_nav_history"]:
        lines.append(
            "Sample Extra Scheme Codes in NAV History (up to 50): "
            + ", ".join(payload["extra_in_nav_history"][:50])
        )
    if payload["duplicate_fund_master_codes"]:
        lines.append(
            "Sample Duplicate Scheme Codes in Fund Master (up to 50): "
            + ", ".join(payload["duplicate_fund_master_codes"][:50])
        )

    DATA_QUALITY_TXT_PATH.write_text("\n".join(lines), encoding="utf-8")


def get_validation_report() -> Dict[str, Any]:
    ensure_directories()
    if DATA_QUALITY_JSON_PATH.exists():
        try:
            return json.loads(DATA_QUALITY_JSON_PATH.read_text(encoding="utf-8"))
        except Exception:
            pass
    return run_amfi_validation()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    report = run_amfi_validation()
    print(json.dumps(report, indent=2))

import logging
import re
from typing import Any, Dict, List, Optional

import pandas as pd

from data_ingestion import read_csv_safely, resolve_dataset_file, utc_now_iso

logger = logging.getLogger(__name__)

AMFI_EXPLANATION = (
    "AMFI (Association of Mutual Funds in India) scheme codes are unique numeric identifiers assigned "
    "to individual mutual fund scheme plans and options. These codes serve as the primary lookup key "
    "for retrieving official NAV records through the public mfapi.in API (GET /mf/<scheme_code>). "
    "AMFI codes are opaque registry identifiers—they do not encode AMC names, fund categories, or risk grades."
)


def _normalize_col(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", str(name).strip().lower()).strip("_")


def _detect_column(columns: List[str], exact_candidates: List[str], substrings: List[str]) -> Optional[str]:
    norm_map = {_normalize_col(c): c for c in columns}
    for cand in exact_candidates:
        if cand in norm_map:
            return norm_map[cand]
    for norm_col, orig_col in norm_map.items():
        if any(sub in norm_col for sub in substrings):
            return orig_col
    return None


def _compute_distribution(
    df: pd.DataFrame,
    group_col: Optional[str],
    scheme_code_col: Optional[str],
) -> Dict[str, Any]:
    if group_col is None or group_col not in df.columns:
        return {
            "available": False,
            "column_name": None,
            "unique_count": 0,
            "unique_values": [],
            "distribution": [],
            "message": "Column not present in 01_fund_master.csv.",
        }

    cleaned = df[group_col].dropna().astype(str).str.strip()
    cleaned = cleaned[(cleaned != "") & (~cleaned.str.lower().isin(["nan", "none", "null"]))]

    unique_vals = sorted(cleaned.unique().tolist())

    working = df.loc[cleaned.index].copy()
    working["_group_val"] = cleaned

    if scheme_code_col and scheme_code_col in working.columns:
        grouped = (
            working.groupby("_group_val")[scheme_code_col]
            .nunique(dropna=True)
            .sort_values(ascending=False)
        )
    else:
        grouped = working.groupby("_group_val").size().sort_values(ascending=False)

    dist_list = [
        {"name": str(idx), "count": int(val)}
        for idx, val in grouped.items()
    ]

    return {
        "available": True,
        "column_name": group_col,
        "unique_count": len(unique_vals),
        "unique_values": unique_vals,
        "distribution": dist_list,
        "message": None,
    }


def analyze_fund_master() -> Dict[str, Any]:
    """
    Dynamically inspect 01_fund_master.csv headers and compute fund house, category,
    sub-category, risk grade, and scheme code summaries without assuming column names.
    """
    fm_path = resolve_dataset_file("01_fund_master")
    now_iso = utc_now_iso()

    if fm_path is None:
        return {
            "available": False,
            "status": "NOT LOADED",
            "analysis_timestamp": now_iso,
            "message": "01_fund_master.csv is not loaded in data/raw/datasets/. Upload or load datasets to run Fund Master Analysis.",
            "amfi_explanation": AMFI_EXPLANATION,
        }

    df, err = read_csv_safely(fm_path)
    if err is not None or df is None:
        return {
            "available": False,
            "status": "FAILED",
            "actual_filename": fm_path.name,
            "analysis_timestamp": now_iso,
            "message": err or "Failed to read 01_fund_master.csv",
            "amfi_explanation": AMFI_EXPLANATION,
        }

    columns = [str(c) for c in df.columns]

    scheme_code_col = _detect_column(
        columns,
        ["scheme_code", "amfi_scheme_code", "amfi_code", "scheme_id", "code"],
        ["scheme_code", "amfi", "scheme_id"],
    )
    scheme_name_col = _detect_column(
        columns,
        ["scheme_name", "fund_name", "name", "scheme"],
        ["scheme_name", "fund_name"],
    )
    fund_house_col = _detect_column(
        columns,
        ["fund_house", "amc", "amc_name", "mutual_fund", "fund_family", "asset_management_company"],
        ["fund_house", "amc", "mutual_fund"],
    )
    category_col = _detect_column(
        columns,
        ["category", "scheme_category", "fund_category", "asset_class", "main_category"],
        ["category"],
    )
    sub_category_col = _detect_column(
        columns,
        ["sub_category", "subcategory", "scheme_sub_category", "sub_cat", "scheme_subcategory"],
        ["sub_category", "subcategory", "sub_cat"],
    )
    risk_grade_col = _detect_column(
        columns,
        ["risk_grade", "riskometer", "risk_level", "risk", "risk_profile", "risk_rating"],
        ["risk"],
    )

    # Guard against category_col matching sub_category when an explicit category column doesn't exist
    if category_col == sub_category_col and category_col is not None:
        # Re-check non-sub category columns
        alt_cat = [c for c in columns if "category" in _normalize_col(c) and "sub" not in _normalize_col(c)]
        category_col = alt_cat[0] if alt_cat else None

    if scheme_code_col is not None:
        cleaned_codes = (
            df[scheme_code_col]
            .dropna()
            .astype(str)
            .str.strip()
            .str.replace(r"\.0+$", "", regex=True)
        )
        cleaned_codes = cleaned_codes[(cleaned_codes != "") & (~cleaned_codes.str.lower().isin(["nan", "none", "null"]))]
        total_unique_scheme_codes = int(cleaned_codes.nunique())
    else:
        total_unique_scheme_codes = None

    fund_house_info = _compute_distribution(df, fund_house_col, scheme_code_col)
    category_info = _compute_distribution(df, category_col, scheme_code_col)
    sub_category_info = _compute_distribution(df, sub_category_col, scheme_code_col)
    risk_grade_info = _compute_distribution(df, risk_grade_col, scheme_code_col)

    # Prepare clean interactive sample/table records (up to 500 rows)
    table_cols = [c for c in [scheme_code_col, scheme_name_col, fund_house_col, category_col, sub_category_col, risk_grade_col] if c is not None]
    if not table_cols:
        table_cols = columns[:8]

    records_df = df[table_cols].head(500).copy()
    scheme_rows: List[Dict[str, Any]] = []
    for _, row in records_df.iterrows():
        item: Dict[str, Any] = {}
        for col in table_cols:
            val = row[col]
            if pd.isna(val):
                item[col] = None
            else:
                s = str(val).strip()
                if col == scheme_code_col and re.fullmatch(r"\d+\.0+", s):
                    s = s.split(".")[0]
                item[col] = s
        scheme_rows.append(item)

    return {
        "available": True,
        "status": "SUCCESS",
        "actual_filename": fm_path.name,
        "analysis_timestamp": now_iso,
        "total_rows": int(len(df)),
        "columns": columns,
        "detected_columns": {
            "scheme_code": scheme_code_col,
            "scheme_name": scheme_name_col,
            "fund_house": fund_house_col,
            "category": category_col,
            "sub_category": sub_category_col,
            "risk_grade": risk_grade_col,
        },
        "total_unique_scheme_codes": total_unique_scheme_codes,
        "fund_houses": fund_house_info,
        "categories": category_info,
        "sub_categories": sub_category_info,
        "risk_grades": risk_grade_info,
        "table_columns": table_cols,
        "schemes": scheme_rows,
        "amfi_explanation": AMFI_EXPLANATION,
    }

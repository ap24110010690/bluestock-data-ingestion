import json
import logging
import math
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import pandas as pd
import requests

from data_ingestion import PROJECT_ROOT, utc_now_iso

logger = logging.getLogger(__name__)

LIVE_NAV_DIR = PROJECT_ROOT / "data" / "raw" / "live_nav"
FETCH_STATUS_PATH = LIVE_NAV_DIR / "fetch_status.json"
MFAPI_BASE_URL = "https://api.mfapi.in/mf"

TARGET_SCHEMES: List[Dict[str, str]] = [
    {"scheme_code": "119018", "label": "HDFC Top 100 Direct"},
    {"scheme_code": "119598", "label": "SBI Bluechip"},
    {"scheme_code": "120586", "label": "ICICI Bluechip"},
    {"scheme_code": "118632", "label": "Nippon Large Cap"},
    {"scheme_code": "120465", "label": "Axis Bluechip"},
    {"scheme_code": "120152", "label": "Kotak Bluechip"},
]


def ensure_live_nav_dir() -> None:
    LIVE_NAV_DIR.mkdir(parents=True, exist_ok=True)


def _load_fetch_status() -> Dict[str, Any]:
    ensure_live_nav_dir()
    if FETCH_STATUS_PATH.exists():
        try:
            data = json.loads(FETCH_STATUS_PATH.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
        except Exception:
            pass
    return {"schemes": {}, "last_batch_fetch_timestamp": None}


def _save_fetch_status(status_data: Dict[str, Any]) -> None:
    ensure_live_nav_dir()
    FETCH_STATUS_PATH.write_text(json.dumps(status_data, indent=2), encoding="utf-8")


def _parse_and_validate_records(
    raw_records: Any,
) -> Tuple[List[Dict[str, Any]], int]:
    """Validate and sort historical NAV records descending by date."""
    if not isinstance(raw_records, list):
        return [], 0

    parsed: List[Dict[str, Any]] = []
    skipped_invalid = 0

    for rec in raw_records:
        if not isinstance(rec, dict):
            skipped_invalid += 1
            continue
        date_str = str(rec.get("date", "")).strip()
        nav_raw = str(rec.get("nav", "")).strip()
        if not date_str or not nav_raw:
            skipped_invalid += 1
            continue

        try:
            nav_val = float(nav_raw)
            if not math.isfinite(nav_val) or nav_val <= 0:
                skipped_invalid += 1
                continue
        except ValueError:
            skipped_invalid += 1
            continue

        dt_obj: Optional[datetime] = None
        for fmt in ("%d-%m-%Y", "%Y-%m-%d", "%d/%m/%Y"):
            try:
                dt_obj = datetime.strptime(date_str, fmt)
                break
            except ValueError:
                continue
        if dt_obj is None:
            skipped_invalid += 1
            continue

        parsed.append(
            {
                "date": dt_obj.strftime("%d-%m-%Y"),
                "iso_date": dt_obj.strftime("%Y-%m-%d"),
                "nav": round(nav_val, 4),
            }
        )

    # Sort descending so index 0 is latest available NAV
    parsed.sort(key=lambda item: item["iso_date"], reverse=True)
    return parsed, skipped_invalid


def _build_scheme_summary_from_files(
    scheme_code: str,
    label: str,
    status_entry: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Read persisted raw JSON/CSV for a scheme and compute exact NAV stats."""
    json_path = LIVE_NAV_DIR / f"{scheme_code}.json"
    csv_path = LIVE_NAV_DIR / f"{scheme_code}.csv"
    status_entry = status_entry or {}

    if not json_path.exists():
        return {
            "scheme_code": scheme_code,
            "label": label,
            "scheme_name": label,
            "fund_house": None,
            "scheme_category": None,
            "scheme_type": None,
            "latest_nav": None,
            "latest_nav_date": None,
            "previous_nav": None,
            "previous_nav_date": None,
            "nav_change": None,
            "pct_change": None,
            "total_records": 0,
            "skipped_invalid_records": 0,
            "json_saved": False,
            "csv_saved": csv_path.exists(),
            "last_fetch_timestamp": status_entry.get("last_fetch_timestamp"),
            "last_attempt_timestamp": status_entry.get("last_attempt_timestamp"),
            "fetch_status": status_entry.get("fetch_status", "NOT FETCHED"),
            "error": status_entry.get("error"),
            "has_cached_data": False,
        }

    try:
        payload = json.loads(json_path.read_text(encoding="utf-8"))
        meta = payload.get("meta") if isinstance(payload.get("meta"), dict) else {}
        records, skipped_invalid = _parse_and_validate_records(payload.get("data"))
    except Exception as exc:
        return {
            "scheme_code": scheme_code,
            "label": label,
            "scheme_name": label,
            "fund_house": None,
            "scheme_category": None,
            "scheme_type": None,
            "latest_nav": None,
            "latest_nav_date": None,
            "previous_nav": None,
            "previous_nav_date": None,
            "nav_change": None,
            "pct_change": None,
            "total_records": 0,
            "skipped_invalid_records": 0,
            "json_saved": True,
            "csv_saved": csv_path.exists(),
            "last_fetch_timestamp": status_entry.get("last_fetch_timestamp"),
            "last_attempt_timestamp": status_entry.get("last_attempt_timestamp"),
            "fetch_status": "FAILED",
            "error": f"Stored JSON unreadable: {exc}",
            "has_cached_data": False,
        }

    latest_nav = records[0]["nav"] if len(records) >= 1 else None
    latest_nav_date = records[0]["date"] if len(records) >= 1 else None
    latest_iso_date = records[0]["iso_date"] if len(records) >= 1 else None
    previous_nav = records[1]["nav"] if len(records) >= 2 else None
    previous_nav_date = records[1]["date"] if len(records) >= 2 else None

    nav_change = None
    pct_change = None
    if latest_nav is not None and previous_nav is not None and previous_nav != 0:
        nav_change = round(latest_nav - previous_nav, 4)
        pct_change = round((nav_change / previous_nav) * 100.0, 4)

    return {
        "scheme_code": str(meta.get("scheme_code") or scheme_code),
        "label": label,
        "scheme_name": meta.get("scheme_name") or label,
        "fund_house": meta.get("fund_house"),
        "scheme_category": meta.get("scheme_category"),
        "scheme_type": meta.get("scheme_type"),
        "latest_nav": latest_nav,
        "latest_nav_date": latest_nav_date,
        "latest_iso_date": latest_iso_date,
        "previous_nav": previous_nav,
        "previous_nav_date": previous_nav_date,
        "nav_change": nav_change,
        "pct_change": pct_change,
        "total_records": len(records),
        "skipped_invalid_records": skipped_invalid,
        "json_saved": json_path.exists(),
        "csv_saved": csv_path.exists(),
        "json_file": str(json_path.relative_to(PROJECT_ROOT)),
        "csv_file": str(csv_path.relative_to(PROJECT_ROOT)) if csv_path.exists() else None,
        "last_fetch_timestamp": status_entry.get("last_fetch_timestamp"),
        "last_attempt_timestamp": status_entry.get("last_attempt_timestamp"),
        "fetch_status": status_entry.get("fetch_status", "SUCCESS" if records else "NOT FETCHED"),
        "error": status_entry.get("error"),
        "has_cached_data": len(records) > 0,
    }


def fetch_scheme_nav(scheme_code: str, timeout: int = 15) -> Dict[str, Any]:
    """
    Fetch live NAV data from mfapi.in for a single scheme code.
    Preserves previously downloaded JSON/CSV files if the API request fails.
    """
    ensure_live_nav_dir()
    code_str = str(scheme_code).strip()
    if not code_str.isdigit():
        raise ValueError(f"Invalid AMFI scheme code: {scheme_code}")

    label = next(
        (s["label"] for s in TARGET_SCHEMES if s["scheme_code"] == code_str),
        f"Scheme {code_str}",
    )

    status_data = _load_fetch_status()
    prev_entry = status_data.get("schemes", {}).get(code_str, {})
    attempt_ts = utc_now_iso()
    url = f"{MFAPI_BASE_URL}/{code_str}"

    try:
        resp = requests.get(
            url,
            timeout=timeout,
            headers={"Accept": "application/json", "User-Agent": "Bluestock-MF-Analytics/1.0"},
        )
        resp.raise_for_status()
    except requests.Timeout:
        err = f"Request timed out after {timeout}s while querying {url}"
        logger.error("MFAPI timeout for %s: %s", code_str, err)
        status_data.setdefault("schemes", {})[code_str] = {
            "last_fetch_timestamp": prev_entry.get("last_fetch_timestamp"),
            "last_attempt_timestamp": attempt_ts,
            "fetch_status": "FAILED",
            "error": err,
        }
        _save_fetch_status(status_data)
        return _build_scheme_summary_from_files(code_str, label, status_data["schemes"][code_str])
    except requests.RequestException as exc:
        err = f"HTTP/network error fetching {url}: {exc}"
        logger.error("MFAPI HTTP error for %s: %s", code_str, err)
        status_data.setdefault("schemes", {})[code_str] = {
            "last_fetch_timestamp": prev_entry.get("last_fetch_timestamp"),
            "last_attempt_timestamp": attempt_ts,
            "fetch_status": "FAILED",
            "error": err,
        }
        _save_fetch_status(status_data)
        return _build_scheme_summary_from_files(code_str, label, status_data["schemes"][code_str])

    try:
        payload = resp.json()
    except ValueError as exc:
        err = f"Malformed JSON response from {url}: {exc}"
        logger.error("MFAPI JSON error for %s: %s", code_str, err)
        status_data.setdefault("schemes", {})[code_str] = {
            "last_fetch_timestamp": prev_entry.get("last_fetch_timestamp"),
            "last_attempt_timestamp": attempt_ts,
            "fetch_status": "FAILED",
            "error": err,
        }
        _save_fetch_status(status_data)
        return _build_scheme_summary_from_files(code_str, label, status_data["schemes"][code_str])

    if not isinstance(payload, dict) or not payload.get("data"):
        err = f"Missing NAV data in API response for scheme {code_str}."
        logger.error("MFAPI missing data for %s", code_str)
        status_data.setdefault("schemes", {})[code_str] = {
            "last_fetch_timestamp": prev_entry.get("last_fetch_timestamp"),
            "last_attempt_timestamp": attempt_ts,
            "fetch_status": "FAILED",
            "error": err,
        }
        _save_fetch_status(status_data)
        return _build_scheme_summary_from_files(code_str, label, status_data["schemes"][code_str])

    records, skipped_invalid = _parse_and_validate_records(payload.get("data"))
    if not records:
        err = f"No valid NAV records after validation for scheme {code_str}."
        status_data.setdefault("schemes", {})[code_str] = {
            "last_fetch_timestamp": prev_entry.get("last_fetch_timestamp"),
            "last_attempt_timestamp": attempt_ts,
            "fetch_status": "FAILED",
            "error": err,
        }
        _save_fetch_status(status_data)
        return _build_scheme_summary_from_files(code_str, label, status_data["schemes"][code_str])

    # Save raw original JSON response
    json_path = LIVE_NAV_DIR / f"{code_str}.json"
    json_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    # Save parsed NAV history CSV
    meta = payload.get("meta") if isinstance(payload.get("meta"), dict) else {}
    scheme_name = meta.get("scheme_name") or label
    csv_df = pd.DataFrame(records)
    csv_df.insert(0, "scheme_code", code_str)
    csv_df.insert(1, "scheme_name", scheme_name)
    csv_path = LIVE_NAV_DIR / f"{code_str}.csv"
    csv_df.to_csv(csv_path, index=False)

    status_data.setdefault("schemes", {})[code_str] = {
        "last_fetch_timestamp": attempt_ts,
        "last_attempt_timestamp": attempt_ts,
        "fetch_status": "SUCCESS",
        "error": None,
        "skipped_invalid_records": skipped_invalid,
    }
    _save_fetch_status(status_data)

    return _build_scheme_summary_from_files(code_str, label, status_data["schemes"][code_str])


def fetch_all_target_schemes(timeout: int = 15) -> Dict[str, Any]:
    """Fetch live NAV data for all 6 required mutual fund schemes."""
    ensure_live_nav_dir()
    results: List[Dict[str, Any]] = []
    batch_ts = utc_now_iso()

    for item in TARGET_SCHEMES:
        res = fetch_scheme_nav(item["scheme_code"], timeout=timeout)
        results.append(res)

    status_data = _load_fetch_status()
    status_data["last_batch_fetch_timestamp"] = batch_ts
    _save_fetch_status(status_data)

    success_count = sum(1 for r in results if r["fetch_status"] == "SUCCESS")
    failed_count = sum(1 for r in results if r["fetch_status"] == "FAILED")

    return {
        "total_target_schemes": len(TARGET_SCHEMES),
        "fetched_success_count": success_count,
        "failed_count": failed_count,
        "last_batch_fetch_timestamp": batch_ts,
        "schemes": results,
    }


def get_all_schemes_status() -> Dict[str, Any]:
    """Return current status and latest stored metrics for all 6 target schemes."""
    ensure_live_nav_dir()
    status_data = _load_fetch_status()
    scheme_statuses = status_data.get("schemes", {})
    results: List[Dict[str, Any]] = []

    for item in TARGET_SCHEMES:
        code = item["scheme_code"]
        results.append(
            _build_scheme_summary_from_files(
                code, item["label"], scheme_statuses.get(code)
            )
        )

    fetched_with_data = sum(1 for r in results if r["has_cached_data"])
    success_count = sum(1 for r in results if r["fetch_status"] == "SUCCESS")
    failed_count = sum(1 for r in results if r["fetch_status"] == "FAILED")

    return {
        "total_target_schemes": len(TARGET_SCHEMES),
        "schemes_with_data": fetched_with_data,
        "fetched_success_count": success_count,
        "failed_count": failed_count,
        "last_batch_fetch_timestamp": status_data.get("last_batch_fetch_timestamp"),
        "schemes": results,
    }


def get_scheme_detail(scheme_code: str, limit: int = 365) -> Dict[str, Any]:
    """Return full summary + historical NAV series for a single scheme."""
    ensure_live_nav_dir()
    code_str = str(scheme_code).strip()
    if not code_str.isdigit():
        raise ValueError(f"Invalid AMFI scheme code: {scheme_code}")

    label = next(
        (s["label"] for s in TARGET_SCHEMES if s["scheme_code"] == code_str),
        f"Scheme {code_str}",
    )
    status_data = _load_fetch_status()
    status_entry = status_data.get("schemes", {}).get(code_str)
    summary = _build_scheme_summary_from_files(code_str, label, status_entry)

    json_path = LIVE_NAV_DIR / f"{code_str}.json"
    history: List[Dict[str, Any]] = []
    if json_path.exists():
        try:
            payload = json.loads(json_path.read_text(encoding="utf-8"))
            records, _ = _parse_and_validate_records(payload.get("data"))
            safe_limit = max(1, min(int(limit), 2000))
            history = records[:safe_limit]
        except Exception:
            history = []

    summary["history"] = history
    return summary


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    res = fetch_all_target_schemes()
    print(json.dumps({k: v for k, v in res.items() if k != "schemes"}, indent=2))
    for s in res["schemes"]:
        print(
            f"{s['scheme_code']} | {s['scheme_name']} | Status: {s['fetch_status']} | "
            f"Latest NAV: {s['latest_nav']} ({s['latest_nav_date']}) | Change: {s['nav_change']} ({s['pct_change']}%)"
        )

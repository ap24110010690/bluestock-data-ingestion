import logging
import os
import sys
from pathlib import Path
from typing import Any, Dict

from flask import Flask, jsonify, request, send_file
from flask_cors import CORS

# Ensure backend directory is on sys.path regardless of CWD
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from data_ingestion import (
    EXPECTED_DATASETS,
    INSPECTION_CSV_PATH,
    INSPECTION_JSON_PATH,
    INSPECTION_TXT_PATH,
    ensure_directories,
    get_datasets_overview,
    get_inspection_report,
    inspect_dataset_by_name,
    load_all_datasets,
    save_uploaded_csv,
    utc_now_iso,
)
from data_validation import (
    DATA_QUALITY_CSV_PATH,
    DATA_QUALITY_TXT_PATH,
    get_validation_report,
    run_amfi_validation,
)
from fund_master_analysis import analyze_fund_master
from live_nav_fetch import (
    fetch_all_target_schemes,
    fetch_scheme_nav,
    get_all_schemes_status,
    get_scheme_detail,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("bluestock.api")

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})
app.config["MAX_CONTENT_LENGTH"] = 100 * 1024 * 1024  # 100 MB max upload

ensure_directories()


@app.errorhandler(404)
def handle_not_found(err: Any) -> Any:
    return jsonify({"status": "error", "message": "API endpoint not found"}), 404


@app.errorhandler(413)
def handle_too_large(err: Any) -> Any:
    return jsonify({"status": "error", "message": "Uploaded file exceeds 100 MB limit"}), 413


@app.errorhandler(500)
def handle_internal_error(err: Any) -> Any:
    logger.exception("Unhandled server error: %s", err)
    return jsonify({"status": "error", "message": "Internal server error"}), 500


@app.route("/api/health", methods=["GET"])
def health_check() -> Any:
    return jsonify(
        {
            "status": "ok",
            "service": "Bluestock MF Analytics Backend",
            "timestamp": utc_now_iso(),
            "expected_datasets": len(EXPECTED_DATASETS),
        }
    ), 200


@app.route("/api/overview", methods=["GET"])
def api_overview() -> Any:
    """Aggregate real KPIs and summaries across datasets, fund master, live NAV, and validation."""
    try:
        datasets_summary = get_datasets_overview()
        fund_master = analyze_fund_master()
        nav_summary = get_all_schemes_status()
        validation = get_validation_report()

        total_fund_houses = (
            fund_master["fund_houses"]["unique_count"]
            if fund_master.get("available") and fund_master["fund_houses"].get("available")
            else None
        )
        total_schemes = (
            fund_master.get("total_unique_scheme_codes")
            if fund_master.get("available")
            else None
        )

        return jsonify(
            {
                "status": "success",
                "kpis": {
                    "expected_datasets": datasets_summary["expected_datasets"],
                    "datasets_loaded": datasets_summary["loaded_count"],
                    "datasets_failed": datasets_summary["failed_count"],
                    "datasets_not_loaded": datasets_summary["not_loaded_count"],
                    "total_records": datasets_summary["total_rows"],
                    "total_columns": datasets_summary["total_columns"],
                    "total_fund_houses": total_fund_houses,
                    "total_schemes": total_schemes,
                    "nav_schemes_fetched": nav_summary["schemes_with_data"],
                    "nav_target_schemes": nav_summary["total_target_schemes"],
                    "data_quality_status": validation.get("overall_validation_status", "UNAVAILABLE"),
                    "last_ingestion_timestamp": datasets_summary.get("last_ingestion_timestamp"),
                    "last_nav_fetch_timestamp": nav_summary.get("last_batch_fetch_timestamp"),
                },
                "datasets": datasets_summary["datasets"],
                "activity_log": datasets_summary.get("activity_log", [])[:15],
                "fund_master": {
                    "available": fund_master.get("available", False),
                    "status": fund_master.get("status"),
                    "message": fund_master.get("message"),
                    "categories": fund_master.get("categories") if fund_master.get("available") else None,
                    "risk_grades": fund_master.get("risk_grades") if fund_master.get("available") else None,
                },
                "nav_schemes": nav_summary["schemes"],
                "validation": {
                    "available": validation.get("available", False),
                    "overall_validation_status": validation.get("overall_validation_status", "UNAVAILABLE"),
                    "validation_timestamp": validation.get("validation_timestamp"),
                    "metrics": validation.get("metrics"),
                },
            }
        ), 200
    except Exception as exc:
        logger.exception("Error generating overview")
        return jsonify({"status": "error", "message": str(exc)}), 500


@app.route("/api/datasets", methods=["GET"])
def api_get_datasets() -> Any:
    try:
        data = get_datasets_overview()
        return jsonify({"status": "success", **data}), 200
    except Exception as exc:
        logger.exception("Failed retrieving datasets")
        return jsonify({"status": "error", "message": str(exc)}), 500


@app.route("/api/datasets/load", methods=["POST"])
def api_load_datasets() -> Any:
    try:
        data = load_all_datasets(record_log=True, print_terminal=True)
        return jsonify(
            {
                "status": "success",
                "message": (
                    f"Processed {data['expected_datasets']} expected datasets: "
                    f"{data['loaded_count']} loaded, {data['failed_count']} failed, "
                    f"{data['not_loaded_count']} not loaded."
                ),
                **data,
            }
        ), 200
    except Exception as exc:
        logger.exception("Failed loading datasets")
        return jsonify({"status": "error", "message": str(exc)}), 500


@app.route("/api/datasets/upload", methods=["POST"])
def api_upload_datasets() -> Any:
    try:
        files = request.files.getlist("files") or request.files.getlist("file")
        if not files:
            return jsonify(
                {
                    "status": "error",
                    "message": "No CSV file(s) provided. Send multipart form field 'files' or 'file'.",
                }
            ), 400

        dataset_override = request.form.get("dataset_key") or None
        upload_results = []
        for f in files:
            if not f or not f.filename:
                continue
            raw_bytes = f.read()
            try:
                res = save_uploaded_csv(
                    f.filename,
                    raw_bytes,
                    dataset_override=dataset_override if len(files) == 1 else None,
                )
                upload_results.append(res)
            except ValueError as ve:
                upload_results.append(
                    {
                        "status": "FAILED",
                        "actual_filename": f.filename,
                        "error": str(ve),
                    }
                )

        if not upload_results:
            return jsonify({"status": "error", "message": "No valid file entries received."}), 400

        # Refresh dataset inventory and inspection report after upload
        overview = load_all_datasets(record_log=False, print_terminal=True)
        any_success = any(r.get("status") == "SUCCESS" for r in upload_results)
        status_code = 200 if any_success else 400
        return jsonify(
            {
                "status": "success" if any_success else "error",
                "uploads": upload_results,
                "datasets_overview": overview,
                "message": (
                    f"Processed {len(upload_results)} uploaded file(s)."
                ),
            }
        ), status_code
    except Exception as exc:
        logger.exception("Upload failed")
        return jsonify({"status": "error", "message": str(exc)}), 500


@app.route("/api/datasets/inspect/<path:dataset_name>", methods=["GET"])
def api_inspect_dataset(dataset_name: str) -> Any:
    try:
        limit_param = request.args.get("limit", default=100, type=int)
        result = inspect_dataset_by_name(dataset_name, limit=limit_param)
        return jsonify({"status": "success", "dataset": result}), 200
    except ValueError as ve:
        return jsonify({"status": "error", "message": str(ve)}), 404
    except Exception as exc:
        logger.exception("Inspect dataset error for %s", dataset_name)
        return jsonify({"status": "error", "message": str(exc)}), 500


@app.route("/api/fund-master/analysis", methods=["GET"])
def api_fund_master_analysis() -> Any:
    try:
        result = analyze_fund_master()
        return jsonify({"status": "success", **result}), 200
    except Exception as exc:
        logger.exception("Fund master analysis error")
        return jsonify({"status": "error", "message": str(exc)}), 500


@app.route("/api/nav/fetch-all", methods=["POST"])
def api_nav_fetch_all() -> Any:
    try:
        result = fetch_all_target_schemes(timeout=15)
        return jsonify(
            {
                "status": "success",
                "message": (
                    f"Fetched NAV for {result['fetched_success_count']}/{result['total_target_schemes']} schemes."
                ),
                **result,
            }
        ), 200
    except Exception as exc:
        logger.exception("Error fetching all NAVs")
        return jsonify({"status": "error", "message": str(exc)}), 500


@app.route("/api/nav/fetch/<scheme_code>", methods=["POST"])
def api_nav_fetch_single(scheme_code: str) -> Any:
    try:
        if not scheme_code.strip().isdigit():
            return jsonify({"status": "error", "message": f"Invalid scheme code: {scheme_code}"}), 400
        result = fetch_scheme_nav(scheme_code, timeout=15)
        detail = get_scheme_detail(scheme_code, limit=365)
        detail["fetch_status"] = result.get("fetch_status")
        detail["error"] = result.get("error")
        return jsonify({"status": "success", "scheme": detail}), 200
    except ValueError as ve:
        return jsonify({"status": "error", "message": str(ve)}), 400
    except Exception as exc:
        logger.exception("Error fetching scheme %s", scheme_code)
        return jsonify({"status": "error", "message": str(exc)}), 500


@app.route("/api/nav/schemes", methods=["GET"])
def api_nav_schemes() -> Any:
    try:
        result = get_all_schemes_status()
        return jsonify({"status": "success", **result}), 200
    except Exception as exc:
        logger.exception("Error getting NAV schemes")
        return jsonify({"status": "error", "message": str(exc)}), 500


@app.route("/api/nav/<scheme_code>", methods=["GET"])
def api_nav_detail(scheme_code: str) -> Any:
    try:
        if not scheme_code.strip().isdigit():
            return jsonify({"status": "error", "message": f"Invalid scheme code: {scheme_code}"}), 400
        limit_param = request.args.get("limit", default=365, type=int)
        detail = get_scheme_detail(scheme_code, limit=limit_param)
        return jsonify({"status": "success", "scheme": detail}), 200
    except ValueError as ve:
        return jsonify({"status": "error", "message": str(ve)}), 400
    except Exception as exc:
        logger.exception("Error reading NAV detail for %s", scheme_code)
        return jsonify({"status": "error", "message": str(exc)}), 500


@app.route("/api/validation/run", methods=["POST"])
def api_validation_run() -> Any:
    try:
        report = run_amfi_validation()
        return jsonify({"status": "success", **report}), 200
    except Exception as exc:
        logger.exception("Validation run failed")
        return jsonify({"status": "error", "message": str(exc)}), 500


@app.route("/api/validation/report", methods=["GET"])
def api_validation_report() -> Any:
    try:
        download_fmt = request.args.get("download", default="", type=str).lower()
        report = get_validation_report()

        if download_fmt == "csv":
            if not DATA_QUALITY_CSV_PATH.exists():
                return jsonify({"status": "error", "message": "Data quality CSV report has not been generated yet."}), 404
            return send_file(
                DATA_QUALITY_CSV_PATH,
                mimetype="text/csv",
                as_attachment=True,
                download_name="data_quality_report.csv",
            )
        if download_fmt == "txt":
            if not DATA_QUALITY_TXT_PATH.exists():
                return jsonify({"status": "error", "message": "Data quality summary TXT report has not been generated yet."}), 404
            return send_file(
                DATA_QUALITY_TXT_PATH,
                mimetype="text/plain",
                as_attachment=True,
                download_name="data_quality_summary.txt",
            )

        return jsonify({"status": "success", **report}), 200
    except Exception as exc:
        logger.exception("Failed fetching validation report")
        return jsonify({"status": "error", "message": str(exc)}), 500


@app.route("/api/reports/inspection", methods=["GET"])
def api_inspection_report() -> Any:
    try:
        download_fmt = request.args.get("download", default="", type=str).lower()
        report = get_inspection_report()

        if download_fmt == "txt":
            if not INSPECTION_TXT_PATH.exists():
                return jsonify({"status": "error", "message": "Inspection TXT report not generated yet."}), 404
            return send_file(
                INSPECTION_TXT_PATH,
                mimetype="text/plain",
                as_attachment=True,
                download_name="dataset_inspection_report.txt",
            )
        if download_fmt == "csv":
            if not INSPECTION_CSV_PATH.exists():
                return jsonify({"status": "error", "message": "Inspection CSV report not generated yet."}), 404
            return send_file(
                INSPECTION_CSV_PATH,
                mimetype="text/csv",
                as_attachment=True,
                download_name="dataset_inspection_summary.csv",
            )
        if download_fmt == "json":
            if not INSPECTION_JSON_PATH.exists():
                return jsonify({"status": "error", "message": "Inspection JSON report not generated yet."}), 404
            return send_file(
                INSPECTION_JSON_PATH,
                mimetype="application/json",
                as_attachment=True,
                download_name="dataset_inspection_report.json",
            )

        return jsonify({"status": "success", **report}), 200
    except Exception as exc:
        logger.exception("Failed fetching inspection report")
        return jsonify({"status": "error", "message": str(exc)}), 500


if __name__ == "__main__":
    port = int(os.environ.get("FLASK_PORT", "5000"))
    logger.info("Starting Bluestock MF Analytics Flask API on 0.0.0.0:%s", port)
    app.run(host="0.0.0.0", port=port, debug=False, use_reloader=False)

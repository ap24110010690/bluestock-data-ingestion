# Bluestock MF Analytics — Day 1 Data Ingestion Platform

**Mutual Fund Data Ingestion & Quality Platform** built for the Bluestock Fintech internship capstone project.

## Project Overview & Objectives

Bluestock MF Analytics automates Day 1 mutual fund data engineering workflows:
1. **Multi-Dataset CSV Ingestion**: Loads, identifies, and profiles all 10 mutual fund datasets using Pandas (supporting both canonical filenames and mentor timestamp-prefixed filenames) without overwriting original raw files.
2. **Live NAV Retrieval (`mfapi.in`)**: Fetches official AMFI historical and latest NAV records via `https://api.mfapi.in/mf/<scheme_code>` for 6 benchmark schemes, validates dates and NAV figures, computes latest NAV changes, and archives raw JSON and parsed CSV files.
3. **Fund Master Exploration**: Dynamically inspects `01_fund_master.csv` headers to analyze fund houses, categories, sub-categories, risk grades, and unique AMFI scheme codes.
4. **AMFI Scheme Code Cross-Validation**: Compares `01_fund_master.csv` against `02_nav_history.csv` across 10 quality checks and generates downloadable CSV and TXT quality reports.

## Technology Stack

- **Frontend**: React 19, Vite, Tailwind CSS v4, Lucide React, Recharts
- **Backend**: Python 3.11+, Flask, Flask-CORS, Pandas, NumPy, Requests, SQLAlchemy, SciPy, python-dateutil
- **Data Storage**: CSV (raw & processed datasets), JSON (mfapi.in API archives), TXT/CSV/JSON reports

## Folder Structure

```
bluestock-mf-analytics/
├── backend/
│   ├── app.py
│   ├── data_ingestion.py
│   ├── live_nav_fetch.py
│   ├── fund_master_analysis.py
│   ├── data_validation.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   └── package.json
├── data/
│   ├── raw/
│   │   ├── datasets/       # Place the 10 original mentor CSV files here
│   │   └── live_nav/       # Saved mfapi.in raw JSON & parsed CSV files
│   └── processed/          # Processed CSV copies & ingestion_log.json
├── notebooks/
├── sql/
├── dashboard/
├── reports/                # Inspection & data quality reports
├── server.ts               # Integrated Node/Express preview entry (runs Flask + Vite)
├── README.md
└── .gitignore
```

## Expected 10 Datasets (`data/raw/datasets/`)

1. `01_fund_master.csv` — Master mutual fund scheme catalog and AMFI codes
2. `02_nav_history.csv` — Historical NAV time series by AMFI scheme code
3. `03_aum_by_fund_house.csv` — Assets Under Management by AMC
4. `04_monthly_sip_inflows.csv` — Monthly SIP inflow figures
5. `05_category_inflows.csv` — Category-level net fund inflows
6. `06_industry_folio_count.csv` — Industry investor folio counts
7. `07_scheme_performance.csv` — Scheme trailing returns and performance metrics
8. `08_investor_transactions.csv` — Purchase, redemption, and SIP transactions
9. `09_portfolio_holdings.csv` — Underlying portfolio security holdings
10. `10_benchmark_indices.csv` — Benchmark index series (NIFTY 50, Sensex, etc.)

Timestamp-prefixed mentor filenames (e.g. `20250315_103000_01_fund_master.csv`) are also detected automatically.

## Installation & Execution Instructions

### Option A: Separate Backend + Standalone Frontend (Windows / Local Development)

1. **Install Python dependencies**:
   ```bash
   cd backend
   pip install -r requirements.txt
   ```

2. **Place CSV datasets**:
   Copy the 10 provided CSV files into `data/raw/datasets/` (or upload them later using the **Upload CSV** button in the UI).

3. **Run Flask Backend** (runs on `http://127.0.0.1:5000`):
   ```bash
   python backend/app.py
   ```

4. **Run React Frontend** (in a new terminal):
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Open `http://localhost:5173` in your browser.

### Option B: Unified Preview Server (Root)

```bash
npm install
npm run dev
```
This launches `server.ts` on `http://localhost:3000`, starts `backend/app.py` automatically, and proxies `/api/*` requests to Flask.

## CLI Module Execution

You can also run each Python data engineering module directly from any working directory:

- **Ingest & inspect all 10 CSVs** (prints `df.shape`, `df.dtypes`, `df.head()`):
  ```bash
  python backend/data_ingestion.py
  ```
- **Fetch live NAV for all 6 schemes from `mfapi.in`**:
  ```bash
  python backend/live_nav_fetch.py
  ```
- **Run AMFI scheme code cross-validation**:
  ```bash
  python backend/data_validation.py
  ```

## Tracked Live NAV Schemes (`mfapi.in`)

| Scheme Code | Target Fund | Actual AMFI Scheme Name (`mfapi.in`) |
| --- | --- | --- |
| `119018` | HDFC Top 100 Direct | HDFC Large Cap Fund - Direct Plan - Growth Option |
| `119598` | SBI Bluechip | SBI Large Cap Fund - Direct Plan - Growth |
| `120586` | ICICI Bluechip | ICICI Prudential Large Cap Fund (erstwhile Bluechip Fund) - Direct Plan - Growth |
| `118632` | Nippon Large Cap | Nippon India Large Cap Fund - Direct Plan - Growth Option |
| `120465` | Axis Bluechip | Axis Large Cap Fund - Direct Plan - Growth Option |
| `120152` | Kotak Bluechip | Kotak Large Cap Fund - Direct Plan - Growth |

## REST API Endpoint Documentation

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Backend health check |
| `GET` | `/api/overview` | Aggregated real KPIs across datasets, NAV, Fund Master, and validation |
| `GET` | `/api/datasets` | Current ingestion status for all 10 expected datasets |
| `POST` | `/api/datasets/load` | Load/reload all CSVs in `data/raw/datasets/` and update reports |
| `POST` | `/api/datasets/upload` | Upload one or more CSV files into `data/raw/datasets/` |
| `GET` | `/api/datasets/inspect/<dataset_name>` | Detailed schema, missing values, duplicates, and preview rows |
| `GET` | `/api/fund-master/analysis` | Dynamic header inspection and distributions for `01_fund_master.csv` |
| `POST` | `/api/nav/fetch-all` | Fetch live NAVs for all 6 schemes from `api.mfapi.in` |
| `POST` | `/api/nav/fetch/<scheme_code>` | Fetch live NAV for a single AMFI scheme code |
| `GET` | `/api/nav/schemes` | Summary of all 6 tracked NAV schemes |
| `GET` | `/api/nav/<scheme_code>` | Detailed historical NAV series and metrics for a scheme |
| `POST` | `/api/validation/run` | Execute 10-point AMFI validation between `01_fund_master` and `02_nav_history` |
| `GET` | `/api/validation/report` | Get validation JSON or download (`?download=csv` / `?download=txt`) |
| `GET` | `/api/reports/inspection` | Get dataset inspection JSON or download (`?download=txt` / `csv` / `json`) |

## Git & GitHub Workflow

```bash
git init
git add .
git commit -m "Day 1: Data ingestion complete"
git branch -M main
git remote add origin YOUR_GITHUB_REPOSITORY_URL
git push -u origin main
```

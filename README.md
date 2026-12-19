# AquaMind — Smart Rainwater Storage Optimization & Decision Support System

Predict rainfall. Optimize storage. Prevent overflow. Save water.

This archive contains the complete **VS Code-ready** AquaMind source code:
- **React 19 + TypeScript + Vite + Tailwind CSS v4** dashboard
- **Express (`server.ts`)** backend with live Open-Meteo weather proxy and ZIP generator
- **`python_backend/`** optional FastAPI + scikit-learn/XGBoost rainfall prediction pipeline
- **`database/schema.sql`** normalized PostgreSQL schema
- **`.vscode/`** recommended extensions, editor settings, and launch configurations

## Quick Start (Web App in VS Code)

1. Extract this folder and open it in **VS Code**:
   ```bash
   code aquamind
   ```
2. Install Node.js dependencies (Node 20+ recommended):
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env` (Open-Meteo forecasts work with no key; add `GEMINI_API_KEY` if you want to enable the **AI Helper** Q&A, photo check, plain-English briefing, and smart home setup):
   ```bash
   cp .env.example .env
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```
5. Open `http://localhost:3000` in your browser.

## Optional: Run the Python ML Rainfall Service

```bash
cd python_backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Train Linear Regression, Random Forest & XGBoost models on sample/CSV weather data
python train_model.py

# Start FastAPI prediction & simulation API on http://localhost:8000
uvicorn main:app --reload --port 8000
```

Interactive Swagger docs will be available at `http://localhost:8000/docs`.

## Optional: Load the PostgreSQL Schema

```bash
createdb aquamind
psql -d aquamind -f database/schema.sql
```

## Core Water Balance Formulas

- **Rainwater Inflow (L):** `I = R × A × C` (note: `1 mm × 1 m² = 1 L`; divide by `1000` for cubic meters `m³`)
- **Available Water (L):** `Available = S_previous - PreRelease + I`
- **Overflow (L):** `Overflow = max(0, Available - K)`
- **Supplied Water (L):** `Supplied = min(Demand, max(0, Available - Overflow - Reserve))`
- **New Storage (L):** `S_new = Available - Overflow - Supplied`

## Decision Policies

- **Retention:** Protects reserve and maximizes storage for dry spells.
- **Release:** Pre-releases water ahead of heavy rainfall to prevent overflow.
- **Hybrid:** Dynamically balances overflow prevention and drought protection.

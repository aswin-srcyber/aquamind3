"""Optional FastAPI ML & Water Simulation microservice for AquaMind."""

from pathlib import Path
from typing import Literal
import joblib
import numpy as np
from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI(title="AquaMind ML API", version="1.0.0")

MODEL_PATH = Path("artifacts/best_rainfall_model.joblib")
_MODEL_BUNDLE = joblib.load(MODEL_PATH) if MODEL_PATH.exists() else None


class RainfallFeatures(BaseModel):
    prev_rain_mm: float = Field(ge=0, le=500)
    rolling_3d_mm: float = Field(ge=0, le=500)
    temp_mean_c: float = Field(ge=-20, le=60)
    humidity_pct: float = Field(ge=0, le=100)
    wind_speed_kmh: float = Field(ge=0, le=200)
    month: int = Field(ge=1, le=12)
    day_of_year: int = Field(ge=1, le=366)


class SimulationRequest(BaseModel):
    roof_area_m2: float = Field(gt=0)
    runoff_coefficient: float = Field(ge=0, le=1)
    tank_capacity_l: float = Field(gt=0)
    initial_storage_l: float = Field(ge=0)
    minimum_reserve_l: float = Field(ge=0)
    daily_demand_l: float = Field(ge=0)
    policy: Literal["retention", "release", "hybrid"] = "hybrid"
    rainfall_mm_series: list[float] = Field(min_length=1, max_length=90)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "model": _MODEL_BUNDLE["model_name"] if _MODEL_BUNDLE else "fallback_heuristic"}


@app.post("/predict-rainfall")
def predict_rainfall(features: RainfallFeatures) -> dict[str, float | str]:
    if _MODEL_BUNDLE is not None:
        x = np.array([[getattr(features, col) for col in _MODEL_BUNDLE["features"]]])
        pred = float(max(0.0, _MODEL_BUNDLE["model"].predict(x)[0]))
        return {
            "model_name": str(_MODEL_BUNDLE["model_name"]),
            "predicted_rainfall_mm": round(pred, 2),
        }

    # Explainable fallback if train_model.py has not been run yet
    est = max(0.0, 0.55 * features.prev_rain_mm + 0.35 * features.rolling_3d_mm + max(0.0, (features.humidity_pct - 68) * 0.35))
    return {"model_name": "fallback_heuristic", "predicted_rainfall_mm": round(est, 2)}


@app.post("/simulate")
def simulate_water_balance(req: SimulationRequest) -> dict[str, object]:
    cap = req.tank_capacity_l
    reserve = min(cap * 0.9, req.minimum_reserve_l)
    storage = min(cap, req.initial_storage_l)
    total_overflow = 0.0
    total_shortage = 0.0
    total_supplied = 0.0
    rows = []

    for idx, rain_mm in enumerate(req.rainfall_mm_series, start=1):
        # 1 mm of rainfall over 1 m2 equals 1 Liter (divide by 1000 only for m3)
        inflow = max(0.0, rain_mm) * req.roof_area_m2 * req.runoff_coefficient
        max_release = max(0.0, storage - reserve)
        if req.policy == "release":
            target_headroom = max(cap * 0.35, inflow * 0.85)
            pre_release = min(max_release, max(0.0, storage - max(reserve, cap - target_headroom)))
        elif req.policy == "hybrid":
            excess = storage + inflow - req.daily_demand_l - (cap * 0.95)
            pre_release = min(max_release, max(0.0, excess * 0.75))
        else:
            pre_release = 0.0

        available = max(0.0, storage - pre_release) + inflow
        overflow = max(0.0, available - cap)
        after_overflow = available - overflow
        usable = max(0.0, after_overflow - reserve)
        supplied = min(req.daily_demand_l, usable)
        shortage = max(0.0, req.daily_demand_l - supplied)
        ending = max(0.0, min(cap, after_overflow - supplied))

        total_overflow += overflow
        total_shortage += shortage
        total_supplied += supplied
        storage = ending

        rows.append({
            "day": idx,
            "rainfall_mm": round(rain_mm, 2),
            "inflow_l": round(inflow, 1),
            "pre_release_l": round(pre_release, 1),
            "overflow_l": round(overflow, 1),
            "supplied_l": round(supplied, 1),
            "shortage_l": round(shortage, 1),
            "ending_storage_l": round(ending, 1),
        })

    return {
        "policy": req.policy,
        "total_overflow_l": round(total_overflow, 1),
        "total_shortage_l": round(total_shortage, 1),
        "total_supplied_l": round(total_supplied, 1),
        "final_storage_l": round(storage, 1),
        "daily": rows,
    }

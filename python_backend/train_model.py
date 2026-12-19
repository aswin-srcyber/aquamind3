"""Train AquaMind rainfall regression models with chronological evaluation."""

from pathlib import Path
import numpy as np
import pandas as pd
import joblib
from sklearn.linear_model import LinearRegression
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

try:
    from xgboost import XGBRegressor
    HAS_XGB = True
except ImportError:
    HAS_XGB = False


FEATURE_COLUMNS = [
    "prev_rain_mm",
    "rolling_3d_mm",
    "temp_mean_c",
    "humidity_pct",
    "wind_speed_kmh",
    "month",
    "day_of_year",
]


def build_sample_weather_df(days: int = 365) -> pd.DataFrame:
    """Create a realistic synthetic monsoon dataset for quick local testing."""
    rng = np.random.default_rng(42)
    dates = pd.date_range("2025-01-01", periods=days, freq="D")
    day_of_year = dates.dayofyear.to_numpy()
    month = dates.month.to_numpy()

    seasonal = 0.5 + 0.5 * np.sin((day_of_year - 140) * 2 * np.pi / 365.0)
    humidity = np.clip(55 + 32 * seasonal + rng.normal(0, 6, days), 30, 99)
    temp_mean = np.clip(27 - 4 * seasonal + rng.normal(0, 1.8, days), 14, 38)
    wind = np.clip(8 + 9 * seasonal + rng.normal(0, 2.5, days), 2, 34)

    rain_prob = np.clip(0.12 + 0.58 * seasonal, 0.05, 0.85)
    has_rain = rng.random(days) < rain_prob
    rainfall = np.where(has_rain, rng.gamma(shape=1.6, scale=10.5 * seasonal + 3.0, size=days), 0.0)
    rainfall = np.round(np.clip(rainfall, 0, 120), 2)

    df = pd.DataFrame({
        "date": dates,
        "rainfall_mm": rainfall,
        "temp_mean_c": np.round(temp_mean, 2),
        "humidity_pct": np.round(humidity, 1),
        "wind_speed_kmh": np.round(wind, 1),
        "month": month,
        "day_of_year": day_of_year,
    })
    df["prev_rain_mm"] = df["rainfall_mm"].shift(1).fillna(0.0)
    df["rolling_3d_mm"] = df["rainfall_mm"].shift(1).rolling(3, min_periods=1).mean().fillna(0.0)
    return df


def evaluate(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    y_pred = np.clip(y_pred, 0.0, None)
    mae = float(mean_absolute_error(y_true, y_pred))
    rmse = float(np.sqrt(mean_squared_error(y_true, y_pred)))
    r2 = float(r2_score(y_true, y_pred))
    return {"mae": round(mae, 3), "rmse": round(rmse, 3), "r2": round(r2, 3)}


def main() -> None:
    data_path = Path("weather_history.csv")
    if data_path.exists():
        df = pd.read_csv(data_path, parse_dates=["date"]).sort_values("date")
        df["month"] = df["date"].dt.month
        df["day_of_year"] = df["date"].dt.dayofyear
        df["prev_rain_mm"] = df["rainfall_mm"].shift(1).fillna(0.0)
        df["rolling_3d_mm"] = df["rainfall_mm"].shift(1).rolling(3, min_periods=1).mean().fillna(0.0)
        print(f"Loaded {len(df)} rows from {data_path}")
    else:
        df = build_sample_weather_df()
        print("Using synthetic 365-day weather dataset (add weather_history.csv for real site training).")

    # Chronological 80/20 split to avoid data leakage
    split_idx = int(len(df) * 0.8)
    train_df, test_df = df.iloc[:split_idx], df.iloc[split_idx:]

    X_train, y_train = train_df[FEATURE_COLUMNS], train_df["rainfall_mm"].to_numpy()
    X_test, y_test = test_df[FEATURE_COLUMNS], test_df["rainfall_mm"].to_numpy()

    candidates = {
        "linear_regression": LinearRegression(),
        "random_forest": RandomForestRegressor(n_estimators=200, max_depth=8, random_state=42),
    }
    if HAS_XGB:
        candidates["xgboost"] = XGBRegressor(
            n_estimators=200,
            max_depth=5,
            learning_rate=0.06,
            subsample=0.85,
            random_state=42,
        )

    best_name, best_model, best_rmse = "", None, float("inf")
    for name, model in candidates.items():
        model.fit(X_train, y_train)
        preds = model.predict(X_test)
        metrics = evaluate(y_test, preds)
        print(f"{name:20s} -> MAE: {metrics['mae']:.3f} mm | RMSE: {metrics['rmse']:.3f} mm | R2: {metrics['r2']:.3f}")
        if metrics["rmse"] < best_rmse:
            best_rmse = metrics["rmse"]
            best_name = name
            best_model = model

    artifact_dir = Path("artifacts")
    artifact_dir.mkdir(exist_ok=True)
    model_path = artifact_dir / "best_rainfall_model.joblib"
    joblib.dump({"model_name": best_name, "model": best_model, "features": FEATURE_COLUMNS}, model_path)
    print(f"Saved best model ({best_name}) to {model_path}")


if __name__ == "__main__":
    main()

import numpy as np
from typing import Dict, Any, Optional, List
from sklearn.metrics import mean_absolute_error, root_mean_squared_error, r2_score


def compute_residual_diagnostics(y_true: np.ndarray, y_pred: np.ndarray) -> Dict[str, Any]:
    """Compute error distribution diagnostics (bias, std, percentiles, histogram) on held-out residuals."""
    residuals = y_pred - y_true  # positive = over-prediction
    abs_err = np.abs(residuals)
    summary = {
        "mean_bias": round(float(np.mean(residuals)), 2),
        "std_error": round(float(np.std(residuals)), 2),
        "p50_abs_error": round(float(np.percentile(abs_err, 50)), 2),
        "p90_abs_error": round(float(np.percentile(abs_err, 90)), 2),
        "p95_abs_error": round(float(np.percentile(abs_err, 95)), 2),
    }

    # Build a clean 10-bin histogram clamped to [-100, 100] AQI residual range
    clipped = np.clip(residuals, -100.0, 100.0)
    counts, edges = np.histogram(clipped, bins=10, range=(-100.0, 100.0))
    histogram: List[Dict[str, Any]] = []
    for i in range(len(counts)):
        histogram.append({
            "bucket": f"{int(edges[i])} to {int(edges[i + 1])}",
            "count": int(counts[i]),
            "min_err": int(edges[i]),
            "max_err": int(edges[i + 1]),
        })

    return {
        "summary": summary,
        "histogram": histogram,
    }


def compute_regression_metrics(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    baseline_pred: Optional[np.ndarray] = None,
    persistence_lag1_pred: Optional[np.ndarray] = None,
    persistence_lag24_pred: Optional[np.ndarray] = None,
) -> Dict[str, Any]:
    """
    Computes standard regression evaluation metrics comparing predictions to ground truth,
    plus comparisons against Mean, Lag-1 Persistence, and Lag-24 Seasonal Persistence baselines.
    """
    mae = float(mean_absolute_error(y_true, y_pred))
    rmse = float(root_mean_squared_error(y_true, y_pred))
    r2 = float(r2_score(y_true, y_pred))

    # Avoid zero division in MAPE
    mask = y_true > 0
    mape = float(np.mean(np.abs((y_true[mask] - y_pred[mask]) / y_true[mask])) * 100) if np.any(mask) else 0.0

    metrics: Dict[str, Any] = {
        "mae": round(mae, 2),
        "rmse": round(rmse, 2),
        "r2": round(r2, 4),
        "mape_percent": round(mape, 2),
    }

    if baseline_pred is not None:
        base_mae = float(mean_absolute_error(y_true, baseline_pred))
        base_rmse = float(root_mean_squared_error(y_true, baseline_pred))
        mae_improvement = ((base_mae - mae) / base_mae) * 100 if base_mae > 0 else 0.0
        metrics["baseline_mae"] = round(base_mae, 2)
        metrics["baseline_rmse"] = round(base_rmse, 2)
        metrics["mae_improvement_percent"] = round(mae_improvement, 2)

    if persistence_lag1_pred is not None and len(persistence_lag1_pred) == len(y_true):
        p1_mae = float(mean_absolute_error(y_true, persistence_lag1_pred))
        p1_rmse = float(root_mean_squared_error(y_true, persistence_lag1_pred))
        p1_r2 = float(r2_score(y_true, persistence_lag1_pred))
        metrics["persistence_lag1_mae"] = round(p1_mae, 2)
        metrics["persistence_lag1_rmse"] = round(p1_rmse, 2)
        metrics["persistence_lag1_r2"] = round(p1_r2, 4)
        metrics["vs_lag1_improvement_percent"] = round(((p1_mae - mae) / p1_mae) * 100, 2) if p1_mae > 0 else 0.0

    if persistence_lag24_pred is not None and len(persistence_lag24_pred) == len(y_true):
        p24_mae = float(mean_absolute_error(y_true, persistence_lag24_pred))
        p24_rmse = float(root_mean_squared_error(y_true, persistence_lag24_pred))
        metrics["persistence_lag24_mae"] = round(p24_mae, 2)
        metrics["persistence_lag24_rmse"] = round(p24_rmse, 2)
        metrics["vs_lag24_improvement_percent"] = round(((p24_mae - mae) / p24_mae) * 100, 2) if p24_mae > 0 else 0.0

    return metrics

import React, { useState, useEffect, useCallback } from 'react';
import {
  Cpu,
  TrendingUp,
  RefreshCw,
  Sliders,
  CheckCircle2,
  AlertCircle,
  History,
  BarChart2,
  Brain,
  Layers,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { ModelMetrics, ModelVersionItem } from '../types';
import { api } from '../services/api';
import { SkeletonChart } from '../components/SkeletonLoader';
import { useToast } from '../context/ToastContext';

export const ModelPerformancePage: React.FC = () => {
  const toast = useToast();
  const [modelData, setModelData] = useState<ModelMetrics | null>(null);
  const [versions, setVersions] = useState<ModelVersionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retraining, setRetraining] = useState(false);
  const [activatingVersion, setActivatingVersion] = useState<string | null>(null);
  const [selectedAlgo, setSelectedAlgo] = useState('HistGradientBoosting');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadMetrics = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [metrics, versionList] = await Promise.all([
        api.getModelMetrics(),
        api.getModelVersions().catch(() => ({ total: 0, versions: [] })),
      ]);
      setModelData(metrics);
      setVersions(versionList.versions || []);
    } catch (e: any) {
      setError(e.message || 'Failed to load model evaluation telemetry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  const handleRetrain = async () => {
    try {
      setRetraining(true);
      setStatusMessage(null);
      setError(null);
      const res = await api.triggerTrainModel(selectedAlgo);
      const msg = `Trained and activated ${res.model_name} (${res.version}) — R² ${res.metrics?.r2}, MAE ${res.metrics?.mae}.`;
      setStatusMessage(msg);
      toast.success('Model trained & activated', msg);
      await loadMetrics();
    } catch (e: any) {
      const msg = `Retraining failed: ${e.message}`;
      setError(msg);
      toast.error('Training error', e.message);
    } finally {
      setRetraining(false);
    }
  };

  const handleActivateVersion = async (version: string) => {
    try {
      setActivatingVersion(version);
      setStatusMessage(null);
      setError(null);
      await api.activateModelVersion(version);
      setStatusMessage(`Switched active serving model to ${version}.`);
      toast.success('Active model switched', `Now serving predictions from ${version}.`);
      await loadMetrics();
    } catch (e: any) {
      setError(e.message || 'Failed to activate version.');
      toast.error('Activation failed', e.message);
    } finally {
      setActivatingVersion(null);
    }
  };

  const baselineBars = modelData
    ? [
        { name: 'Active ML Model', mae: modelData.metrics.mae },
        ...(modelData.metrics.persistence_lag1_mae != null ? [{ name: 'Lag-1 Persistence', mae: modelData.metrics.persistence_lag1_mae }] : []),
        ...(modelData.metrics.persistence_lag24_mae != null ? [{ name: 'Lag-24 Seasonal', mae: modelData.metrics.persistence_lag24_mae }] : []),
        ...(modelData.metrics.baseline_mae != null ? [{ name: 'Mean Baseline', mae: modelData.metrics.baseline_mae }] : []),
      ]
    : [];

  const pollutantList = modelData?.pollutant_metrics
    ? Object.entries(modelData.pollutant_metrics)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-3xl glass-panel border border-emerald-500/20">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full accent-cyan-pill text-xs font-semibold uppercase tracking-wider mb-2">
            <Cpu className="w-3.5 h-3.5" />
            <span>ML Validation, Benchmarks &amp; Explainability</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Model Performance &amp; Registry
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
            Chronological out-of-sample evaluation (MAE, RMSE, R²), TimeSeriesSplit CV, multi-regressor comparison, per-pollutant accuracy, and Explainable AI feature importances.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedAlgo}
            onChange={(e) => setSelectedAlgo(e.target.value)}
            aria-label="Select regression algorithm"
            className="px-3 py-2 rounded-xl glass-input text-xs font-medium"
          >
            <option value="HistGradientBoosting">HistGradientBoosting</option>
            <option value="RandomForest">RandomForest</option>
            <option value="ExtraTrees">ExtraTrees</option>
            <option value="Ridge">Ridge (Linear Baseline)</option>
          </select>

          <button
            onClick={handleRetrain}
            disabled={retraining}
            className="btn-cinematic-emerald px-4 py-2 rounded-xl text-xs flex items-center gap-2 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${retraining ? 'animate-spin' : ''}`} />
            {retraining ? 'Training Pipeline...' : 'Retrain & Benchmark'}
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading || !modelData ? (
        !error ? <SkeletonChart /> : null
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="glass-card border border-emerald-500/15 rounded-2xl p-5">
              <span className="text-[11px] text-slate-400 uppercase font-mono font-bold">Held-Out R²</span>
              <div className="text-3xl font-black text-emerald-500 mt-1 tabular-nums">
                {modelData.metrics.r2}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 font-mono">
                {(modelData.metrics.r2 * 100).toFixed(1)}% variance explained
              </div>
            </div>

            <div className="glass-card border border-emerald-500/15 rounded-2xl p-5">
              <span className="text-[11px] text-slate-400 uppercase font-mono font-bold">Held-Out MAE</span>
              <div className="text-3xl font-black text-white mt-1 tabular-nums">
                {modelData.metrics.mae} <span className="text-xs font-mono font-normal text-slate-400">AQI</span>
              </div>
              <div className="text-[11px] text-emerald-500 mt-1 font-semibold">
                {modelData.metrics.mae_improvement_percent ?? 0}% better than mean
              </div>
            </div>

            <div className="glass-card border border-emerald-500/15 rounded-2xl p-5">
              <span className="text-[11px] text-slate-400 uppercase font-mono font-bold">Held-Out RMSE</span>
              <div className="text-3xl font-black text-cyan-500 mt-1 tabular-nums">
                {modelData.metrics.rmse}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 font-mono">
                MAPE: {modelData.metrics.mape_percent}%
              </div>
            </div>

            <div className="glass-card border border-emerald-500/15 rounded-2xl p-5">
              <span className="text-[11px] text-slate-400 uppercase font-mono font-bold">TimeSeriesSplit CV</span>
              <div className="text-2xl font-black text-white mt-1 tabular-nums">
                {modelData.cv_metrics ? `${modelData.cv_metrics.cv_mae_mean} ± ${modelData.cv_metrics.cv_mae_std}` : '—'}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 font-mono">
                {modelData.cv_metrics ? `${modelData.cv_metrics.n_splits}-fold CV MAE (R² ${modelData.cv_metrics.cv_r2_mean})` : 'Retrain for CV stats'}
              </div>
            </div>

            <div className="glass-card border border-emerald-500/15 rounded-2xl p-5">
              <span className="text-[11px] text-slate-400 uppercase font-mono font-bold">Active Version</span>
              <div className="text-sm font-bold text-white mt-1 truncate">{modelData.model_name}</div>
              <div className="text-[11px] font-mono text-slate-400 mt-1 truncate">{modelData.version}</div>
              <div className="text-[10px] text-slate-400 mt-1 font-mono">
                {modelData.train_samples.toLocaleString()} / {modelData.test_samples.toLocaleString()} split
              </div>
            </div>
          </div>

          {/* 6 Criteria Pollutant Sub-Model Metrics */}
          {pollutantList.length > 0 && (
            <div className="glass-panel border border-emerald-500/20 rounded-2xl p-6 space-y-3">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-500" />
                Criteria Pollutant Sub-Model Accuracy (Chronological Test Set)
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {pollutantList.map(([pol, met]) => (
                  <div key={pol} className="p-3.5 rounded-xl bg-forest-900/50 border border-emerald-500/15 font-mono text-xs">
                    <span className="text-[11px] font-bold uppercase text-cyan-500 block">{pol}</span>
                    <div className="text-lg font-black text-white mt-1">MAE {met.mae}</div>
                    <div className="text-[11px] text-emerald-500">R² {met.r2}</div>
                    <div className="text-[10px] text-slate-400">RMSE {met.rmse}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Actual vs Predicted */}
          <div className="glass-panel border border-emerald-500/20 rounded-3xl p-6">
            <h2 className="text-base font-bold text-white flex items-center gap-2 mb-1">
              <TrendingUp className="w-5 h-5 text-emerald-500" />
              Actual vs. Predicted AQI (Held-Out Chronological Test Set)
            </h2>
            <p className="text-xs text-slate-400 mb-4">
              Out-of-sample test predictions with 10th–90th quantile intervals.
            </p>
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={modelData.actual_vs_predicted_sample}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                  <XAxis dataKey="timestamp" stroke="#64748b" fontSize={10} tickFormatter={(val) => String(val).split(' ')[0]} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="actual" name="Actual AQI" stroke="#64748B" strokeWidth={2} dot={{ r: 1.5 }} />
                  <Line type="monotone" dataKey="predicted" name="Predicted AQI" stroke="#10B981" strokeWidth={2.5} dot={{ r: 1.5 }} />
                  <Line type="monotone" dataKey="upper" name="90th Pct" stroke="#D97706" strokeDasharray="3 3" dot={false} />
                  <Line type="monotone" dataKey="lower" name="10th Pct" stroke="#2BB2C4" strokeDasharray="3 3" dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Explainable AI: Global Feature Importance + Residual Error Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {modelData.feature_importances && modelData.feature_importances.length > 0 && (
              <div className="glass-panel border border-emerald-500/20 rounded-2xl p-6 space-y-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Brain className="w-4 h-4 text-emerald-500" />
                  Explainable AI: Global Permutation Feature Importance
                </h3>
                <p className="text-xs text-slate-400">
                  Measured on the held-out future test split (top 10 predictive drivers).
                </p>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={modelData.feature_importances.slice(0, 10)} layout="vertical" margin={{ left: 20, right: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                      <XAxis type="number" stroke="#64748b" fontSize={11} tickFormatter={(v) => `${(v * 100).toFixed(0)}%`} />
                      <YAxis type="category" dataKey="feature" stroke="#64748b" fontSize={10} width={118} />
                      <Tooltip formatter={(value: any) => [`${(Number(value) * 100).toFixed(2)}%`, 'Importance']} />
                      <Bar dataKey="importance" fill="#10B981" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {modelData.residual_histogram && modelData.residual_histogram.length > 0 && (
              <div className="glass-panel border border-emerald-500/20 rounded-2xl p-6 space-y-3">
                <h3 className="text-sm font-bold text-white">Residual Error Distribution (Pred − Actual)</h3>
                <p className="text-xs text-slate-400">
                  Symmetric zero-centered error histogram across test observations.
                </p>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={modelData.residual_histogram}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                      <XAxis dataKey="bucket" stroke="#64748b" fontSize={9} />
                      <YAxis stroke="#64748b" fontSize={11} />
                      <Tooltip />
                      <Bar dataKey="count" name="Samples" fill="#2BB2C4" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                {modelData.residuals_summary && (
                  <p className="text-[11px] font-mono text-slate-400">
                    Bias: {modelData.residuals_summary.mean_bias} • P50 |err|: {modelData.residuals_summary.p50_abs_error} • P90 |err|: {modelData.residuals_summary.p90_abs_error}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Multi-Model Comparison + Baselines */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-panel border border-emerald-500/20 rounded-2xl p-6 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-emerald-500" />
                MAE vs Baselines (Lower is Better)
              </h3>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={baselineBars}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                    <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip />
                    <Bar dataKey="mae" name="MAE (AQI)" fill="#0F6E4A" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              {modelData.metrics.vs_lag1_improvement_percent != null && (
                <p className="text-[11px] text-slate-400">
                  vs Lag-1 Persistence: <strong>{modelData.metrics.vs_lag1_improvement_percent}%</strong> error reduction • vs Lag-24 Seasonal: <strong>{modelData.metrics.vs_lag24_improvement_percent ?? '—'}%</strong>.
                </p>
              )}
            </div>

            {modelData.model_comparison && modelData.model_comparison.length > 0 && (
              <div className="glass-panel border border-emerald-500/20 rounded-2xl p-6 space-y-3 overflow-x-auto">
                <h3 className="text-sm font-bold text-white">Regression Model Benchmark (Identical Split)</h3>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-emerald-500/15 text-slate-400 font-mono text-[10px] uppercase">
                      <th className="py-2 pr-3">Model</th>
                      <th className="py-2 pr-3 text-right">MAE</th>
                      <th className="py-2 pr-3 text-right">RMSE</th>
                      <th className="py-2 pr-3 text-right">R²</th>
                      <th className="py-2 pr-3 text-right">Fit (s)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-500/10 font-mono">
                    {modelData.model_comparison.map((row) => (
                      <tr key={row.model_name}>
                        <td className="py-2.5 pr-3 font-sans font-semibold text-white">{row.model_name}</td>
                        <td className="py-2.5 pr-3 text-right text-emerald-500 font-bold">{row.mae}</td>
                        <td className="py-2.5 pr-3 text-right text-slate-300">{row.rmse}</td>
                        <td className="py-2.5 pr-3 text-right text-cyan-500">{row.r2}</td>
                        <td className="py-2.5 pr-3 text-right text-slate-400">{row.fit_time_sec}s</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Model Version Registry */}
          {versions.length > 0 && (
            <div className="glass-panel border border-emerald-500/20 rounded-2xl p-6 overflow-x-auto space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <History className="w-4 h-4 text-emerald-500" />
                Saved Model Versions ({versions.length})
              </h3>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-emerald-500/15 text-slate-400 font-mono text-[10px] uppercase">
                    <th className="py-2 pr-3">Version</th>
                    <th className="py-2 pr-3">Algorithm</th>
                    <th className="py-2 pr-3 text-right">R²</th>
                    <th className="py-2 pr-3 text-right">MAE</th>
                    <th className="py-2 pr-3 text-right">RMSE</th>
                    <th className="py-2 pr-3 text-right">Train / Test</th>
                    <th className="py-2 pr-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-500/10 font-mono">
                  {versions.map((v) => (
                    <tr key={v.version} className="hover:bg-emerald-500/5">
                      <td className="py-2.5 pr-3 text-white font-semibold">{v.version}</td>
                      <td className="py-2.5 pr-3 text-slate-300 font-sans">{v.model_name}</td>
                      <td className="py-2.5 pr-3 text-right text-emerald-500">{v.metrics?.r2 ?? '—'}</td>
                      <td className="py-2.5 pr-3 text-right text-white">{v.metrics?.mae ?? '—'}</td>
                      <td className="py-2.5 pr-3 text-right text-slate-300">{v.metrics?.rmse ?? '—'}</td>
                      <td className="py-2.5 pr-3 text-right text-slate-400">
                        {v.train_samples.toLocaleString()} / {v.test_samples.toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-3 text-right">
                        {v.is_active ? (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-500 font-sans font-semibold text-[10px]">
                            Active
                          </span>
                        ) : (
                          <button
                            onClick={() => handleActivateVersion(v.version)}
                            disabled={!v.file_exists || activatingVersion === v.version}
                            className="px-2.5 py-1 rounded-lg btn-cinematic-glass text-[10px] font-sans disabled:opacity-40"
                          >
                            {activatingVersion === v.version ? 'Switching...' : 'Activate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Features List */}
          <div className="glass-panel border border-emerald-500/20 rounded-2xl p-6 space-y-2">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-emerald-500" />
              Engineered Feature Set ({modelData.features_used.length})
            </h3>
            <div className="flex flex-wrap gap-2 pt-1">
              {modelData.features_used.map((feat) => (
                <span key={feat} className="px-2.5 py-1 rounded-lg bg-forest-900/60 border border-emerald-500/15 text-xs font-mono text-slate-200">
                  {feat}
                </span>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

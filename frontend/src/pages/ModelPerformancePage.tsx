import React, { useState, useEffect } from 'react';
import {
  Cpu,
  TrendingUp,
  RefreshCw,
  Sliders,
  CheckCircle2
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
  Legend
} from 'recharts';
import { ModelMetrics } from '../types';
import { api } from '../services/api';
import { SkeletonChart } from '../components/SkeletonLoader';

export const ModelPerformancePage: React.FC = () => {
  const [modelData, setModelData] = useState<ModelMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [retraining, setRetraining] = useState(false);
  const [selectedAlgo, setSelectedAlgo] = useState('HistGradientBoosting');
  const [retrainSuccess, setRetrainSuccess] = useState<string | null>(null);

  const loadMetrics = async () => {
    try {
      setLoading(true);
      const data = await api.getModelMetrics();
      setModelData(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMetrics();
  }, []);

  const handleRetrain = async () => {
    try {
      setRetraining(true);
      setRetrainSuccess(null);
      await api.triggerTrainModel(selectedAlgo);
      setRetrainSuccess(`Model successfully retrained using ${selectedAlgo}!`);
      await loadMetrics();
    } catch (e: any) {
      alert(`Retraining failed: ${e.message}`);
    } finally {
      setRetraining(false);
    }
  };

  return (
    <div className="space-y-6 animate-page-entrance">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-3xl glass-panel bg-forest-950/70 border border-emerald-500/25 shadow-spatial-glass relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-80 h-80 bg-mint-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-forest-900/90 border border-emerald-500/40 text-mint-300 text-xs font-semibold uppercase tracking-wider mb-2">
            <Cpu className="w-3.5 h-3.5 text-mint-400" />
            <span>ML Engine Telemetry & Evaluation</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight flex items-center gap-2.5">
            Model Performance & Validation
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl font-normal">
            Chronological validation metrics, baseline comparison, quantile interval checks, and online retraining
          </p>
        </div>

        {/* Retrain Trigger */}
        <div className="flex items-center gap-3 relative z-10">
          <div className="bg-forest-950/90 border border-emerald-500/30 rounded-xl px-3 py-1.5 text-xs text-white backdrop-blur-md">
            <select
              value={selectedAlgo}
              onChange={(e) => setSelectedAlgo(e.target.value)}
              className="bg-transparent text-white focus:outline-none cursor-pointer font-medium"
            >
              <option value="HistGradientBoosting" className="bg-forest-950 text-white">
                HistGradientBoostingRegressor
              </option>
              <option value="RandomForest" className="bg-forest-950 text-white">
                RandomForestRegressor
              </option>
            </select>
          </div>

          <button
            onClick={handleRetrain}
            disabled={retraining}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 via-mint-400 to-emerald-400 text-forest-950 font-bold text-xs flex items-center gap-2 shadow-glow-emerald transition-all hover:scale-105 active:scale-95 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${retraining ? 'animate-spin' : ''}`} />
            {retraining ? 'Training Pipeline Running...' : 'Retrain Model'}
          </button>
        </div>
      </div>

      {retrainSuccess && (
        <div className="p-4 rounded-2xl bg-forest-900/80 border border-emerald-500/50 text-mint-300 text-xs flex items-center gap-2 shadow-glow-emerald backdrop-blur-md">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-400" />
          <span>{retrainSuccess}</span>
        </div>
      )}

      {loading || !modelData ? (
        <SkeletonChart />
      ) : (
        <>
          {/* Metrics KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="glass-card bg-forest-950/80 border border-emerald-500/25 rounded-2xl p-5 shadow-glass">
              <span className="text-[11px] text-slate-400 uppercase font-mono font-bold">R² Coefficient</span>
              <div className="text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                {modelData.metrics.r2}
              </div>
              <div className="text-xs text-slate-400 mt-2 font-mono">
                Explained Variance ({(modelData.metrics.r2 * 100).toFixed(1)}%)
              </div>
            </div>

            <div className="glass-card bg-forest-950/80 border border-emerald-500/25 rounded-2xl p-5 shadow-glass">
              <span className="text-[11px] text-slate-400 uppercase font-mono font-bold">Mean Absolute Error (MAE)</span>
              <div className="text-3xl font-black text-white mt-1">
                {modelData.metrics.mae} <span className="text-xs font-mono font-normal text-mint-300/80">AQI</span>
              </div>
              <div className="text-xs text-emerald-600 dark:text-emerald-400 mt-2 flex items-center gap-1 font-semibold">
                <span>▲ {modelData.metrics.mae_improvement_percent ?? '0'}% vs Baseline</span>
              </div>
            </div>

            <div className="glass-card bg-forest-950/80 border border-emerald-500/25 rounded-2xl p-5 shadow-glass">
              <span className="text-[11px] text-slate-400 uppercase font-mono font-bold">Root Mean Squared Error</span>
              <div className="text-3xl font-black text-emerald-700 dark:text-mint-400 mt-1">
                {modelData.metrics.rmse}
              </div>
              <div className="text-xs text-slate-400 mt-2 font-mono">
                Baseline RMSE: {modelData.metrics.baseline_rmse ?? 'N/A'}
              </div>
            </div>

            <div className="glass-card bg-forest-950/80 border border-emerald-500/25 rounded-2xl p-5 shadow-glass">
              <span className="text-[11px] text-slate-400 uppercase font-mono font-bold">PM2.5 &amp; PM10 Models</span>
              <div className="text-sm font-bold text-white mt-2 space-y-1 font-mono">
                <div>PM2.5 MAE: {modelData.metrics.pm25_mae ?? 'N/A'} (R² {modelData.metrics.pm25_r2 ?? 'N/A'})</div>
                <div>PM10 MAE: {modelData.metrics.pm10_mae ?? 'N/A'} (R² {modelData.metrics.pm10_r2 ?? 'N/A'})</div>
              </div>
            </div>

            <div className="glass-card bg-forest-950/80 border border-emerald-500/25 rounded-2xl p-5 shadow-glass">
              <span className="text-[11px] text-slate-400 uppercase font-mono font-bold">Active Architecture</span>
              <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-1 truncate">
                {modelData.model_name}
              </div>
              <div className="text-xs text-slate-400 mt-2 truncate font-mono">
                {modelData.train_samples.toLocaleString()} train / {modelData.test_samples.toLocaleString()} test
              </div>
            </div>
          </div>

          {/* Actual vs Predicted Held-Out Validation Chart */}
          <div className="glass-panel border border-emerald-500/20 rounded-3xl p-6 lg:p-8 shadow-spatial-glass relative overflow-hidden">
            <div className="flex items-center justify-between mb-4 border-b border-emerald-500/20 pb-4">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-mint-400" />
                  Actual vs. Predicted Held-Out Test Horizon
                </h2>
                <p className="text-xs text-slate-400">
                  Chronological out-of-sample evaluation: Actual observed ground-truth (white) vs model forecast (mint)
                </p>
              </div>
            </div>

            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={modelData.actual_vs_predicted_sample}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#0a2417" />
                  <XAxis dataKey="timestamp" stroke="#94a3b8" fontSize={10} tickFormatter={(val) => val.split(' ')[0]} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#04120b',
                      borderColor: '#10B981',
                      borderRadius: '1rem',
                      color: '#f8fafc',
                      fontSize: '12px',
                      boxShadow: '0 16px 40px rgba(0,0,0,0.8), 0 0 20px rgba(16,185,129,0.25)',
                    }}
                  />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="actual"
                    name="Actual Ground Truth AQI"
                    stroke="#334155"
                    strokeWidth={2}
                    dot={{ r: 2 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="predicted"
                    name="Model Predicted AQI"
                    stroke="#10B981"
                    strokeWidth={2.5}
                    dot={{ r: 2 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="upper"
                    name="90th Percentile Bound"
                    stroke="#F59E0B"
                    strokeDasharray="3 3"
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="lower"
                    name="10th Percentile Bound"
                    stroke="#34D399"
                    strokeDasharray="3 3"
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Feature Importance Visualization */}
          {modelData.feature_importances && modelData.feature_importances.length > 0 && (
            <div className="glass-panel border border-emerald-500/20 rounded-2xl p-6 shadow-glass">
              <h3 className="text-base font-bold text-white mb-1 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-emerald-500" />
                Permutation Feature Importance (Held-Out Test Set)
              </h3>
              <p className="text-xs text-slate-400 mb-4">
                Normalized contribution of temporal, lag, rolling, and meteorological features to AQI prediction accuracy.
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={modelData.feature_importances.slice(0, 10)}
                    layout="vertical"
                    margin={{ top: 4, right: 24, left: 20, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,185,129,0.12)" />
                    <XAxis type="number" stroke="#64748b" fontSize={11} tickFormatter={(v) => `${(v * 100).toFixed(0)}%`} />
                    <YAxis type="category" dataKey="feature" stroke="#64748b" fontSize={11} width={115} />
                    <Tooltip
                      formatter={(value: any) => [`${(Number(value) * 100).toFixed(2)}%`, 'Importance']}
                    />
                    <Bar dataKey="importance" fill="#10B981" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Feature Engineering Registry */}
          <div className="glass-panel border border-emerald-500/20 rounded-2xl p-6 shadow-glass">
            <h3 className="text-sm font-bold text-white mb-3 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-emerald-400" />
              Engineered Features Input Registry ({modelData.features_used.length} Features)
            </h3>
            <div className="flex flex-wrap gap-2">
              {modelData.features_used.map((feat) => (
                <span
                  key={feat}
                  className="px-3 py-1.5 rounded-lg bg-forest-950/80 border border-emerald-500/30 text-xs font-mono text-mint-300"
                >
                  {feat}
                </span>
              ))}
            </div>
            <p className="text-[11px] text-slate-400 mt-3">
              Strictly excludes future leakage: cyclical diurnal encodings, station-isolated autoregressive lags (1h, 6h, 12h, 24h), backward rolling statistics, and meteorological covariates.
            </p>
          </div>
        </>
      )}
    </div>
  );
};

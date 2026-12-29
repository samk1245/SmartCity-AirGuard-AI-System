import React, { useState } from 'react';
import {
  Activity,
  ShieldAlert,
  Flame,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  CartesianGrid,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from 'recharts';
import { CurrentSummary } from '../types';

interface PollutantAnalyticsPageProps {
  summary: CurrentSummary | null;
  selectedCity: string;
}

interface PollutantSpec {
  id: 'pm25' | 'pm10' | 'no2' | 'so2' | 'co' | 'o3';
  name: string;
  chemicalFormula: string;
  unit: string;
  cpcbStandard24h: number;
  whoStandard24h: number;
  description: string;
  primarySources: string[];
  healthImpacts: string[];
}

const POLLUTANT_SPECS: PollutantSpec[] = [
  {
    id: 'pm25',
    name: 'Fine Particulate Matter',
    chemicalFormula: 'PM2.5',
    unit: 'µg/m³',
    cpcbStandard24h: 60,
    whoStandard24h: 15,
    description: 'Microscopic particles with diameters ≤ 2.5 µm that penetrate deeply into lung alveoli and systemic circulation.',
    primarySources: ['Vehicular exhaust combustion', 'Thermal power generation', 'Biomass & crop stubble burning', 'Secondary sulfate/nitrate aerosols'],
    healthImpacts: ['Cardiovascular ischemic disease', 'Acute asthma flare-ups', 'Chronic bronchitis & COPD', 'Elevated infant pulmonary vulnerability'],
  },
  {
    id: 'pm10',
    name: 'Respirable Particulate Matter',
    chemicalFormula: 'PM10',
    unit: 'µg/m³',
    cpcbStandard24h: 100,
    whoStandard24h: 45,
    description: 'Coarse inhalable particles ≤ 10 µm that deposit primarily in upper bronchial tracts.',
    primarySources: ['Construction dust & unpaved roads', 'Crushing & grinding operations', 'Windblown soil', 'Industrial wear'],
    healthImpacts: ['Nasal & pharyngeal irritation', 'Persistent coughing', 'Aggravation of chronic respiratory disease', 'Mucosal inflammation'],
  },
  {
    id: 'no2',
    name: 'Nitrogen Dioxide',
    chemicalFormula: 'NO₂',
    unit: 'µg/m³',
    cpcbStandard24h: 80,
    whoStandard24h: 25,
    description: 'Reddish-brown gas formed during high-temperature fuel combustion and a precursor to ground-level ozone.',
    primarySources: ['Diesel and gasoline vehicles', 'Industrial boilers', 'Thermal power engines', 'Metal refining kilns'],
    healthImpacts: ['Airway inflammation', 'Increased lung infection susceptibility', 'Childhood asthma onset', 'Reduced expiratory lung capacity'],
  },
  {
    id: 'so2',
    name: 'Sulphur Dioxide',
    chemicalFormula: 'SO₂',
    unit: 'µg/m³',
    cpcbStandard24h: 80,
    whoStandard24h: 40,
    description: 'Corrosive gas produced by burning sulfur-containing coal and oil; drives secondary aerosol formation.',
    primarySources: ['Coal-fired power stations', 'Refineries & chemical plants', 'Ore smelting', 'Heavy industrial furnaces'],
    healthImpacts: ['Acute bronchoconstriction in asthmatics', 'Eye & mucosal irritation', 'Cardiovascular strain', 'Obstructive airway decline'],
  },
  {
    id: 'co',
    name: 'Carbon Monoxide',
    chemicalFormula: 'CO',
    unit: 'mg/m³',
    cpcbStandard24h: 2.0,
    whoStandard24h: 4.0,
    description: 'Colorless, odorless gas produced by incomplete combustion of carbon-based fuels.',
    primarySources: ['Idling vehicles in congestion', 'Biomass cooking stoves', 'Defective boilers & heaters', 'Refuse smoldering'],
    healthImpacts: ['Reduces blood oxygen transport (COHb)', 'Dizziness & impaired reflexes', 'Ischemic angina risk', 'Fetal hypoxemia'],
  },
  {
    id: 'o3',
    name: 'Ground-Level Ozone',
    chemicalFormula: 'O₃',
    unit: 'µg/m³',
    cpcbStandard24h: 100,
    whoStandard24h: 100,
    description: 'Secondary photochemical oxidant formed when NOx reacts with VOCs in sunlight.',
    primarySources: ['Photochemical reactions in sunlight', 'Chemical solvents & paints', 'Fuel evaporation', 'Industrial VOC emissions'],
    healthImpacts: ['Oxidative stress in lung lining', 'Chest discomfort on deep breathing', 'Asthma aggravation', 'Reduced lung elasticity'],
  },
];

export const PollutantAnalyticsPage: React.FC<PollutantAnalyticsPageProps> = ({
  summary,
  selectedCity,
}) => {
  const [activePollutantId, setActivePollutantId] = useState<PollutantSpec['id']>('pm25');

  const readings = summary?.readings || [];
  const getAverage = (key: PollutantSpec['id']) => {
    const valid = readings.filter((r) => r[key] !== undefined && r[key] !== null).map((r) => r[key] as number);
    if (!valid.length) return null;
    return Number((valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(key === 'co' ? 2 : 1));
  };

  const currentValues: Record<PollutantSpec['id'], number | null> = {
    pm25: getAverage('pm25'),
    pm10: getAverage('pm10'),
    no2: getAverage('no2'),
    so2: getAverage('so2'),
    co: getAverage('co'),
    o3: getAverage('o3'),
  };

  const activeSpec = POLLUTANT_SPECS.find((p) => p.id === activePollutantId) || POLLUTANT_SPECS[0];
  const activeValue = currentValues[activePollutantId];

  const chartData = POLLUTANT_SPECS.map((spec) => {
    const val = currentValues[spec.id];
    const ratio = val != null ? Number(((val / spec.cpcbStandard24h) * 100).toFixed(0)) : 0;
    return {
      name: spec.chemicalFormula,
      ratio,
      value: val,
      unit: spec.unit,
      standard: spec.cpcbStandard24h,
      color: ratio > 100 ? '#DC2626' : ratio > 75 ? '#D97706' : '#0F6E4A',
    };
  });

  const radarData = POLLUTANT_SPECS.map((spec) => {
    const val = currentValues[spec.id];
    return {
      pollutant: spec.chemicalFormula,
      concentrationPct: val != null ? Math.min(100, Math.round((val / spec.cpcbStandard24h) * 100)) : 0,
    };
  });

  return (
    <div className="space-y-6">
      <div className="p-6 rounded-3xl glass-panel border border-emerald-500/20">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-emerald-600 dark:text-mint-300 text-xs font-bold uppercase tracking-wider mb-1 font-mono">
              <Activity className="w-4 h-4" />
              CPCB Six-Pollutant Speciation
            </div>
            <h1 className="text-2xl lg:text-3xl font-extrabold text-white tracking-tight">
              Pollutant Analytics
            </h1>
            <p className="text-sm text-slate-300 mt-1 max-w-2xl">
              Mean concentrations across active station readings for {selectedCity === 'All' ? 'all monitored cities' : selectedCity}, compared against CPCB NAQI permissible limits.
            </p>
          </div>
          <span className="text-xs px-3.5 py-1.5 rounded-xl bg-forest-900/60 border border-emerald-500/20 text-slate-300 font-mono self-start">
            Scope: <strong className="text-white">{selectedCity}</strong> ({readings.length} stations)
          </span>
        </div>
      </div>

      {/* Pollutant Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {POLLUTANT_SPECS.map((spec) => {
          const val = currentValues[spec.id];
          const isSelected = activePollutantId === spec.id;
          const isExceeded = val !== null && val > spec.cpcbStandard24h;

          return (
            <button
              key={spec.id}
              onClick={() => setActivePollutantId(spec.id)}
              className={`p-3.5 rounded-2xl text-left transition-all border ${
                isSelected
                  ? 'bg-emerald-700/20 border-emerald-600 text-white'
                  : 'glass-card border-emerald-500/15 text-slate-300 hover:border-emerald-500/40'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-sm font-black text-emerald-600 dark:text-mint-300 font-mono">{spec.chemicalFormula}</span>
                {isExceeded && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 border border-rose-500/30">
                    HIGH
                  </span>
                )}
              </div>
              <div className="mt-1 text-lg font-black text-white font-mono tabular-nums">
                {val !== null ? val : 'N/A'}{' '}
                <span className="text-[10px] font-normal text-slate-400">{spec.unit}</span>
              </div>
              <div className="mt-0.5 text-[10px] text-slate-400 font-mono">Limit: {spec.cpcbStandard24h}</div>
            </button>
          );
        })}
      </div>

      {/* Detail + Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-6 rounded-3xl glass-card border border-emerald-500/20 space-y-5">
          <div className="flex items-start justify-between border-b border-emerald-500/15 pb-4 gap-4">
            <div>
              <h2 className="text-xl font-black text-white">
                {activeSpec.name} ({activeSpec.chemicalFormula})
              </h2>
              <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">{activeSpec.description}</p>
            </div>
            <div className="text-right font-mono shrink-0">
              <span className="text-[10px] text-slate-400 block">MEAN LEVEL</span>
              <span className="text-3xl font-black text-white tabular-nums">{activeValue ?? 'N/A'}</span>
              <span className="text-xs text-slate-400 block">{activeSpec.unit}</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="text-slate-400">vs CPCB Limit ({activeSpec.cpcbStandard24h} {activeSpec.unit})</span>
              <span className={`font-bold font-mono ${activeValue != null && activeValue > activeSpec.cpcbStandard24h ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
                {activeValue != null ? `${((activeValue / activeSpec.cpcbStandard24h) * 100).toFixed(0)}% of limit` : 'No reading'}
              </span>
            </div>
            <div className="w-full h-2.5 bg-forest-900/70 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-700 ${
                  activeValue != null && activeValue > activeSpec.cpcbStandard24h
                    ? 'bg-rose-500'
                    : activeValue != null && activeValue > activeSpec.cpcbStandard24h * 0.75
                      ? 'bg-amber-500'
                      : 'bg-emerald-600'
                }`}
                style={{ width: `${activeValue != null ? Math.min(100, (activeValue / activeSpec.cpcbStandard24h) * 100) : 0}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-slate-400 mt-1.5 font-mono">
              <span>0 {activeSpec.unit}</span>
              <span>CPCB: {activeSpec.cpcbStandard24h}</span>
              <span>WHO: {activeSpec.whoStandard24h}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-forest-900/50 border border-emerald-500/15">
              <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-bold text-xs uppercase mb-2">
                <Flame className="w-4 h-4" /> Emission Sources
              </div>
              <ul className="space-y-1 text-xs text-slate-300">
                {activeSpec.primarySources.map((src, i) => <li key={i}>• {src}</li>)}
              </ul>
            </div>
            <div className="p-4 rounded-2xl bg-forest-900/50 border border-emerald-500/15">
              <div className="flex items-center gap-2 text-rose-500 font-bold text-xs uppercase mb-2">
                <ShieldAlert className="w-4 h-4" /> Health Risks
              </div>
              <ul className="space-y-1 text-xs text-slate-300">
                {activeSpec.healthImpacts.map((imp, i) => <li key={i}>• {imp}</li>)}
              </ul>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="p-5 rounded-3xl glass-card border border-emerald-500/20">
            <h3 className="text-sm font-bold text-white mb-1">% of CPCB Permissible Ceiling</h3>
            <p className="text-xs text-slate-400 mb-3">Values above 100% exceed statutory limits.</p>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" vertical={false} />
                  <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip formatter={(val: any, _: any, item: any) => [`${val}% (${item.payload.value ?? 'N/A'} ${item.payload.unit})`, 'Ratio']} />
                  <Bar dataKey="ratio" radius={[6, 6, 0, 0]}>
                    {chartData.map((entry, idx) => <Cell key={idx} fill={entry.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="p-5 rounded-3xl glass-card border border-emerald-500/20">
            <h3 className="text-sm font-bold text-white mb-1">Multi-Pollutant Load Profile</h3>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData} outerRadius="75%">
                  <PolarGrid stroke="rgba(16,122,85,0.2)" />
                  <PolarAngleAxis dataKey="pollutant" stroke="#64748b" fontSize={11} />
                  <PolarRadiusAxis domain={[0, 100]} stroke="rgba(16,122,85,0.15)" />
                  <Radar name="% of Limit" dataKey="concentrationPct" stroke="#0F6E4A" fill="#0F6E4A" fillOpacity={0.28} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

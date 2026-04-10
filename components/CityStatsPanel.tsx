/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React from 'react';
import { SimulationMetrics, FarmDefinition } from '../types';
import { COLORS } from '../constants';

interface CityStatsPanelProps {
  metrics: SimulationMetrics;
  cityDef?: FarmDefinition;
}

const StatCard = ({ label, value, subValue, color = 'text-white', icon }: { label: string, value: string, subValue?: string, color?: string, icon?: React.ReactNode }) => (
  <div className="flex flex-col justify-center border-r border-white/5 last:border-r-0 px-5 min-w-[120px] h-full">
    <span className="text-[8px] font-bold text-stone-400 uppercase tracking-widest mb-1.5 flex items-center gap-1.5">
      {icon}
      {label}
    </span>
    <div className={`text-lg font-mono font-medium tracking-tight ${color}`}>
      {value}
    </div>
    {subValue && <div className="text-[9px] font-mono text-stone-500 mt-1">{subValue}</div>}
  </div>
);

const ProgressBar = ({ label, value, max, color }: { label: string, value: number, max: number, color: string }) => {
  const pct = Math.min(100, Math.max(0, (value / (max || 1)) * 100));
  return (
    <div className="w-full">
      <div className="flex justify-between text-[8px] mb-1 font-mono text-stone-400 font-medium">
        <span>{label}</span>
        <span className="text-stone-200">{Math.round(value)} MW</span>
      </div>
      <div className="h-1.5 w-full bg-stone-800 rounded-full overflow-hidden border border-white/5">
        <div className="h-full transition-all duration-500 ease-out" style={{ width: `${pct}%`, backgroundColor: color }}></div>
      </div>
    </div>
  );
};

export const CityStatsPanel = ({ metrics, cityDef }: CityStatsPanelProps) => {
  const netEnergy = metrics.totalPower - metrics.consumption;
  const loadPct = (metrics.consumption / (metrics.totalPower || 1)) * 100;
  const displayLoad = Math.min(100, Math.max(0, loadPct));
  
  // Formatters
  const fmtNum = (n: number) => n.toLocaleString();
  const fmtMoney = (n: number) => `$${n.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}M`;

  return (
    <div className="absolute bottom-6 left-6 right-6 h-32 glass-panel rounded-xl flex items-center justify-between z-40 animate-slide-in-right bg-stone-900/95 backdrop-blur-xl border border-white/10 shadow-2xl overflow-hidden ring-1 ring-black/20">
      
      {/* 1. Identity & Population */}
      <div className="h-full w-64 p-5 flex flex-col justify-between border-r border-white/10 bg-stone-900/40">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-tight flex items-center gap-2">
            <span className={`w-2 h-2 rounded-sm ${cityDef?.status === 'OPTIMAL' ? 'bg-lime-500 shadow-[0_0_8px_#84cc16]' : 'bg-amber-500'}`}></span>
            {cityDef?.name || 'Unknown Farm'}
          </h3>
          <p className="text-[9px] text-stone-400 font-mono mt-1 tracking-wide">{cityDef?.biome} BIOME /// {cityDef?.status}</p>
        </div>
        <div>
           <div className="text-[8px] font-bold text-stone-400 uppercase tracking-widest mb-0.5">Proj. Crop Yield</div>
           <div className="text-2xl font-mono text-white tracking-tighter leading-none">{fmtNum(metrics.yield)} TONS</div>
           <div className="text-[9px] text-lime-400 font-mono flex items-center gap-1 mt-0.5">
             <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg>
             +4.2% Growth
           </div>
        </div>
      </div>

      {/* 2. Key Performance Indicators */}
      <div className="flex-1 flex justify-center h-full">
        
        <StatCard 
          label="Microgrid" 
          value={`${netEnergy > 0 ? '+' : ''}${Math.round(netEnergy)} MW`}
          subValue={netEnergy > 0 ? 'Exporting to Grid' : 'Drawing from Grid'}
          color={netEnergy >= 0 ? 'text-lime-400' : 'text-amber-400'}
          icon={<div className={`w-1.5 h-1.5 rounded-full ${netEnergy >= 0 ? 'bg-lime-500' : 'bg-amber-500'} animate-pulse`}></div>}
        />

        <StatCard 
          label="OpEx Savings" 
          value={fmtMoney(metrics.opExSavings)}
          subValue="vs. Diesel Gen."
          color="text-stone-200"
        />

        <StatCard 
          label="Sustainability" 
          value={`${metrics.efficiencyScore}%`}
          subValue="Carbon Neutral"
          color="text-emerald-400"
        />

      </div>

      {/* 3. Energy Mix Visualizer */}
      <div className="h-full w-72 p-5 bg-black/20 border-l border-white/10 flex flex-col justify-center gap-3">
        <div className="flex justify-between items-end mb-0.5 border-b border-white/5 pb-1.5">
             <span className="text-[8px] font-bold text-stone-400 uppercase tracking-widest">Generation Mix</span>
             <span className="text-[9px] font-mono text-white">{Math.round(metrics.totalPower)} MW Total</span>
        </div>
        
        <div className="space-y-2">
            <ProgressBar label="WIND" value={metrics.windOutput} max={metrics.totalPower * 1.2} color={COLORS.wind} />
            <ProgressBar label="SOLAR" value={metrics.solarOutput} max={metrics.totalPower * 1.2} color={COLORS.solar} />
        </div>

        <div className="mt-0.5 flex justify-between items-center">
             <span className="text-[8px] text-stone-500 uppercase tracking-widest font-semibold">Farm Load</span>
             <div className="flex items-center gap-2">
                <div className="w-20 h-1.5 bg-stone-800 rounded-full overflow-hidden border border-white/5">
                    <div className={`h-full ${loadPct > 90 ? 'bg-amber-500' : 'bg-lime-500'}`} style={{ width: `${displayLoad}%` }}></div>
                </div>
                <span className="text-[9px] font-mono text-stone-300 font-bold">{Math.round(loadPct)}%</span>
             </div>
        </div>
      </div>

    </div>
  );
};
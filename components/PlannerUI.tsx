/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React from 'react';
import { EditorTool, SimulationMetrics } from '../types';

interface PlannerUIProps {
  activeTool: EditorTool;
  onToolChange: (tool: EditorTool) => void;
  metrics: SimulationMetrics;
  envSettings: { windSpeed: number; sunPos: number };
  onEnvChange: (key: 'windSpeed' | 'sunPos', val: number) => void;
}

export const PlannerUI = ({ activeTool, onToolChange, metrics, envSettings, onEnvChange }: PlannerUIProps) => {
  const energyTools: { id: EditorTool; label: string; icon: string }[] = [
    { id: 'ADD_TURBINE', label: 'Turbine', icon: 'M12 19l9 2-9-18-9 18 9-2zm0 0v-8' },
    { id: 'ADD_SOLAR', label: 'Agrivoltaic', icon: 'M4 6h16M4 10h16M4 14h16M4 18h16' },
  ];

  const farmTools: { id: EditorTool; label: string; icon: string }[] = [
    { id: 'ADD_FARMHOUSE', label: 'Farmhouse', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
    { id: 'ADD_BARN', label: 'Barn', icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5' },
    { id: 'ADD_SILO', label: 'Grain Silo', icon: 'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253' },
    { id: 'ADD_ROAD', label: 'Track', icon: 'M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0121 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7' },
  ];

  const natureTools: { id: EditorTool; label: string; icon: string }[] = [
    { id: 'ADD_PASTURE', label: 'Pasture', icon: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4' },
    { id: 'ADD_FOREST', label: 'Windbreak', icon: 'M5 19h14a1 1 0 00.866-1.5l-7-12.124a1 1 0 00-1.732 0l-7 12.124A1 1 0 005 19z' },
    { id: 'ADD_IRRIGATION', label: 'Irrigation', icon: 'M18.364 5.636a9 9 0 010 12.728m0 0l-2.829-2.829m2.829 2.829L21 21M15.536 8.464a5 5 0 010 7.072m0 0l-2.829-2.829m-4.243 2.829a4.978 4.978 0 01-1.414-2.83m-1.414 5.658a9 9 0 01-2.167-9.238m7.824 2.167a1 1 0 111.414 1.414m-1.414-1.414L3 3' },
    { id: 'ADD_POND', label: 'Pond', icon: 'M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25zm-2.625 6c1.636 0 2.964-1.328 2.964-2.964 0-1.636-1.328-2.964-2.964-2.964-1.636 0-2.964 1.328-2.964 2.964 2.964z' },
  ];

  const formatNum = (num: number, decimal = 1) => num.toLocaleString(undefined, { maximumFractionDigits: decimal });

  const ToolGroup = ({ title, tools }: { title: string, tools: typeof energyTools }) => (
      <div className="mb-6" role="group" aria-labelledby={`group-${title}`}>
          <h3 id={`group-${title}`} className="text-[11px] font-bold text-stone-500 uppercase tracking-wider mb-2 px-1">{title}</h3>
          <div className="grid grid-cols-2 gap-2">
              {tools.map(tool => (
                  <button
                      key={tool.id}
                      onClick={() => onToolChange(tool.id)}
                      aria-pressed={activeTool === tool.id}
                      title={tool.label}
                      className={`group relative flex items-center gap-2 px-3 py-2.5 rounded-md text-xs font-medium transition-all border focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-offset-stone-900 focus-visible:ring-lime-500 ${
                          activeTool === tool.id 
                          ? 'bg-lime-700/90 border-lime-500 text-white shadow-[0_0_12px_rgba(132,204,22,0.5)]' 
                          : 'bg-stone-800/60 border-white/5 text-stone-400 hover:bg-stone-700/80 hover:border-white/20 hover:text-stone-200'
                      }`}
                  >
                      <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={tool.icon} />
                      </svg>
                      {tool.label}
                      {/* Active indicator */}
                      {activeTool === tool.id && <div className="absolute right-2 w-1.5 h-1.5 rounded-full bg-lime-300 shadow-[0_0_5px_white]"></div>}
                  </button>
              ))}
          </div>
      </div>
  );

  return (
    <aside className="absolute left-6 top-24 bottom-8 w-80 glass-panel rounded-lg flex flex-col z-30 font-inter animate-slide-in-right overflow-hidden shadow-2xl border-t border-white/10 bg-stone-900/90">
      
      {/* KPI Section */}
      <div className="p-5 border-b border-white/10 bg-gradient-to-b from-lime-500/5 to-transparent">
        <h3 className="text-xs font-bold text-stone-300 uppercase tracking-wider mb-4 flex items-center gap-2">
            <div className="w-2 h-2 bg-lime-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(132,204,22,0.8)]"></div>
            Farm Telemetry
        </h3>
        <div className="grid grid-cols-2 gap-y-4 gap-x-4">
            <div>
                <div className="text-[10px] text-stone-400 uppercase font-semibold">Microgrid</div>
                <div className={`text-xl font-mono font-medium tracking-tight mt-0.5 ${metrics.netStatus === 'SURPLUS' ? 'text-lime-400' : 'text-amber-400'}`}>
                    {metrics.netStatus === 'SURPLUS' ? '+' : ''}{formatNum(metrics.totalPower - metrics.consumption)} MW
                </div>
            </div>
            <div>
                 <div className="text-[10px] text-stone-400 uppercase font-semibold">Proj. Yield</div>
                 <div className="text-xl font-mono font-medium text-amber-400 tracking-tight mt-0.5">{formatNum(metrics.yield)} T</div>
            </div>
            <div>
                <div className="text-[10px] text-stone-400 uppercase font-semibold">Renewables</div>
                <div className="text-sm font-mono text-stone-200 mt-0.5">{formatNum(metrics.totalPower)} MW</div>
            </div>
             <div>
                <div className="text-[10px] text-stone-400 uppercase font-semibold">OpEx</div>
                <div className="text-sm font-mono text-stone-200 mt-0.5">{formatNum(metrics.consumption)} MW</div>
            </div>
        </div>
      </div>

      {/* Scrollable Tools */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-5">
        
        <div className="flex gap-2 mb-8">
             <button
                onClick={() => onToolChange('SELECT')}
                aria-pressed={activeTool === 'SELECT'}
                className={`flex-1 py-2 rounded-md text-[11px] font-bold uppercase tracking-wider border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 ${activeTool === 'SELECT' ? 'bg-stone-700 text-white border-stone-600 shadow-md' : 'bg-transparent border-white/10 text-stone-500 hover:text-stone-300 hover:bg-stone-800'}`}
             >
                Inspect
             </button>
             <button
                onClick={() => onToolChange('REMOVE')}
                aria-pressed={activeTool === 'REMOVE'}
                className={`flex-1 py-2 rounded-md text-[11px] font-bold uppercase tracking-wider border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${activeTool === 'REMOVE' ? 'bg-rose-500/20 border-rose-500/50 text-rose-200 shadow-md' : 'bg-transparent border-white/10 text-stone-500 hover:text-stone-300 hover:bg-rose-500/10'}`}
             >
                Bulldoze
             </button>
        </div>

        <ToolGroup title="Power Systems" tools={energyTools} />
        <ToolGroup title="Farm Infrastructure" tools={farmTools} />
        <ToolGroup title="Land Management" tools={natureTools} />
        
      </div>

      {/* Footer / Simulation Params */}
      <div className="p-5 border-t border-white/10 bg-stone-900/60">
        <h3 className="text-[10px] font-bold text-stone-400 uppercase tracking-wider mb-4">Atmospheric Conditions</h3>
        
        <div className="space-y-5">
             <div className="group">
                 <div className="flex justify-between mb-1.5">
                    <label htmlFor="wind-slider" className="text-[10px] font-medium text-stone-400 uppercase">Wind Velocity</label>
                    <span className="text-[10px] font-mono text-cyan-400">{Math.round(envSettings.windSpeed * 100)}%</span>
                 </div>
                 <div className="h-2 bg-stone-800 rounded-full overflow-hidden relative border border-white/5">
                    <div className="absolute top-0 left-0 h-full bg-cyan-500" style={{ width: `${envSettings.windSpeed * 100}%` }}></div>
                    <input 
                        id="wind-slider"
                        type="range" min="0" max="1" step="0.05"
                        value={envSettings.windSpeed}
                        onChange={(e) => onEnvChange('windSpeed', parseFloat(e.target.value))}
                        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                        aria-label="Adjust Wind Speed"
                    />
                 </div>
             </div>
             
             <div className="group">
                 <div className="flex justify-between mb-1.5">
                    <label htmlFor="sun-slider" className="text-[10px] font-medium text-stone-400 uppercase">Solar Irradiance</label>
                    <span className="text-[10px] font-mono text-amber-400">{Math.round(envSettings.sunPos * 12 + 6)}:00</span>
                 </div>
                 <div className="h-2 bg-stone-800 rounded-full overflow-hidden relative border border-white/5">
                     <div className="absolute top-0 left-0 h-full bg-amber-500" style={{ width: `${envSettings.sunPos * 100}%` }}></div>
                     <input 
                        id="sun-slider"
                        type="range" min="0" max="1" step="0.05"
                        value={envSettings.sunPos}
                        onChange={(e) => onEnvChange('sunPos', parseFloat(e.target.value))}
                        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                        aria-label="Adjust Sun Position"
                    />
                 </div>
             </div>
        </div>
      </div>

    </aside>
  );
};
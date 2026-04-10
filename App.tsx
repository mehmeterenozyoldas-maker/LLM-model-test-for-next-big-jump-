/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState } from 'react';
import IsoMap from './components/IsoMap';
import StartScreen from './components/StartScreen';
import { HolisticMap } from './components/HolisticMap';
import { AppMode, ViewMode } from './types';
import { WORLD_FARMS } from './constants';

function App() {
  const [started, setStarted] = useState(false);
  const [appMode, setAppMode] = useState<AppMode>('EXPERIENCE');
  const [viewMode, setViewMode] = useState<ViewMode>('WORLD');
  const [selectedFarmId, setSelectedFarmId] = useState<string>(WORLD_FARMS[0].id);

  const handleStart = () => {
    setStarted(true);
  };

  const handleSelectFarm = (farmId: string) => {
      setSelectedFarmId(farmId);
      setViewMode('FARM');
  };

  const handleBackToWorld = () => {
      setViewMode('WORLD');
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-stone-950 text-stone-200 selection:bg-lime-500/30">
      
      {/* Intro */}
      {!started && <StartScreen onStart={handleStart} />}

      {started && (
          <>
            {/* Professional Top Bar Navigation (Only visible inside a farm view) */}
            {viewMode === 'FARM' && (
                <header role="banner" className="absolute top-0 left-0 right-0 h-16 bg-stone-900/95 border-b border-stone-800 z-50 flex items-center justify-between px-6 shadow-md backdrop-blur-md">
                    <div className="flex items-center gap-6">
                        <button 
                            onClick={handleBackToWorld} 
                            aria-label="Return to Global Map"
                            className="group flex items-center gap-2 text-stone-400 hover:text-white transition-colors text-xs font-semibold uppercase tracking-wider py-2"
                        >
                            <div className="p-1 rounded bg-stone-800 group-hover:bg-stone-700 transition-colors">
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                                </svg>
                            </div>
                            Regional Map
                        </button>
                        <div className="h-5 w-px bg-stone-700" aria-hidden="true"></div>
                        <h1 className="text-sm font-bold text-stone-100 tracking-tight">
                            {WORLD_FARMS.find(c => c.id === selectedFarmId)?.name.toUpperCase()} <span className="text-stone-500 font-medium ml-1">/// PLOT VIEW</span>
                        </h1>
                    </div>

                    <nav role="navigation" className="flex bg-stone-800/80 p-1 rounded-md border border-stone-700">
                         <button 
                            onClick={() => setAppMode('EXPERIENCE')}
                            aria-pressed={appMode === 'EXPERIENCE'}
                            className={`px-4 py-1.5 rounded text-[11px] font-bold uppercase tracking-wider transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${appMode === 'EXPERIENCE' ? 'bg-stone-600 text-white shadow-sm' : 'text-stone-400 hover:text-stone-200 hover:bg-stone-700/50'}`}
                        >
                            Live Monitor
                        </button>
                        <button 
                            onClick={() => setAppMode('PLANNER')}
                            aria-pressed={appMode === 'PLANNER'}
                            className={`px-4 py-1.5 rounded text-[11px] font-bold uppercase tracking-wider transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-lime-500 ${appMode === 'PLANNER' ? 'bg-lime-700 text-white shadow-sm' : 'text-stone-400 hover:text-stone-200 hover:bg-stone-700/50'}`}
                        >
                            Planner Mode
                        </button>
                    </nav>
                </header>
            )}

            <main role="main" className={`w-full h-full relative ${viewMode === 'FARM' ? 'pt-16' : ''}`}>
                {viewMode === 'WORLD' ? (
                    <HolisticMap onSelectCity={handleSelectFarm} />
                ) : (
                    <IsoMap 
                        appMode={appMode} 
                        farmId={selectedFarmId}
                        onBackToWorld={handleBackToWorld}
                    />
                )}
            </main>
          </>
      )}
    </div>
  );
}

export default App;
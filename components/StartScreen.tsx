/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React from 'react';

interface StartScreenProps {
  onStart: () => void;
}

const StartScreen: React.FC<StartScreenProps> = ({ onStart }) => {
  return (
    <div className="absolute inset-0 flex items-center justify-center z-50 bg-[#0c0a09] text-stone-200">
      <main className="w-full max-w-md bg-stone-900 border border-stone-800 p-8 rounded-xl shadow-2xl relative overflow-hidden ring-1 ring-white/10">
        
        {/* Abstract Deco Header */}
        <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-lime-500 via-emerald-500 to-cyan-500"></div>

        <div className="text-center mb-10">
            <h1 className="text-3xl font-bold tracking-tight text-white mb-2">AGRIVOLT <span className="font-light text-stone-400">DYNAMICS</span></h1>
            <p className="text-xs text-stone-500 font-mono uppercase tracking-widest">
                Precision Agriculture & Energy Suite v4.0
            </p>
        </div>

        <div className="space-y-4 mb-8" role="status" aria-label="System Status Checks">
            <div className="flex justify-between items-center text-xs border-b border-stone-800 pb-2">
                <span className="text-stone-500 uppercase font-semibold">Sat-Link (NDVI)</span>
                <span className="text-lime-500 font-mono flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 bg-lime-500 rounded-full"></span> ACTIVE
                </span>
            </div>
             <div className="flex justify-between items-center text-xs border-b border-stone-800 pb-2">
                <span className="text-stone-500 uppercase font-semibold">Microgrid Controller</span>
                <span className="text-lime-500 font-mono">ONLINE</span>
            </div>
             <div className="flex justify-between items-center text-xs border-b border-stone-800 pb-2">
                <span className="text-stone-500 uppercase font-semibold">Market Feed</span>
                <span className="text-amber-500 font-mono flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-pulse"></span> SYNCING
                </span>
            </div>
        </div>

        <button 
          onClick={onStart}
          autoFocus
          className="w-full py-3.5 bg-lime-700 hover:bg-lime-600 text-white font-semibold text-sm rounded-md transition-all shadow-lg focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-stone-900 focus:ring-lime-500 active:scale-[0.98]"
        >
          Initialize Dashboard
        </button>

        <footer className="mt-8 text-center">
             <p className="text-[10px] text-stone-600 font-mono">
                &copy; 2024 AgriVolt Systems. Authorized Personnel Only.
             </p>
        </footer>
      </main>
    </div>
  );
};

export default StartScreen;
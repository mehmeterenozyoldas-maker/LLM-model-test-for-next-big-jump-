
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React from 'react';

const UIOverlay = () => {
  return (
    <div className="absolute inset-0 pointer-events-none z-10 text-slate-200 flex flex-col justify-between p-6 animate-fade-in">
      
      {/* Tech Borders */}
      <div className="absolute top-6 left-6 w-32 h-32 border-l border-t border-white/20 rounded-tl-3xl pointer-events-none"></div>
      <div className="absolute top-6 right-6 w-32 h-32 border-r border-t border-white/20 rounded-tr-3xl pointer-events-none"></div>
      <div className="absolute bottom-6 left-6 w-32 h-32 border-l border-b border-white/20 rounded-bl-3xl pointer-events-none"></div>
      <div className="absolute bottom-6 right-6 w-32 h-32 border-r border-b border-white/20 rounded-br-3xl pointer-events-none"></div>

      {/* Top HUD Area */}
      <div className="flex justify-between items-start">
        {/* Live Status Widget */}
        <div className="glass-panel px-4 py-3 rounded-lg flex items-center gap-4">
           <div className="flex flex-col">
               <div className="text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-1">Grid Status</div>
               <div className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]"></div>
                  <span className="text-xs font-bold tracking-wider text-slate-100 uppercase">System Online</span>
               </div>
           </div>
           
           <div className="w-px h-8 bg-white/10"></div>
           
           <div className="flex gap-4 text-[10px] font-mono text-slate-400">
              <div className="flex flex-col">
                  <span>WIND FLUX</span>
                  <span className="text-cyan-400 font-bold tracking-tighter">ACTIVE // 98%</span>
              </div>
              <div className="flex flex-col">
                  <span>SOLAR ARRAY</span>
                  <span className="text-amber-400 font-bold tracking-tighter">NOMINAL // 100%</span>
              </div>
           </div>
        </div>
      </div>

      {/* Bottom HUD Area */}
      <div className="flex justify-between items-end">
         
         {/* Interaction Guide - Minimal */}
         <div className="flex flex-col gap-2 opacity-80 pl-4 pb-2">
            <div className="glass-panel px-3 py-1.5 rounded-full flex items-center gap-3">
               <span className="text-[10px] font-bold text-slate-400 uppercase">Gesture Control</span>
               <div className="h-3 w-px bg-white/20"></div>
               <div className="flex items-center gap-1.5">
                   <span className="w-1.5 h-1.5 bg-cyan-400 rounded-full"></span>
                   <span className="text-[10px] text-slate-300">Cam Orbit</span>
               </div>
               <div className="flex items-center gap-1.5 ml-2">
                   <span className="w-1.5 h-1.5 bg-amber-400 rounded-full"></span>
                   <span className="text-[10px] text-slate-300">Sun Position</span>
               </div>
            </div>
         </div>

         {/* Technical Footer */}
         <div className="text-right pr-4 pb-2">
             <div className="text-[9px] font-mono text-slate-500 uppercase tracking-[0.2em] mb-1">
                 Rendering Engine: WebGL 2.0 // R3F
             </div>
             <div className="text-xs font-black text-white tracking-tight flex items-center justify-end gap-2">
                 ECO-SIM <span className="text-indigo-500">PRO</span> v2.4.1
             </div>
         </div>
      </div>
    </div>
  );
};

export default UIOverlay;

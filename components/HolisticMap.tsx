/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Html, useCursor, Environment, ContactShadows, Float } from '@react-three/drei';
import * as THREE from 'three';
import { WORLD_FARMS } from '../constants';
import { FarmDefinition } from '../types';
import { EffectComposer, TiltShift2, Vignette, Bloom } from '@react-three/postprocessing';

interface HolisticMapProps {
  onSelectCity: (cityId: string) => void;
}

const MAP_WIDTH = 55;
const MAP_HEIGHT = 130;
const MAP_RES_X = 512;
const MAP_RES_Y = 1024;
const DISPLACEMENT_SCALE = 14;

// --- Procedural Generation Logic (Exported for Marker Use) ---

const fract = (x: number) => x - Math.floor(x);
const hash = (n: number) => fract(Math.sin(n) * 43758.5453123);

const noise = (x: number, z: number) => {
    const p = new THREE.Vector2(Math.floor(x), Math.floor(z));
    const f = new THREE.Vector2(fract(x), fract(z));
    f.x = f.x * f.x * (3.0 - 2.0 * f.x);
    f.y = f.y * f.y * (3.0 - 2.0 * f.y);
    const n = p.x + p.y * 57.0;
    return THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(hash(n + 0.0), hash(n + 1.0), f.x),
        THREE.MathUtils.lerp(hash(n + 57.0), hash(n + 58.0), f.x),
        f.y
    );
};

const fbm = (x: number, z: number) => {
    let total = 0.0;
    let amp = 1.0;
    let freq = 0.8; 
    let max = 0;
    for (let i = 0; i < 7; i++) {
        total += noise(x * freq, z * freq) * amp;
        max += amp;
        freq *= 2.1;
        amp *= 0.5;
    }
    return total / max;
};

// Calculates height (0-1) at a given UV coordinate
const calculateHeightAtUV = (uvX: number, uvY: number) => {
    // Generate Height (FBM)
    // Matches the texture generation parameters
    let h = fbm(uvX * 3.5, uvY * 3.5 + 42.0);
    
    // Scandes Mountain Range Bias (West/North is higher)
    const mountainSpine = Math.exp(-Math.pow((uvX - 0.38) * 5, 2)); 
    const northBias = 1.0 - uvY * 0.9; 
    
    h = h * 0.5 + mountainSpine * northBias * 0.8;
    
    // Add some micro-detail roughness
    h += (noise(uvX * 50, uvY * 50) * 0.02);
    
    return Math.max(0, Math.min(1, h));
};

// --- Texture Generation ---

const generateTextures = () => {
    const canvas = document.createElement('canvas');
    canvas.width = MAP_RES_X;
    canvas.height = MAP_RES_Y;
    const ctx = canvas.getContext('2d')!;

    // 1. Generate Shape Mask (Sweden-like)
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, MAP_RES_X, MAP_RES_Y);
    
    // Draw Sweden Shape normalized to 0-1 canvas space
    // NOTE: Canvas Y=0 is Top.
    ctx.beginPath();
    ctx.moveTo(MAP_RES_X * 0.55, MAP_RES_Y * 0.02); // Top Tip
    
    // East Coast
    ctx.lineTo(MAP_RES_X * 0.65, MAP_RES_Y * 0.15); 
    ctx.lineTo(MAP_RES_X * 0.60, MAP_RES_Y * 0.30); 
    ctx.lineTo(MAP_RES_X * 0.72, MAP_RES_Y * 0.45); 
    ctx.lineTo(MAP_RES_X * 0.65, MAP_RES_Y * 0.60); 
    ctx.lineTo(MAP_RES_X * 0.55, MAP_RES_Y * 0.75); 
    ctx.lineTo(MAP_RES_X * 0.58, MAP_RES_Y * 0.85); 
    ctx.lineTo(MAP_RES_X * 0.45, MAP_RES_Y * 0.98); // South Tip
    
    // West Coast
    ctx.lineTo(MAP_RES_X * 0.35, MAP_RES_Y * 0.90); 
    ctx.lineTo(MAP_RES_X * 0.32, MAP_RES_Y * 0.70); 
    ctx.lineTo(MAP_RES_X * 0.38, MAP_RES_Y * 0.55); 
    ctx.lineTo(MAP_RES_X * 0.35, MAP_RES_Y * 0.35); 
    ctx.lineTo(MAP_RES_X * 0.42, MAP_RES_Y * 0.15); 
    ctx.lineTo(MAP_RES_X * 0.55, MAP_RES_Y * 0.02); 
    
    ctx.closePath();
    ctx.fillStyle = 'white';
    ctx.fill();
    
    // Add Gotland Island
    ctx.beginPath();
    ctx.ellipse(MAP_RES_X * 0.72, MAP_RES_Y * 0.80, 15, 25, 0.2, 0, Math.PI * 2);
    ctx.fill();

    const alphaMap = new THREE.CanvasTexture(canvas);
    // Important: Textures are usually flipped Y in WebGL, but we are mapping directly.
    // If flipY is true (default), UV (0,0) is bottom-left, corresponds to image bottom-left.
    // We want our "Top" (North) to be at World -Z.
    // Standard Plane UV: (0,1) is Top-Left. 
    // So Image Y=0 (Top) maps to V=1. 
    
    const imgData = ctx.getImageData(0, 0, MAP_RES_X, MAP_RES_Y);
    const data = imgData.data;
    
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = MAP_RES_X;
    colorCanvas.height = MAP_RES_Y;
    const colorCtx = colorCanvas.getContext('2d')!;
    const colorImgData = colorCtx.createImageData(MAP_RES_X, MAP_RES_Y);
    const cData = colorImgData.data;

    const heightCanvas = document.createElement('canvas');
    heightCanvas.width = MAP_RES_X;
    heightCanvas.height = MAP_RES_Y;
    const heightCtx = heightCanvas.getContext('2d')!;
    const heightImgData = heightCtx.createImageData(MAP_RES_X, MAP_RES_Y);
    const hData = heightImgData.data;

    // Palette (Deeper, richer colors to handle bright lighting)
    const colSnow = { r: 240, g: 240, b: 245 }; 
    const colRock = { r: 120, g: 113, b: 108 }; // Stone-500
    const colGold = { r: 234, g: 179, b: 8 }; // Yellow-500
    const colForest = { r: 21, g: 128, b: 61 }; // Green-700
    const colLow = { r: 20, g: 83, b: 45 }; // Green-900

    for (let y = 0; y < MAP_RES_Y; y++) {
        for (let x = 0; x < MAP_RES_X; x++) {
            const i = (y * MAP_RES_X + x) * 4;
            
            if (data[i] < 10) { // Black pixel (Masked)
                cData[i] = 0; cData[i+1] = 0; cData[i+2] = 0; cData[i+3] = 0;
                hData[i] = 0; hData[i+1] = 0; hData[i+2] = 0; hData[i+3] = 0; // Zero height
                continue;
            }

            const uvX = x / MAP_RES_X;
            const uvY = y / MAP_RES_Y;
            
            const h = calculateHeightAtUV(uvX, uvY);
            
            // Height Map Value
            const hVal = Math.floor(h * 255);
            hData[i] = hVal; hData[i+1] = hVal; hData[i+2] = hVal; hData[i+3] = 255;

            // Color Map Generation
            let r, g, b;
            
            if (h > 0.70) { 
                const t = (h - 0.70) / 0.30;
                r = THREE.MathUtils.lerp(colSnow.r, 255, t);
                g = THREE.MathUtils.lerp(colSnow.g, 255, t);
                b = THREE.MathUtils.lerp(colSnow.b, 255, t);
            } else if (h > 0.55) {
                const t = (h - 0.55) / 0.15;
                r = THREE.MathUtils.lerp(colRock.r, colSnow.r, t);
                g = THREE.MathUtils.lerp(colRock.g, colSnow.g, t);
                b = THREE.MathUtils.lerp(colRock.b, colSnow.b, t);
            } else if (h > 0.35) {
                // Midlands (Forest/Gold mix)
                const t = (h - 0.35) / 0.20;
                r = THREE.MathUtils.lerp(colGold.r, colRock.r, t);
                g = THREE.MathUtils.lerp(colGold.g, colRock.g, t);
                b = THREE.MathUtils.lerp(colGold.b, colRock.b, t);
            } else {
                // Lowlands
                const t = h / 0.35;
                r = THREE.MathUtils.lerp(colLow.r, colForest.r, t);
                g = THREE.MathUtils.lerp(colLow.g, colForest.g, t);
                b = THREE.MathUtils.lerp(colLow.b, colForest.b, t);
            }

            // Texture Grain
            const grain = (Math.random() - 0.5) * 20;
            cData[i] = Math.max(0, Math.min(255, r + grain));
            cData[i+1] = Math.max(0, Math.min(255, g + grain));
            cData[i+2] = Math.max(0, Math.min(255, b + grain));
            cData[i+3] = 255;
        }
    }

    colorCtx.putImageData(colorImgData, 0, 0);
    const colorMap = new THREE.CanvasTexture(colorCanvas);
    colorMap.colorSpace = THREE.SRGBColorSpace;
    
    heightCtx.putImageData(heightImgData, 0, 0);
    const displacementMap = new THREE.CanvasTexture(heightCanvas);

    return { alphaMap, colorMap, displacementMap };
};

// --- Components ---

const RealisticSweden = () => {
    const { alphaMap, colorMap, displacementMap } = useMemo(() => generateTextures(), []);
    
    return (
        <group position={[-5, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <mesh castShadow receiveShadow>
                {/* High Res Plane for accurate displacement */}
                <planeGeometry args={[MAP_WIDTH, MAP_HEIGHT, 512, 1024]} />
                <meshStandardMaterial 
                    map={colorMap}
                    alphaMap={alphaMap}
                    displacementMap={displacementMap}
                    displacementScale={DISPLACEMENT_SCALE} 
                    displacementBias={-2} // Pull down slightly so water is at 0
                    transparent={true}
                    alphaTest={0.1} 
                    roughness={0.9} 
                    metalness={0.1}
                    side={THREE.DoubleSide}
                />
            </mesh>
            
            {/* Fake Thickness (Dark extrusion) */}
             <mesh position={[0, 0, -2.0]}>
                <planeGeometry args={[MAP_WIDTH, MAP_HEIGHT]} />
                <meshBasicMaterial 
                    alphaMap={alphaMap} 
                    transparent 
                    color="#0f172a" 
                    opacity={0.9} 
                    alphaTest={0.2} 
                />
            </mesh>
        </group>
    );
};

const PinMarker: React.FC<{ farm: FarmDefinition, onSelect: (id: string) => void }> = ({ farm, onSelect }) => {
    const [hovered, setHovered] = useState(false);
    useCursor(hovered);
    
    // 1. Map Coordinates (Generic) to Local Plane Space
    // Farm coords: X [-80, 80], Z [-300, 300] roughly
    // Map geometry: X [-27.5, 27.5], Z [-65, 65]
    // Scaling factor: 0.2
    const mapX = farm.coordinates[0] * 0.2 - 5; // Offset to match centered mesh
    const mapZ = farm.coordinates[1] * 0.2 + 5;
    
    // 2. Calculate Height at this position
    // Map X range is roughly -32 to 22. Map Z range -60 to 70.
    // Normalized UV X: (mapX - (-27.5)) / 55 -> (mapX + 27.5) / 55
    // Normalized UV Y: (mapZ - (-65)) / 130 -> (mapZ + 65) / 130 ?? 
    // Wait, Plane UV (0,1) is Top-Left. World -Z is Top.
    // Local Y (along plane) goes from +H/2 (Top) to -H/2 (Bottom).
    // mapZ is World Z. 
    // Plane is rotated -90 X. 
    // World +Z = Plane -Y (Bottom). World -Z = Plane +Y (Top).
    // So LocalY = -mapZ.
    // V = (LocalY + H/2) / H = (-mapZ + 65) / 130.
    
    // LocalX = mapX + 5 (Undo group offset).
    // U = (LocalX + W/2) / W = (mapX + 5 + 27.5) / 55.

    const uvX = (mapX + 5 + MAP_WIDTH/2) / MAP_WIDTH;
    const uvY = (-mapZ + MAP_HEIGHT/2) / MAP_HEIGHT;

    const terrainH = calculateHeightAtUV(uvX, uvY);
    // Real World Height = terrainH * DISPLACEMENT_SCALE + BIAS
    const groundY = (terrainH * DISPLACEMENT_SCALE) - 2; 

    const pinColor = farm.status === 'OPTIMAL' ? '#a3e635' : farm.status === 'LOW_POWER' ? '#fbbf24' : '#f87171';

    return (
        <group position={[mapX, 0, mapZ]}>
            {/* Ground Point */}
            <mesh position={[0, groundY, 0]}>
                <circleGeometry args={[0.3, 8]} rotation={[-Math.PI/2, 0, 0]} />
                <meshBasicMaterial color="white" opacity={0.5} transparent />
            </mesh>

            {/* Line */}
            <mesh position={[0, groundY + 5, 0]}>
                <cylinderGeometry args={[0.05, 0.05, 10]} />
                <meshBasicMaterial color="white" transparent opacity={0.4} />
            </mesh>
            
            <Float speed={2} rotationIntensity={0} floatIntensity={1} floatingRange={[0.5, 1]}>
                <group position={[0, groundY + 10, 0]}>
                    {/* The Head */}
                    <mesh 
                        onClick={(e) => { e.stopPropagation(); onSelect(farm.id); }}
                        onPointerOver={() => setHovered(true)}
                        onPointerOut={() => setHovered(false)}
                    >
                        <sphereGeometry args={[1.5, 32, 32]} />
                        <meshStandardMaterial 
                            color={pinColor}
                            roughness={0.2}
                            emissive={pinColor}
                            emissiveIntensity={0.6}
                        />
                    </mesh>

                    {/* Glass coating */}
                    <mesh scale={1.2}>
                        <sphereGeometry args={[1.5, 32, 32]} />
                        <meshPhysicalMaterial 
                            transparent 
                            opacity={0.3} 
                            roughness={0} 
                            metalness={0.2} 
                            color="white"
                            clearcoat={1}
                        />
                    </mesh>

                    {/* Label */}
                    <Html position={[2.5, 0, 0]} center style={{ pointerEvents: 'none' }}>
                        <div className={`transition-all duration-300 ${hovered ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2'}`}>
                             <div className="bg-slate-900/90 backdrop-blur text-white px-3 py-1.5 rounded-lg shadow-xl border border-white/10 flex flex-col items-start min-w-[120px]">
                                <span className="text-[10px] font-bold uppercase tracking-wider">{farm.name}</span>
                                <span className="text-[8px] text-slate-300 font-mono mt-0.5">{farm.biome} // {farm.netEnergy}MW</span>
                             </div>
                        </div>
                    </Html>
                </group>
            </Float>
        </group>
    )
}

const BackgroundEnvironment = () => {
    return (
        <>
            <Environment preset="night" />
            <fog attach="fog" args={['#0f172a', 100, 500]} />
            
            {/* Lighting Setup */}
            <ambientLight intensity={0.4} color="#1e293b" />
            
            {/* Key Light - Cool Blueish White */}
            <directionalLight 
                position={[-80, 50, 40]} 
                intensity={1.2} 
                color="#e0f2fe"
                castShadow 
                shadow-mapSize={[2048, 2048]}
            />
            
            {/* Rim Light - Warm highlight to define shape */}
            <directionalLight position={[60, 20, -60]} intensity={1.5} color="#fbbf24" />
            
            {/* Fill Light */}
            <directionalLight position={[0, 80, 0]} intensity={0.2} color="#0ea5e9" />
        </>
    )
}

export const HolisticMap = ({ onSelectCity }: HolisticMapProps) => {
  return (
    // Deep Blue Gradient for Professional Look
    <div className="w-full h-full bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-slate-800 via-slate-900 to-black relative animate-fade-in overflow-hidden">
         
         {/* Top Header */}
         <header className="absolute top-0 left-0 w-full h-24 z-10 px-8 pt-6 flex justify-between items-start pointer-events-none">
            <div>
                 <h1 className="text-2xl font-black text-white tracking-tighter drop-shadow-md">
                    SVERIGE <span className="font-light text-sky-400 opacity-80">AGRI-VIEW</span>
                 </h1>
                 <div className="flex items-center gap-2 mt-1">
                     <div className="h-0.5 w-8 bg-sky-500 rounded-full"></div>
                     <span className="text-[10px] text-slate-400 font-mono tracking-widest uppercase shadow-sm">Real-time Relief Map</span>
                 </div>
            </div>
            
            <div className="flex gap-8 bg-black/20 backdrop-blur-md p-3 rounded-xl border border-white/5">
                <div className="text-right">
                    <div className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">National Yield</div>
                    <div className="text-xl font-mono text-white font-bold tracking-tight drop-shadow-sm">4.2M T</div>
                </div>
                <div className="w-px h-8 bg-white/10"></div>
                 <div className="text-right">
                    <div className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Energy Surplus</div>
                    <div className="text-xl font-mono text-lime-400 font-bold tracking-tight drop-shadow-sm">+128 MW</div>
                </div>
            </div>
        </header>

        {/* Legend */}
        <div className="absolute bottom-10 left-10 bg-black/40 backdrop-blur-md p-5 rounded-2xl shadow-2xl border border-white/10 z-10 w-48">
            <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-3 border-b border-white/10 pb-2">Topography</h3>
            <div className="space-y-2.5">
                <div className="flex items-center gap-3">
                    <div className="w-3 h-3 rounded bg-slate-200 border border-slate-500 shadow-sm"></div>
                    <span className="text-[10px] text-slate-300 font-bold">Highland / Snow</span>
                </div>
                <div className="flex items-center gap-3">
                    <div className="w-3 h-3 rounded bg-yellow-600 shadow-sm"></div>
                    <span className="text-[10px] text-slate-300 font-bold">Midland / Forest</span>
                </div>
                <div className="flex items-center gap-3">
                    <div className="w-3 h-3 rounded bg-emerald-800 shadow-sm"></div>
                    <span className="text-[10px] text-slate-300 font-bold">Lowland / Crops</span>
                </div>
            </div>
        </div>

        <Canvas shadows dpr={[1, 1.5]} camera={{ position: [-80, 100, 100], fov: 30 }} gl={{ toneMapping: THREE.ReinhardToneMapping, toneMappingExposure: 1.2 }}>
            <BackgroundEnvironment />
            
            <group position={[0, -10, 0]}>
                <RealisticSweden />
                
                {WORLD_FARMS.map(farm => (
                    <PinMarker key={farm.id} farm={farm} onSelect={onSelectCity} />
                ))}
            </group>

            <OrbitControls 
                autoRotate 
                autoRotateSpeed={0.5} 
                minPolarAngle={0} 
                maxPolarAngle={Math.PI / 2.2}
                minDistance={80}
                maxDistance={300}
                enablePan={false}
            />
            
            <EffectComposer disableNormalPass>
                <TiltShift2 blur={0.05} />
                <Bloom luminanceThreshold={1.2} intensity={0.6} radius={0.4} />
                <Vignette eskil={false} offset={0.1} darkness={0.4} />
            </EffectComposer>
        </Canvas>
    </div>
  );
};

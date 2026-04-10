/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useMemo, useRef, useState, useEffect } from 'react';
import { Canvas, useFrame, useThree, ThreeEvent } from '@react-three/fiber';
import { OrbitControls, Environment, Instances, Instance, BakeShadows, PerspectiveCamera } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette, ToneMapping } from '@react-three/postprocessing';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { COLORS, SCENE_SIZE, TURBINE_COUNT, SOLAR_COUNT, SIM_CONFIG, BUILDINGS, WORLD_FARMS } from '../constants';
import { AppMode, EditorTool, EnergyStation, GestureState, SceneData, SimulationMetrics, BuildingData, BuildingType } from '../types';
import { HandControlSystem } from './HandControlSystem';
import { PlannerUI } from './PlannerUI';
import { CityStatsPanel } from './CityStatsPanel';

// --- Biome Configuration ---

const BIOME_CONFIG = {
    VALLEY: {
        grassBase: '#3f6212', // Lush Green
        grassPeak: '#bef264', // Lime
        dirt: '#57534e',
        fog: '#f7fee7',
        sky: '#dcfce7',
        noiseScale: 0.8,
        roughness: 1.0,
        treeType: 'mixed'
    },
    MESA: {
        grassBase: '#a16207', // Ochre
        grassPeak: '#fcd34d', // Yellow
        dirt: '#7c2d12', // Red Clay
        fog: '#fff7ed', // Warm Dust
        sky: '#ffedd5',
        noiseScale: 0.5, 
        roughness: 0.4,
        treeType: 'shrub'
    },
    HIGHLAND: {
        grassBase: '#166534', // Pine Green
        grassPeak: '#86efac', 
        dirt: '#475569', // Slate
        fog: '#f8fafc',
        sky: '#f1f5f9',
        noiseScale: 1.8, // Hills
        roughness: 1.5,
        treeType: 'pine'
    },
    DELTA: {
        grassBase: '#065f46', // Teal Green
        grassPeak: '#34d399', 
        dirt: '#292524', // Mud
        fog: '#ecfeff',
        sky: '#cffafe',
        noiseScale: 0.3, // Flat
        roughness: 0.2,
        treeType: 'mangrove'
    }
};

// --- Shaders & Materials ---

const HeatmapMaterial = {
  uniforms: {
    maxHeight: { value: 40.0 },
    windColor: { value: new THREE.Color(COLORS.wind) },
    solarColor: { value: new THREE.Color(COLORS.solar) },
    opacity: { value: 0.3 }
  },
  vertexShader: `
    varying float vHeight;
    varying vec2 vUv;
    void main() {
      vUv = uv;
      vHeight = position.y;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float maxHeight;
    uniform vec3 windColor;
    uniform vec3 solarColor;
    uniform float opacity;
    varying float vHeight;
    varying vec2 vUv;
    
    void main() {
      float h = smoothstep(-10.0, maxHeight, vHeight);
      vec3 col = mix(solarColor, windColor, h);
      float grid = step(0.98, fract(vUv.x * 40.0)) + step(0.98, fract(vUv.y * 40.0));
      col = mix(col, vec3(1.0), grid * 0.5);
      gl_FragColor = vec4(col, opacity * (0.3 + h * 0.4));
    }
  `
};

const EnergyFlowMaterial = {
  uniforms: {
    time: { value: 0 },
    color: { value: new THREE.Color(COLORS.windGlow) },
    speed: { value: 1.0 },
    opacity: { value: 1.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float time;
    uniform vec3 color;
    uniform float speed;
    uniform float opacity;
    varying vec2 vUv;
    
    void main() {
      float flow = vUv.x * 4.0 - time * speed * 3.0;
      float sineVal = sin(flow);
      float pulse = smoothstep(0.0, 1.0, sineVal);
      pulse = pow(pulse, 3.0); 
      float detail = sin(vUv.x * 20.0 - time * 5.0) * 0.2;
      float alpha = (pulse + detail) * opacity;
      alpha *= smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
      vec3 finalColor = mix(color, vec3(1.0), pulse * 0.6);
      finalColor *= (2.0 + pulse * 8.0);
      if (alpha < 0.01) discard;
      gl_FragColor = vec4(finalColor, alpha);
    }
  `
};

// --- Procedural Generation Helpers ---

const createPRNG = (seedStr: string) => {
    let h = 0x811c9dc5;
    for (let i = 0; i < seedStr.length; i++) {
        h ^= seedStr.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return () => {
        h = Math.imul(h ^ (h >>> 16), 2246822507);
        h = Math.imul(h ^ (h >>> 13), 3266489909);
        return ((h ^= h >>> 16) >>> 0) / 4294967296;
    };
};

const fbm = (x: number, z: number, seedOffset: number) => {
  let value = 0;
  let amplitude = 18; 
  let frequency = 0.015; 
  
  const ox = x + seedOffset;
  const oz = z + seedOffset;

  value += (Math.sin(ox * frequency) + Math.cos(oz * frequency * 0.85)) * amplitude;
  
  const x2 = ox * 0.8 - oz * 0.6;
  const z2 = ox * 0.6 + oz * 0.8;
  value += (Math.sin(x2 * frequency * 2.1 + 1.4) * Math.cos(z2 * frequency * 1.9 + 0.5)) * (amplitude * 0.45);

  const x3 = ox * 0.6 + oz * 0.8;
  const z3 = -ox * 0.8 + oz * 0.6;
  value += (Math.sin(x3 * frequency * 4.5 + 3.1) * Math.sin(z3 * frequency * 4.1 + 1.9)) * (amplitude * 0.15);

  return value;
};

const getTerrainHeight = (x: number, z: number, seedOffset: number = 0, biome: string = 'VALLEY') => {
    const config = BIOME_CONFIG[biome as keyof typeof BIOME_CONFIG] || BIOME_CONFIG.VALLEY;
    
    const dist = Math.sqrt(x * x + z * z);
    const farmRadius = 95; 
    const transitionWidth = 80; 

    let blendFactor = 0;
    if (dist > farmRadius) {
        blendFactor = Math.min(1, (dist - farmRadius) / transitionWidth);
        blendFactor = blendFactor * blendFactor * (3 - 2 * blendFactor);
    }

    const noise = fbm(x, z, seedOffset);
    return noise * config.noiseScale * blendFactor;
};

const noiseHash = (x: number, y: number) => {
    return Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
};

// --- Data Generation ---

const generateInitialData = (farmId: string): SceneData => {
    const farmDef = WORLD_FARMS.find(c => c.id === farmId);
    const biome = farmDef?.biome || 'VALLEY';

    const rng = createPRNG(farmId); 
    const terrainOffset = (rng() - 0.5) * 10000;

    const buildings: BuildingData[] = [];
    const stations: EnergyStation[] = [];
    const farmTarget = new THREE.Vector3(0, 15, 0);
    
    const GRID_SIZE = 12; 
    const occupied = new Set<string>();
    
    const addToGrid = (gx: number, gz: number, type: BuildingType | 'STATION', data: any) => {
        const key = `${gx},${gz}`;
        if (occupied.has(key)) return false;
        
        const x = gx * GRID_SIZE;
        const z = gz * GRID_SIZE;
        const y = getTerrainHeight(x, z, terrainOffset, biome);
        
        if (type === 'STATION') {
            stations.push({ ...data, position: [x, y, z] });
        } else {
            let scale: [number, number, number] = [8, 8, 8];
            if (type === BuildingType.Barn) scale = [10, 8, 14];
            if (type === BuildingType.Silo) scale = [5, 12, 5];
            if (type === BuildingType.Farmhouse) scale = [8, 6, 8];
            if (type === BuildingType.Road) scale = [12, 0.2, 12];
            if (type === BuildingType.Forest) scale = [10, 1, 10]; 
            if (type === BuildingType.Mountain) scale = [12, 18, 12]; 
            if (type === BuildingType.Irrigation) scale = [12, 0.1, 12];
            if (type === BuildingType.Pond) scale = [12, 0.1, 12];
            if (type === BuildingType.Pasture) scale = [11, 0.5, 11];

            const rotation = data.rotation || [0, (Math.floor(rng() * 4) * Math.PI) / 2, 0];

            buildings.push({
                id: `bld-${farmId}-${buildings.length}`,
                type: type as BuildingType,
                position: [x, y, z],
                scale,
                rotation: rotation, 
                variant: Math.floor(rng() * 3)
            });
        }
        occupied.add(key);
        return true;
    };

    // --- 0. Access Roads ---
    const roadCoords = new Set<string>();
    for(let i = -6; i <= 6; i++) {
        roadCoords.add(`${i},0`);
    }
    roadCoords.forEach(key => {
        const [gx, gz] = key.split(',').map(Number);
        addToGrid(gx, gz, BuildingType.Road, { rotation: [0, 0, 0] });
    });

    // --- 1. Farm Hub (Center) ---
    // Place main farmhouse and barns nearby
    addToGrid(0, 2, BuildingType.Farmhouse, {});
    addToGrid(1, 2, BuildingType.Barn, {});
    addToGrid(-1, 2, BuildingType.Silo, {});

    // --- 2. Random Fields & Infrastructure ---
    for (let x = -8; x <= 8; x++) {
        for (let z = -8; z <= 8; z++) {
            if (occupied.has(`${x},${z}`)) continue;
            const dist = Math.max(Math.abs(x), Math.abs(z)); 
            
            if (dist <= 4) {
                if (rng() > 0.8) addToGrid(x, z, BuildingType.Barn, {});
                else if (rng() > 0.7) addToGrid(x, z, BuildingType.Pasture, {});
            } else if (dist <= 7) {
                if (rng() > 0.6) {
                    const type = rng() > 0.5 ? BuildingType.Forest : BuildingType.Pasture;
                    addToGrid(x, z, type, {});
                }
            }
        }
    }

    // --- 3. Wind Turbines (On Hills) ---
    const tCount = Math.floor(TURBINE_COUNT * (0.8 + rng() * 0.4));
    for (let i = 0; i < tCount; i++) {
        const angle = (Math.PI * 2 * i) / tCount;
        const r = 12 + rng() * 6; 
        const gx = Math.round(Math.cos(angle) * r);
        const gz = Math.round(Math.sin(angle) * r);
        
        addToGrid(gx, gz, 'STATION', {
            id: `wind-${i}`,
            type: 'WIND',
            scale: 1,
            rotation: [0, rng() * Math.PI, 0],
            efficiency: 1, 
            output: 0
        });
    }

    // --- 4. Solar Arrays (Agrivoltaics) ---
    // Clustered
    const solarStart = rng() > 0.5 ? -9 : 9;
    for (let dx = 0; dx < 4; dx++) {
        for (let dz = 0; dz < 4; dz++) {
             addToGrid(solarStart + dx, solarStart + dz, 'STATION', {
                id: `solar-${dx}-${dz}`,
                type: 'SOLAR',
                scale: 1,
                rotation: [0, 0, 0],
                efficiency: 1,
                output: 0
             });
        }
    }

    // --- 5. Nature ---
    for (let i = 0; i < 15; i++) {
        const angle = rng() * Math.PI * 2;
        const r = 9 + rng() * 9;
        const gx = Math.round(Math.cos(angle) * r);
        const gz = Math.round(Math.sin(angle) * r);
        
        let type = BuildingType.Forest;
        if (biome === 'MESA') type = r > 10 ? BuildingType.Mountain : BuildingType.Forest; 
        if (biome === 'HIGHLAND') type = BuildingType.Mountain; 
        
        addToGrid(gx, gz, type, {});
    }

    return { farmId, farm: { buildings, target: farmTarget }, stations };
};

// --- Sub-Components ---

const Terrain = ({ farmId, editorMode, onPlace }: { farmId: string, editorMode: boolean, onPlace: (p: THREE.Vector3) => void }) => {
  const geom = useMemo(() => {
    const farmDef = WORLD_FARMS.find(c => c.id === farmId);
    const biome = farmDef?.biome || 'VALLEY';
    const config = BIOME_CONFIG[biome as keyof typeof BIOME_CONFIG] || BIOME_CONFIG.VALLEY;

    const rng = createPRNG(farmId);
    const seedOffset = (rng() - 0.5) * 10000;

    const geo = new THREE.PlaneGeometry(SCENE_SIZE, SCENE_SIZE, 128, 128);
    const pos = geo.attributes.position;
    const colors = [];
    const colorBase = new THREE.Color(config.grassBase); 
    const colorPeak = new THREE.Color(config.grassPeak); 
    const colorDirt = new THREE.Color(config.dirt); 
    const colorMix = new THREE.Color();
    const colorNature = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i); 
      const z = getTerrainHeight(x, y, seedOffset, biome); 
      pos.setZ(i, z);
      
      const dist = Math.sqrt(x * x + y * y);
      const hNorm = THREE.MathUtils.clamp((z + 10) / 40, 0, 1);
      
      // Furrow simulation for fields
      const furrow = Math.sin(x * 0.5) * Math.sin(y * 0.5); // Grid pattern fields
      const fieldFactor = smoothstep(0, 100, dist); // Only near center are fields

      colorNature.copy(colorBase).lerp(colorPeak, Math.pow(hNorm, 1.5));
      
      if (hNorm > 0.8) colorNature.lerp(colorDirt, (hNorm - 0.8) * 2);

      // Apply crop row color variance
      if (dist < 90) {
         colorNature.lerp(colorDirt, (furrow + 1) * 0.15);
      }

      const farmBlendStart = 90; 
      const farmBlendEnd = 130;
      let outerFactor = 0;
      if (dist < farmBlendStart) {
        outerFactor = 1;
      } else if (dist < farmBlendEnd) {
          const t = 1 - (dist - farmBlendStart) / (farmBlendEnd - farmBlendStart);
          outerFactor = t * t * (3 - 2 * t);
      }

      colorMix.copy(colorNature);
      colors.push(colorMix.r, colorMix.g, colorMix.b);
    }
    geo.computeVertexNormals();
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return geo;
  }, [farmId]); 

  function smoothstep(min: number, max: number, value: number) {
    var x = Math.max(0, Math.min(1, (value-min)/(max-min)));
    return x*x*(3 - 2*x);
  }

  const heatmapMat = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader: HeatmapMaterial.vertexShader,
      fragmentShader: HeatmapMaterial.fragmentShader,
      uniforms: {
        maxHeight: { value: 30.0 },
        windColor: { value: new THREE.Color(COLORS.wind) },
        solarColor: { value: new THREE.Color(COLORS.solar) },
        opacity: { value: 0.4 }
      },
      transparent: true,
      depthWrite: false, 
    })
  }, []);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (editorMode) {
        e.stopPropagation();
        onPlace(e.point);
    }
  };

  return (
    <group>
      <mesh 
        geometry={geom} 
        rotation={[-Math.PI / 2, 0, 0]} 
        receiveShadow 
        onClick={handleClick}
        onPointerOver={() => document.body.style.cursor = editorMode ? 'crosshair' : 'default'}
        onPointerOut={() => document.body.style.cursor = 'default'}
      >
        <meshStandardMaterial vertexColors roughness={0.9} metalness={0.1} />
      </mesh>
      {editorMode && (
          <mesh geometry={geom} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.2, 0]}>
             <primitive object={heatmapMat} attach="material" />
          </mesh>
      )}
    </group>
  );
};

const FarmStructure: React.FC<BuildingData & { onClick?: (e: any) => void; biome?: string }> = ({ type, position, scale, rotation, variant, onClick, biome = 'VALLEY' }) => {
  const [w, h, d] = scale;
  const [hover, setHover] = useState(false);
  
  const eventHandlers = {
      onClick,
      onPointerOver: (e: any) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer'; },
      onPointerOut: (e: any) => { setHover(false); document.body.style.cursor = 'default'; }
  };

  const SelectionBracket = () => hover ? (
    <group>
        <mesh position={[0, h + 2, 0]}>
            <octahedronGeometry args={[1, 0]} />
            <meshBasicMaterial color="yellow" wireframe />
        </mesh>
    </group>
  ) : null;

  if (type === BuildingType.Farmhouse) {
      return (
          <group position={position} rotation={rotation} {...eventHandlers}>
              <SelectionBracket />
              {/* Main Body */}
              <mesh position={[0, h/2, 0]} castShadow receiveShadow>
                  <boxGeometry args={[w, h, d]} />
                  <meshStandardMaterial color="#fef3c7" />
              </mesh>
              {/* Roof */}
              <mesh position={[0, h + h*0.3, 0]} rotation={[0, Math.PI/4, 0]} castShadow>
                  <coneGeometry args={[w*0.9, h*0.8, 4]} />
                  <meshStandardMaterial color="#78350f" />
              </mesh>
              {/* Porch */}
              <mesh position={[0, 0.2, d/2 + 1]}>
                  <boxGeometry args={[w, 0.4, 2]} />
                  <meshStandardMaterial color="#b45309" />
              </mesh>
          </group>
      )
  }

  if (type === BuildingType.Barn) {
      return (
        <group position={position} rotation={rotation} {...eventHandlers}>
          <SelectionBracket />
          <mesh position={[0, h/2, 0]} castShadow receiveShadow>
              <boxGeometry args={[w, h, d]} />
              <meshStandardMaterial color="#991b1b" /> {/* Red Barn */}
          </mesh>
          <mesh position={[0, h + h*0.25, 0]}>
              <cylinderGeometry args={[w*0.5, w*0.5, d, 3]} rotation={[Math.PI/2, 0, 0]} />
              <meshStandardMaterial color="#451a03" />
          </mesh>
          <mesh position={[0, h/2, d/2 + 0.1]}>
              <planeGeometry args={[w*0.6, h*0.8]} />
              <meshStandardMaterial color="#fff" side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, h/2, d/2 + 0.15]}>
              <planeGeometry args={[0.2, h*0.8]} />
              <meshStandardMaterial color="#000" />
          </mesh>
          <mesh position={[0, h/2, d/2 + 0.15]} rotation={[0,0,Math.PI/4]}>
              <planeGeometry args={[0.2, h]} />
              <meshStandardMaterial color="#000" />
          </mesh>
          <mesh position={[0, h/2, d/2 + 0.15]} rotation={[0,0,-Math.PI/4]}>
              <planeGeometry args={[0.2, h]} />
              <meshStandardMaterial color="#000" />
          </mesh>
        </group>
      )
  }

  if (type === BuildingType.Silo) {
      return (
        <group position={position} rotation={rotation} {...eventHandlers}>
           <SelectionBracket />
           <mesh position={[0, h/2, 0]} castShadow receiveShadow>
               <cylinderGeometry args={[w/2, w/2, h, 16]} />
               <meshStandardMaterial color="#cbd5e1" metalness={0.6} roughness={0.3} />
           </mesh>
           <mesh position={[0, h, 0]}>
               <sphereGeometry args={[w/2, 16, 16, 0, Math.PI*2, 0, Math.PI/2]} />
               <meshStandardMaterial color="#94a3b8" metalness={0.6} roughness={0.3} />
           </mesh>
        </group>
      )
  }

  if (type === BuildingType.Pasture) {
      return (
          <group position={position} {...eventHandlers}>
              <SelectionBracket />
              {/* Fence */}
              <mesh position={[0, 0.4, d/2]}><boxGeometry args={[w, 0.8, 0.2]} /><meshStandardMaterial color="#78350f" /></mesh>
              <mesh position={[0, 0.4, -d/2]}><boxGeometry args={[w, 0.8, 0.2]} /><meshStandardMaterial color="#78350f" /></mesh>
              <mesh position={[w/2, 0.4, 0]}><boxGeometry args={[0.2, 0.8, d]} /><meshStandardMaterial color="#78350f" /></mesh>
              <mesh position={[-w/2, 0.4, 0]}><boxGeometry args={[0.2, 0.8, d]} /><meshStandardMaterial color="#78350f" /></mesh>
              
              {/* Animals (Abstract) */}
              <group position={[-2, 1, -2]}>
                  <mesh castShadow><boxGeometry args={[1.5, 1, 2.5]} /><meshStandardMaterial color="white" /></mesh>
                  <mesh position={[0, 1, 1.5]}><boxGeometry args={[1, 1, 1]} /><meshStandardMaterial color="white" /></mesh>
              </group>
               <group position={[3, 1, 1]} rotation={[0, 1, 0]}>
                  <mesh castShadow><boxGeometry args={[1.5, 1, 2.5]} /><meshStandardMaterial color="#525252" /></mesh>
                  <mesh position={[0, 1, 1.5]}><boxGeometry args={[1, 1, 1]} /><meshStandardMaterial color="#525252" /></mesh>
              </group>
          </group>
      )
  }

  if (type === BuildingType.Road) {
      return (
          <group position={position} rotation={rotation} {...eventHandlers}>
               <mesh position={[0, 0.1, 0]} receiveShadow><boxGeometry args={[12, 0.2, 12]} /><meshStandardMaterial color="#78716c" roughness={1} /></mesh>
               {/* Tire tracks */}
               <mesh position={[-2, 0.11, 0]} rotation={[-Math.PI/2, 0, 0]}><planeGeometry args={[1, 12]} /><meshBasicMaterial color="#57534e" /></mesh>
               <mesh position={[2, 0.11, 0]} rotation={[-Math.PI/2, 0, 0]}><planeGeometry args={[1, 12]} /><meshBasicMaterial color="#57534e" /></mesh>
          </group>
      )
  }
  
  if (type === BuildingType.Forest) {
      const rng = createPRNG(position.toString()); 
      const treeCount = biome === 'MESA' ? 3 : 5 + Math.floor(rng() * 4);
      const isPine = biome === 'HIGHLAND';
      
      const trees = Array.from({length: treeCount}).map((_, i) => {
          const tSeed = rng();
          return {
              x: (tSeed - 0.5) * 8, 
              z: ((rng() % 1) - 0.5) * 8,
              scale: 0.8 + (tSeed * 0.8),
              type: isPine ? 'pine' : 'oak',
              rot: tSeed * Math.PI * 2
          }
      });
      return (
        <group position={position} {...eventHandlers}>
            {trees.map((t, i) => (
                 <group key={i} position={[t.x, 0, t.z]} rotation={[0, t.rot, 0]} scale={t.scale}>
                    {t.type === 'pine' ? (
                         <>
                            <mesh position={[0, 0.5, 0]}><cylinderGeometry args={[0.2, 0.3, 1, 6]} /><meshStandardMaterial color="#3f2c20" roughness={1} /></mesh>
                            <mesh position={[0, 2.0, 0]} castShadow receiveShadow><coneGeometry args={[1.5, 3, 5]} /><meshStandardMaterial color="#166534" flatShading roughness={0.9} /></mesh>
                            <mesh position={[0, 3.5, 0]} castShadow receiveShadow><coneGeometry args={[1.0, 2.5, 5]} /><meshStandardMaterial color="#22c55e" flatShading roughness={0.9} /></mesh>
                         </>
                    ) : (
                         <>
                            <mesh position={[0, 0.4, 0]}><cylinderGeometry args={[0.3, 0.4, 0.8, 6]} /><meshStandardMaterial color="#3f2c20" roughness={1} /></mesh>
                            <mesh position={[0, 1.8, 0]} castShadow receiveShadow><dodecahedronGeometry args={[1.3]} /><meshStandardMaterial color="#4ade80" flatShading roughness={0.9} /></mesh>
                         </>
                    )}
                 </group>
            ))}
        </group>
      )
  }

  if (type === BuildingType.Mountain) {
      const baseW = w * 0.5; const height = h;
      return (
          <group position={position} {...eventHandlers}>
              <mesh position={[0, height * 0.4, 0]} castShadow receiveShadow><cylinderGeometry args={[0, baseW, height * 0.8, 4, 1]} /><meshStandardMaterial color="#57534e" flatShading roughness={1} /></mesh>
              <mesh position={[baseW * 0.6, height * 0.2, baseW * 0.2]} rotation={[0.2, 0.5, 0.1]} castShadow receiveShadow><cylinderGeometry args={[0, baseW * 0.5, height * 0.5, 4, 1]} /><meshStandardMaterial color="#44403c" flatShading roughness={1} /></mesh>
          </group>
      )
  }

  if (type === BuildingType.Irrigation) {
      return (
          <group position={position} rotation={rotation} {...eventHandlers}>
              <mesh position={[0, 0.05, 0]} receiveShadow><boxGeometry args={[12, 0.2, 8]} /><meshPhysicalMaterial color="#38bdf8" transmission={0.6} roughness={0.1} metalness={0.1} /></mesh>
              <mesh position={[0, 0.1, 5]}><boxGeometry args={[12, 0.3, 2]} /><meshStandardMaterial color="#78350f" /></mesh>
              <mesh position={[0, 0.1, -5]}><boxGeometry args={[12, 0.3, 2]} /><meshStandardMaterial color="#78350f" /></mesh>
          </group>
      )
  }

  if (type === BuildingType.Pond) {
      return (
          <group position={position} {...eventHandlers}>
               <mesh position={[0, 0.05, 0]} receiveShadow><cylinderGeometry args={[5.5, 5.5, 0.1, 8]} /><meshPhysicalMaterial color="#0ea5e9" transmission={0.6} roughness={0.1} metalness={0.1} /></mesh>
               <mesh position={[0, 0.1, 0]}><torusGeometry args={[5.8, 0.5, 4, 8]} rotation={[Math.PI/2, 0, 0]} /><meshStandardMaterial color="#57534e" /></mesh>
          </group>
      )
  }

  return null;
}

const SingleTurbine = ({ position, scale, rotation, pulseIntensity }: any) => {
  const blades = useRef<THREE.Group>(null);
  useFrame((state, delta) => {
    if (blades.current) {
        const speed = 0.5 + (pulseIntensity * 8.0); 
        blades.current.rotation.z -= speed * delta;
    }
  });

  return (
    <group position={position} scale={scale} rotation={rotation}>
      <mesh position={[0, 0.5, 0]} receiveShadow><cylinderGeometry args={[0.5, 0.8, 1.2, 8]} /><meshStandardMaterial color="#cbd5e1" roughness={0.8} /></mesh>
      <mesh position={[0, 9, 0]} castShadow receiveShadow><cylinderGeometry args={[0.2, 0.5, 18, 12]} /><meshStandardMaterial color="#f1f5f9" roughness={0.3} /></mesh>
      <group position={[0, 18, 0]}>
         <mesh position={[0, 0, -0.6]} castShadow><boxGeometry args={[0.7, 0.8, 2]} /><meshStandardMaterial color="#ffffff" roughness={0.2} /></mesh>
         <group ref={blades} position={[0, 0, 0.5]}>
            <mesh rotation={[Math.PI/2, 0, 0]}><sphereGeometry args={[0.45, 16, 16]} /><meshStandardMaterial color="#e2e8f0" metalness={0.5} roughness={0.2} /></mesh>
            {[0, 1, 2].map((k) => (
                <group key={k} rotation={[0, 0, (k * Math.PI * 2) / 3]}>
                    <mesh position={[0, 4.2, 0]}><boxGeometry args={[0.4, 9, 0.15]} /><meshStandardMaterial color="#f8fafc" /></mesh>
                    <mesh position={[0, 7.5, 0.08]}><planeGeometry args={[0.1, 2]} /><meshBasicMaterial color={COLORS.windGlow} side={THREE.DoubleSide} toneMapped={false} /></mesh>
                </group>
            ))}
         </group>
      </group>
    </group>
  )
}

const AgrivoltaicArray = ({ position, rotation }: any) => {
    // Solar panels on stilts to allow crops underneath
    return (
        <group position={position} rotation={rotation}>
            {/* Legs */}
            <mesh position={[-1, 1.5, 0]}><cylinderGeometry args={[0.05, 0.05, 3]} /><meshStandardMaterial color="#475569" /></mesh>
            <mesh position={[1, 1.5, 0]}><cylinderGeometry args={[0.05, 0.05, 3]} /><meshStandardMaterial color="#475569" /></mesh>
            
            {/* Panel */}
            <mesh position={[0, 3, 0]} rotation={[0.4, 0, 0]} castShadow receiveShadow>
                <boxGeometry args={[3, 0.1, 2]} />
                <meshPhysicalMaterial color="#1e293b" roughness={0.2} metalness={0.8} />
            </mesh>
            <mesh position={[0, 3.05, 0]} rotation={[0.4, 0, 0]}>
                <planeGeometry args={[2.8, 1.8]} />
                <meshBasicMaterial color="#3b82f6" transparent opacity={0.3} />
            </mesh>
            
            {/* Crops Underneath */}
            <mesh position={[0, 0.5, 0]}><boxGeometry args={[2, 0.8, 2]} /><meshStandardMaterial color="#84cc16" /></mesh>
        </group>
    )
}

const EnergyStreams = ({ stations, target, speedMultiplier, color }: { stations: EnergyStation[], target: THREE.Vector3, speedMultiplier: number, color: string }) => {
    const shaderRef = useRef<THREE.ShaderMaterial>(null);
    const curves = useMemo(() => {
        return stations.map(s => {
            const p1 = new THREE.Vector3(...s.position).add(new THREE.Vector3(0, s.type === 'WIND' ? 18 : 3, 0));
            const p3 = target;
            const mid = p1.clone().lerp(p3, 0.5);
            mid.y += 30 + Math.random() * 20; 
            return new THREE.QuadraticBezierCurve3(p1, mid, p3);
        });
    }, [stations, target]); 

    const mat = useMemo(() => {
        return new THREE.ShaderMaterial({
            vertexShader: EnergyFlowMaterial.vertexShader,
            fragmentShader: EnergyFlowMaterial.fragmentShader,
            uniforms: {
                time: { value: 0 },
                color: { value: new THREE.Color(color) },
                speed: { value: 1.0 },
                opacity: { value: 1.0 }
            },
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide
        });
    }, [color]);

    useFrame((state) => {
        if (shaderRef.current) {
            shaderRef.current.uniforms.time.value = state.clock.elapsedTime;
            shaderRef.current.uniforms.speed.value = 0.3 + (speedMultiplier * 2.5);
            shaderRef.current.uniforms.opacity.value = 0.4 + (speedMultiplier * 0.6);
        }
    });

    if (shaderRef.current === null) {
        // @ts-ignore
        shaderRef.current = mat;
    }

    return (
        <group>
            {curves.map((curve, i) => (
                <mesh key={i}>
                    <tubeGeometry args={[curve, 40, 0.25, 6, false]} />
                    <primitive object={mat} attach="material" />
                </mesh>
            ))}
        </group>
    )
}

const PlacementCursor = ({ active, tool, farmId }: { active: boolean, tool: EditorTool, farmId: string }) => {
    const ref = useRef<THREE.Group>(null);
    useFrame(({ raycaster, scene, camera, pointer }) => {
        if (!active || !ref.current) return;
        raycaster.setFromCamera(pointer, camera);
        const intersects = raycaster.intersectObjects(scene.children, true);
        const hit = intersects.find(i => (i.object as THREE.Mesh).geometry?.type === 'PlaneGeometry');
        
        if (hit) {
            let p = hit.point.clone();
            // Grid Snap
            if (['ADD_FARMHOUSE', 'ADD_BARN', 'ADD_SILO', 'ADD_PASTURE', 'ADD_ROAD', 'ADD_FOREST', 'ADD_MOUNTAIN', 'ADD_IRRIGATION', 'ADD_POND'].includes(tool)) {
                p.x = Math.round(p.x / 12) * 12; 
                p.z = Math.round(p.z / 12) * 12;
                p.y = hit.point.y; 
            }
            ref.current.position.copy(p);
            ref.current.visible = true;
        } else {
            ref.current.visible = false;
        }
    });

    if (!active || tool === 'SELECT' || tool === 'REMOVE') return null;

    let ghost = null;
    const isInfrastructure = ['ADD_FARMHOUSE', 'ADD_BARN', 'ADD_SILO', 'ADD_PASTURE', 'ADD_ROAD'].includes(tool);

    if (tool === 'ADD_TURBINE') ghost = <cylinderGeometry args={[0.2, 0.5, 12]} />;
    else if (tool === 'ADD_SOLAR') ghost = <boxGeometry args={[3, 2, 2]} />;
    else if (tool === 'ADD_FOREST') ghost = <cylinderGeometry args={[1, 1, 4]} />;
    else if (tool === 'ADD_MOUNTAIN') ghost = <coneGeometry args={[4, 8, 4]} />;
    else if (tool === 'ADD_IRRIGATION') ghost = <boxGeometry args={[12, 0.2, 12]} />;
    else if (tool === 'ADD_POND') ghost = <cylinderGeometry args={[5, 5, 0.2]} />;
    else if (isInfrastructure) ghost = <boxGeometry args={[6, 4, 6]} />;

    return (
        <group ref={ref}>
            <mesh position={[0, 0.1, 0]} rotation={[-Math.PI/2, 0, 0]}>
                <ringGeometry args={[1, isInfrastructure ? 5 : 1.5, 32]} />
                <meshBasicMaterial color="#fbbf24" opacity={0.5} transparent />
            </mesh>
            {ghost && <mesh position={[0, 2, 0]}>{ghost}<meshBasicMaterial color={isInfrastructure ? "#d97706" : COLORS.wind} wireframe opacity={0.3} transparent /></mesh>}
        </group>
    )
}

// --- Main Scene ---

const SceneContent = ({ 
    gestureState, 
    appMode, 
    sceneData, 
    editorTool, 
    onStationUpdate,
    onBuildingUpdate,
    envSettings
}: { 
    gestureState: React.MutableRefObject<GestureState>, 
    appMode: AppMode, 
    sceneData: SceneData,
    editorTool: EditorTool,
    onStationUpdate: (s: EnergyStation[]) => void,
    onBuildingUpdate: (b: BuildingData[]) => void,
    envSettings: { windSpeed: number, sunPos: number }
}) => {
  const dirLight = useRef<THREE.DirectionalLight>(null);
  const controlsRef = useRef<OrbitControlsImpl>(null);
  
  const [solarPulse, setSolarPulse] = useState(0);
  const [windPulse, setWindPulse] = useState(0);
  const sunTarget = useRef(new THREE.Vector3(100, 150, 50));

  const farmDef = useMemo(() => WORLD_FARMS.find(c => c.id === sceneData.farmId), [sceneData.farmId]);
  const biome = farmDef?.biome || 'VALLEY';
  const biomeConfig = BIOME_CONFIG[biome as keyof typeof BIOME_CONFIG];

  // Reset controls when farm changes
  useEffect(() => {
      if (controlsRef.current) {
          controlsRef.current.reset();
      }
  }, [sceneData.farmId]);

  useFrame((state, delta) => {
    const time = state.clock.getElapsedTime();

    if (appMode === 'EXPERIENCE') {
        const gs = gestureState.current;
        if (gs.joystick.active && controlsRef.current) {
            const rotateSpeed = 2.0 * delta;
            controlsRef.current.setAzimuthalAngle(controlsRef.current.getAzimuthalAngle() + gs.joystick.deltaX * rotateSpeed);
            const polarSpeed = 1.5 * delta;
            const currentPolar = controlsRef.current.getPolarAngle();
            const newPolar = THREE.MathUtils.clamp(currentPolar - gs.joystick.deltaY * polarSpeed, 0.5, Math.PI / 2.1);
            controlsRef.current.setPolarAngle(newPolar);
            controlsRef.current.update();
        } else if (controlsRef.current) {
            controlsRef.current.autoRotate = true;
        }

        if (gs.helios.active) {
            const angle = gs.helios.x * Math.PI * 2;
            const radius = 180;
            const elevation = Math.max(0.1, gs.helios.y) * Math.PI / 2;
            sunTarget.current.set(Math.cos(angle) * Math.cos(elevation) * radius, Math.sin(elevation) * radius, Math.sin(angle) * Math.cos(elevation) * radius);
        } else {
            sunTarget.current.set(100, Math.sin(Math.PI * (0.2 + Math.sin(time*0.1) * 0.2)) * 150, Math.cos(Math.PI * (0.2 + Math.sin(time*0.1) * 0.2)) * 150);
        }

        const targetSolar = gs.helios.active ? 0.5 + (gs.helios.pinching ? gs.helios.pinchStrength * 0.5 : 0) : 0.05;
        const targetWind = gs.wind.active ? 0.6 + gs.wind.strength * 1.4 : 0.05;
        setSolarPulse(THREE.MathUtils.lerp(solarPulse, targetSolar, delta * 4));
        setWindPulse(THREE.MathUtils.lerp(windPulse, targetWind, delta * 4));

    } else {
        if (controlsRef.current) controlsRef.current.autoRotate = false;
        const angle = -Math.PI/2 + (envSettings.sunPos * Math.PI); 
        const radius = 200;
        sunTarget.current.set(Math.sin(angle)*radius, Math.abs(Math.cos(angle))*radius, 50);

        setWindPulse(THREE.MathUtils.lerp(windPulse, envSettings.windSpeed, delta * 2));
        setSolarPulse(THREE.MathUtils.lerp(solarPulse, envSettings.sunPos > 0.1 && envSettings.sunPos < 0.9 ? 0.5 : 0, delta * 2));
    }
    
    if (dirLight.current) {
        dirLight.current.position.lerp(sunTarget.current, delta * 2.0);
    }
  });

  const handleTerrainClick = (point: THREE.Vector3) => {
    if (appMode !== 'PLANNER' || editorTool === 'SELECT' || editorTool === 'REMOVE') return;

    if (['ADD_TURBINE', 'ADD_SOLAR'].includes(editorTool)) {
        const y = point.y;
        const heightEff = Math.min(1.0, (y + 10) / 30); 
        
        const newStation: EnergyStation = {
            id: Date.now().toString(),
            type: editorTool === 'ADD_TURBINE' ? 'WIND' : 'SOLAR',
            position: [point.x, point.y, point.z],
            rotation: [0, Math.random() * 6, 0],
            scale: editorTool === 'ADD_TURBINE' ? (0.8 + Math.random()*0.3) : 1,
            efficiency: editorTool === 'ADD_TURBINE' ? 0.8 + heightEff * 0.2 : 0.9,
            output: 0
        };
        onStationUpdate([...sceneData.stations, newStation]);
        return;
    }

    const sx = Math.round(point.x / 12) * 12; 
    const sz = Math.round(point.z / 12) * 12;
    // Recalculate proper height for building based on the seed
    const rng = createPRNG(sceneData.farmId);
    const offset = (rng() - 0.5) * 10000;
    const sy = getTerrainHeight(sx, sz, offset, biome);

    let type = BuildingType.Farmhouse;
    let scale: [number, number, number] = [8, 6, 8];
    
    if (editorTool === 'ADD_BARN') { type = BuildingType.Barn; scale = [10, 8, 14]; }
    else if (editorTool === 'ADD_SILO') { type = BuildingType.Silo; scale = [5, 12, 5]; }
    else if (editorTool === 'ADD_PASTURE') { type = BuildingType.Pasture; scale = [11, 0.5, 11]; }
    else if (editorTool === 'ADD_ROAD') { type = BuildingType.Road; scale = [12, 0.2, 12]; }
    else if (editorTool === 'ADD_FOREST') { type = BuildingType.Forest; scale = [10, 1, 10]; }
    else if (editorTool === 'ADD_MOUNTAIN') { type = BuildingType.Mountain; scale = [12, 18, 12]; }
    else if (editorTool === 'ADD_IRRIGATION') { type = BuildingType.Irrigation; scale = [12, 0.1, 12]; }
    else if (editorTool === 'ADD_POND') { type = BuildingType.Pond; scale = [12, 0.1, 12]; }

    const filtered = sceneData.farm.buildings.filter(b => {
        const dx = b.position[0] - sx;
        const dz = b.position[2] - sz;
        return Math.sqrt(dx*dx + dz*dz) > 4; 
    });

    const newBuilding: BuildingData = {
        id: `build-${Date.now()}`,
        type: type,
        position: [sx, sy, sz],
        scale: scale,
        rotation: [0, 0, 0],
        variant: Math.floor(Math.random() * 3)
    };

    onBuildingUpdate([...filtered, newBuilding]);
  };

  const handleObjectClick = (e: ThreeEvent<MouseEvent>, id: string, kind: 'STATION' | 'BUILDING') => {
      if (appMode === 'PLANNER' && editorTool === 'REMOVE') {
          e.stopPropagation();
          if (kind === 'STATION') {
              onStationUpdate(sceneData.stations.filter(s => s.id !== id));
          } else {
              onBuildingUpdate(sceneData.farm.buildings.filter(b => b.id !== id));
          }
      }
  };

  const windStations = useMemo(() => sceneData.stations.filter(s => s.type === 'WIND'), [sceneData.stations]);
  const solarStations = useMemo(() => sceneData.stations.filter(s => s.type === 'SOLAR'), [sceneData.stations]);

  return (
    <>
      <fog attach="fog" args={[biomeConfig.fog, 80, 400]} />
      <color attach="background" args={[biomeConfig.sky]} />
      <ambientLight intensity={0.6} color="#fef3c7" />
      <directionalLight ref={dirLight} intensity={1.5} color="#fffbeb" castShadow shadow-mapSize={[2048, 2048]}>
        <orthographicCamera attach="shadow-camera" args={[-150, 150, 150, -150]} />
      </directionalLight>

      <Terrain farmId={sceneData.farmId} editorMode={appMode === 'PLANNER'} onPlace={handleTerrainClick} />
      
      <group>
        {sceneData.farm.buildings.map((b) => <FarmStructure key={b.id} {...b} biome={biome} onClick={(e) => handleObjectClick(e, b.id, 'BUILDING')} />)}
         <mesh position={[0, 35, 0]} castShadow><cylinderGeometry args={[1, 2.5, 80, 8]} /><meshStandardMaterial color="#ffffff" emissive="#fde047" emissiveIntensity={0.6} /></mesh>
      </group>
      
      <group> 
          {windStations.map(s => <group key={s.id} onClick={(e) => handleObjectClick(e, s.id, 'STATION')}><SingleTurbine position={s.position} scale={s.scale} rotation={s.rotation} pulseIntensity={windPulse} /></group>)}
          <group>
            {solarStations.map(s => <group key={s.id} onClick={(e) => handleObjectClick(e, s.id, 'STATION')}><AgrivoltaicArray position={s.position} rotation={s.rotation} /></group>)}
          </group>
      </group>

      <EnergyStreams stations={windStations} target={sceneData.farm.target} speedMultiplier={windPulse} color={COLORS.windGlow} />
      <EnergyStreams stations={solarStations} target={sceneData.farm.target} speedMultiplier={solarPulse} color={COLORS.solarGlow} />

      <PlacementCursor active={appMode === 'PLANNER'} tool={editorTool} farmId={sceneData.farmId} />

      <Environment preset="park" blur={1} background={false} />
      <BakeShadows />
      
      <OrbitControls ref={controlsRef} autoRotate={true} autoRotateSpeed={0.5} minDistance={40} maxDistance={350} enableDamping enabled={true} />
    </>
  );
};

const IsoMap = ({ appMode, farmId, onBackToWorld }: { appMode: AppMode, farmId: string, onBackToWorld: () => void }) => {
  // Regenerate data only when farmId changes
  const [sceneData, setSceneData] = useState<SceneData>(() => generateInitialData(farmId));
  
  // Effect to update data when farmId prop changes
  useEffect(() => {
      setSceneData(generateInitialData(farmId));
  }, [farmId]);

  const [editorTool, setEditorTool] = useState<EditorTool>('SELECT');
  const [envSettings, setEnvSettings] = useState({ windSpeed: 0.5, sunPos: 0.5 });
  
  const metrics = useMemo<SimulationMetrics>(() => {
    let windOut = 0; let solarOut = 0; let savings = 0; let consume = SIM_CONFIG.FARM_DEMAND_BASE; let yieldVal = 0;
    sceneData.stations.forEach(s => {
        if (s.type === 'WIND') {
            const power = SIM_CONFIG.BASE_WIND_OUTPUT * s.efficiency * (0.5 + envSettings.windSpeed);
            windOut += power; savings += SIM_CONFIG.COST_TURBINE;
        } else {
            const sunFactor = Math.max(0, Math.sin(envSettings.sunPos * Math.PI));
            const power = SIM_CONFIG.BASE_SOLAR_OUTPUT * s.efficiency * sunFactor;
            solarOut += power; savings += SIM_CONFIG.COST_SOLAR;
        }
    });
    sceneData.farm.buildings.forEach(b => {
        const def = BUILDINGS[b.type];
        if (def) { consume += def.powerConsume; savings += def.cost / 1000; yieldVal += def.yieldGen; }
    });
    const total = windOut + solarOut; const net = total - consume;
    return {
        totalPower: total, consumption: consume, netStatus: net > 5 ? 'SURPLUS' : net < -2 ? 'DEFICIT' : 'BALANCED',
        windOutput: windOut, solarOutput: solarOut, gridLoad: (total / consume) * 100, efficiencyScore: 85, opExSavings: savings * 0.1, yield: yieldVal * 1.5
    };
  }, [sceneData, envSettings]);

  const gestureStateRef = useRef<GestureState>({
    joystick: { active: false, deltaX: 0, deltaY: 0, position: { x: 0, y: 0 } },
    helios: { active: false, x: 0.5, y: 0.5, pinching: false, pinchStrength: 0 },
    wind: { active: false, strength: 0 }
  });

  const farmDef = WORLD_FARMS.find(c => c.id === farmId);
  const farmName = farmDef?.name || "Unknown Farm";

  return (
    <div className="w-full h-full relative animate-fade-in">
      {appMode === 'EXPERIENCE' && <HandControlSystem onGestureUpdate={(s) => gestureStateRef.current = s} />}
      
      {appMode === 'PLANNER' && (
          <PlannerUI 
            activeTool={editorTool} onToolChange={setEditorTool} metrics={metrics}
            envSettings={envSettings} onEnvChange={(k, v) => setEnvSettings(p => ({...p, [k]: v}))}
          />
      )}
      
      {/* City Stats Panel - Always visible in Experience Mode */}
      {appMode === 'EXPERIENCE' && <CityStatsPanel metrics={metrics} cityDef={farmDef} />}

      {/* Back Button */}
      <div className="absolute top-6 left-6 z-50 animate-slide-in-right">
          <button onClick={onBackToWorld} className="glass-panel flex items-center gap-2 text-white px-4 py-2 rounded-full hover:bg-white/10 transition-all active:scale-95">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7 7-7m0 0l7-7m-7 7h18" />
              </svg>
              <span className="text-xs font-bold uppercase tracking-widest">Global Ops</span>
          </button>
      </div>

      {/* City Title */}
      <div className="absolute top-6 right-6 z-40 text-right pointer-events-none animate-slide-in-left">
          <h2 className="text-3xl font-black text-slate-800 tracking-tighter opacity-20">{farmName.toUpperCase()}</h2>
      </div>

      <Canvas shadows dpr={[1, 1.5]} gl={{ antialias: false, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.2 }}>
        <PerspectiveCamera makeDefault position={[-100, 80, 100]} fov={35} />
        <SceneContent 
            appMode={appMode} gestureState={gestureStateRef} sceneData={sceneData} editorTool={editorTool}
            onStationUpdate={(stations) => setSceneData(prev => ({ ...prev, stations }))}
            onBuildingUpdate={(buildings) => setSceneData(prev => ({ ...prev, farm: { ...prev.farm, buildings } }))}
            envSettings={envSettings}
        />
        <EffectComposer disableNormalPass>
            <Bloom luminanceThreshold={0.7} mipmapBlur intensity={1.2} radius={0.5} />
            <Vignette eskil={false} offset={0.1} darkness={0.4} />
            <ToneMapping mode={THREE.ACESFilmicToneMapping} />
        </EffectComposer>
      </Canvas>
    </div>
  );
};

export default IsoMap;
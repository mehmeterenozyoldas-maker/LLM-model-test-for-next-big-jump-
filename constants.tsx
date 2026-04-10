/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import { AppMode, BuildingDef, BuildingType, FarmDefinition } from './types';

// Installation Settings
export const SCENE_SIZE = 400;
export const TURBINE_COUNT = 6;
export const SOLAR_COUNT = 16;

// Simulation Config (Agri-Tech Design)
export const SIM_CONFIG = {
  BASE_WIND_OUTPUT: 2.5, // MW per turbine
  BASE_SOLAR_OUTPUT: 0.6, // MW per panel (Agrivoltaics slightly less dense)
  COST_TURBINE: 1.2, // $M
  COST_SOLAR: 0.4, // $M
  FARM_DEMAND_BASE: 5, // Base MW required for pumps/machinery
  WIND_HEIGHT_BONUS: 0.08, // Higher bonus for hill placement
};

// Palette - Data-Rich NDVI Aesthetic
export const COLORS = {
  background: '#fcfeda', // Pale yellow/green mist
  fog: '#fcfeda',
  
  // Terrain (NDVI Scales)
  grassBase: '#3f6212', // lime-800
  grassPeak: '#84cc16', // lime-500
  
  // Elements
  infrastructure: '#f5f5f4', // stone-100
  infrastructureEmissive: '#fef08a', // yellow-200
  
  // Energy
  wind: '#0ea5e9', // sky-500
  windGlow: '#7dd3fc', // sky-300
  solar: '#eab308', // yellow-500
  solarGlow: '#fde047', // yellow-300
  
  // Flow
  flowBase: '#ffffff',
  
  // UI
  uiBg: 'rgba(28, 25, 23, 0.9)', // stone-900
  uiBorder: 'rgba(234, 179, 8, 0.2)', // Gold border
};

// Building Definitions
export const BUILDINGS: Record<string, BuildingDef> = {
  [BuildingType.None]: { type: BuildingType.None, cost: 0, yieldGen: 0, incomeGen: 0, powerConsume: 0, label: 'Fallow Field' },
  [BuildingType.Farmhouse]: { type: BuildingType.Farmhouse, cost: 80, yieldGen: 5, incomeGen: 0, powerConsume: 1.5, label: 'Farmhouse' },
  [BuildingType.Barn]: { type: BuildingType.Barn, cost: 150, yieldGen: 20, incomeGen: 10, powerConsume: 4.0, label: 'Equipment Barn' },
  [BuildingType.Silo]: { type: BuildingType.Silo, cost: 200, yieldGen: 50, incomeGen: 50, powerConsume: 8.0, label: 'Grain Silo' },
  [BuildingType.Pasture]: { type: BuildingType.Pasture, cost: 20, yieldGen: 15, incomeGen: 20, powerConsume: 0.5, label: 'Grazing Pasture' },
  [BuildingType.Road]: { type: BuildingType.Road, cost: 10, yieldGen: 0, incomeGen: 0, powerConsume: 0.05, label: 'Dirt Road' },
  [BuildingType.Forest]: { type: BuildingType.Forest, cost: 50, yieldGen: 5, incomeGen: 5, powerConsume: 0, label: 'Windbreak' },
  [BuildingType.Mountain]: { type: BuildingType.Mountain, cost: 500, yieldGen: 0, incomeGen: 0, powerConsume: 0, label: 'Rock Outcrop' },
  [BuildingType.Irrigation]: { type: BuildingType.Irrigation, cost: 100, yieldGen: 30, incomeGen: 0, powerConsume: 0.5, label: 'Irrigation Canal' },
  [BuildingType.Pond]: { type: BuildingType.Pond, cost: 120, yieldGen: 10, incomeGen: 5, powerConsume: 0.2, label: 'Retention Pond' },
};

// Multi-Farm Definitions
export const WORLD_FARMS: FarmDefinition[] = [
  {
    id: 'skane-fields',
    name: 'Skåne Plains',
    description: 'Fertile plains in southern Sweden.',
    coordinates: [10, 280], // South
    biome: 'VALLEY',
    status: 'OPTIMAL',
    netEnergy: 25
  },
  {
    id: 'gotland-eco',
    name: 'Gotland Eco',
    description: 'Island based sustainable grazing.',
    coordinates: [65, 140], // East (Gotland area)
    biome: 'MESA',
    status: 'OPTIMAL',
    netEnergy: 85
  },
  {
    id: 'kebnekaise-wind',
    name: 'Kebnekaise Wind',
    description: 'High altitude wind farm in the north.',
    coordinates: [-20, -250], // North
    biome: 'HIGHLAND',
    status: 'LOW_POWER',
    netEnergy: -12
  },
  {
    id: 'vanern-hydro',
    name: 'Vänern Basin',
    description: 'Lakeside agricultural district.',
    coordinates: [-35, 60], // Central West
    biome: 'DELTA',
    status: 'DROUGHT',
    netEnergy: 5
  }
];
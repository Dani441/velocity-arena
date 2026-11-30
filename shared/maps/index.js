// Map registry. Add a new map by creating a builder file and registering it here.
import buildNeon from './neon.js';
import buildFoundry from './foundry.js';
import buildSkyreach from './skyreach.js';
import { World } from '../collision.js';

const builders = { neon: buildNeon, foundry: buildFoundry, skyreach: buildSkyreach };
const cache = new Map();

export const MAP_IDS = Object.keys(builders);

/** Returns {map, world}. Built once per id and cached (deterministic). */
export function loadMap(id) {
  if (!builders[id]) id = 'neon';
  let entry = cache.get(id);
  if (!entry) {
    const map = builders[id]();
    entry = { map, world: new World(map.boxes) };
    cache.set(id, entry);
  }
  return entry;
}

export function mapInfo(id) {
  const { map } = loadMap(id);
  return { id: map.id, name: map.name, desc: map.desc };
}

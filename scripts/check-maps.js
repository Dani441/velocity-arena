import { loadMap, MAP_IDS } from '../shared/maps/index.js';
import { createPlayerSim, stepPlayerSim } from '../shared/sim.js';
import { BTN, DT, STAND_HEIGHT } from '../shared/constants.js';
for (const id of MAP_IDS) {
  const { map, world } = loadMap(id);
  let bad = 0;
  for (const s of map.spawns) {
    const blocked = world.playerBlocked(s[0], s[1], s[2], STAND_HEIGHT);
    // settle
    const p = createPlayerSim(s, {});
    for (let i = 0; i < 60; i++) stepPlayerSim(p, { seq: i, mx: 0, mz: 0, yaw: s[3], pitch: 0, b: 0, slot: 0 }, world, map, DT, 1, { shots: [], actions: [] }, []);
    const fell = Math.abs(p.m.pos[1] - s[1]) > 0.2 || !p.m.onGround;
    if (blocked || fell) { bad++; console.log(id, 'BAD spawn', s, { blocked, y: p.m.pos[1].toFixed(2), og: p.m.onGround }); }
  }
  console.log(id, 'boxes', map.boxes.length, 'decor', map.decor.length, 'spawns', map.spawns.length, 'bad', bad);
}

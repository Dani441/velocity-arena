# Adding content

Content is data-driven. You can add weapons, maps, abilities and cosmetics without touching the netcode.

> Client and server must run the same `shared/` code. Bump `PROTOCOL_VERSION` in `shared/constants.js` whenever you change anything in `shared/`. Clients running an old build will then be asked to refresh instead of desyncing.

## A new weapon

1. **Stats:** add an entry to `WEAPONS` in `shared/weapons.js`. Copy a weapon of the same `type`:
   - `hitscan` (bullets). Options: `pellets`, `burst`/`burstInterval`, `spinup`, `rampDamage` (beam ramp), `pierce`, `scope`.
   - `charge` (hold to charge, release to fire): `chargeTime`, `chargeDamage`.
   - `projectile`: a `proj` block with `speed`, `gravity`, `radius`, `damage`, `direct`, `bounce`, `stick`, `self` (self-damage multiplier) and `knock`. Set `kind` to `rocket`, `grenade` or `bolt` for visuals.
   - `melee`: `range`, `arc` (cosine of the half-angle), `lunge`, `knock`.
   - Grapple-knife style: a `melee` weapon with `grappleOnAds: true` and a `hook` block (see `gknife`).
2. **Model:** add an entry to `MODELS` in `client/src/render/weaponModels.js`, built from boxes and cylinders. `muzzle` is the barrel tip, `adsY` aligns the sight with the screen centre when aiming, and `mag` is the index of the part that drops during reloads.
3. **Sound (optional):** add a recipe to `WEAPON_SOUNDS` in `client/src/audio.js`. Without one, it uses the assault rifle sound.
4. Run `npm test`. The weapon then appears automatically in the loadout, weapons and kill feed screens.

## A new map

1. Create `shared/maps/mymap.js` that exports a builder function, using `MapBuilder` from `builder.js`:
   - `m.box(x, y, z, w, h, d, mat)` adds collision geometry. `(x, z)` is the centre and `y` is the bottom.
   - `m.mm(x0, y0, z0, x1, y1, z1, mat)` adds a box from two corners.
   - `m.deco(...)` adds visual-only geometry.
   - `m.pad(x, y, z, w, d, [vx, vy, vz])` adds a jump pad.
   - `m.spawn(x, y, z, yaw)`, `m.light(...)`, `m.stairs(...)`, `m.building(...)`.
   - Use `'invisible'` boxes for map boundaries.
   - Return `m.build({ id, name, desc, killY, theme })`. `theme.mats` maps material names to `[color, roughness, metalness, emissive?, emissiveIntensity?]`.
2. Register it in `shared/maps/index.js`.
3. Run `node scripts/check-maps.js` to check that every spawn point is free and grounded.
4. Host it by adding it to `ROOMS`, e.g. `ROOMS=neon,foundry,skyreach,mymap:12`.

Keep walls at least 0.5 m thick. Alleys 4-6 m wide are great for wall-run chains, and anything up to 2 m tall can be mantled.

## A new ability

1. Add it to `ABILITIES` in `shared/weapons.js` with a `name`, `desc` and `cd`.
2. If it changes movement, apply it in `useAbility()` (shared, so it's predicted). If it spawns things, handle it in `Room.ability()` in `server/room.js`.
3. Optionally add a sound recipe with the same id to `RECIPES` in `client/src/audio.js`.

## Cosmetics, titles and challenges

All of these live in `shared/progression.js` (guest profile handling is in `shared/profile.js`):
- `SKINS`, `KILL_FX`, `COLORS`: add an entry with an unlock `level` (or `mastery` for skins). Kill effect visuals are in `Effects.killEffect`.
- `TITLES`: `req: [statName, amount]`.
- `MILESTONES` and the daily pool: `{ id, name, stat, n, xp }`. Stats are recorded with `room.stat(player, key, n)`.

## Tuning movement

Every movement number is in `MOVE` in `shared/constants.js`: gravity, speeds, air acceleration, wall-run time, grapple pull and so on. `npm test` includes behavioural tests (bunny hopping gains speed, wall runs start, mantling works and so on) so you can tune without breaking things.

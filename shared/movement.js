// The movement simulation. Runs identically on the client (prediction) and the
// server (authority). Pure function of (state, input, world, map, dt).

import { MOVE, BTN, STAND_HEIGHT, CROUCH_HEIGHT, EYE_OFFSET, PLAYER_RADIUS, MAX_HEALTH } from './constants.js';
import { movePlayer } from './collision.js';

export function createMoveState(x = 0, y = 0, z = 0, yaw = 0) {
  return {
    pos: [x, y, z],
    vel: [0, 0, 0],
    yaw,
    pitch: 0,
    onGround: false,
    height: STAND_HEIGHT,
    crouching: false,
    sliding: false,
    slideBoostCd: 0,
    airJumps: MOVE.airJumps,
    coyote: 0,
    jumpBuffer: 0,
    dashCharges: MOVE.dashCharges,
    dashRecharge: 0,
    dashCd: 0,
    wall: 0,
    wallN: [0, 0],
    wallTime: 0,
    lastWallN: [0, 0],
    lastWallT: 9,
    jumpWallN: [0, 0],
    climbLeft: MOVE.climbTime,
    climbing: false,
    mantleT: -1,
    mantleDur: 0,
    mantleFrom: [0, 0, 0],
    mantleTo: [0, 0, 0],
    mantleSpeed: 0,
    // grapple: s 0=idle 1=hook flying 2=attached
    g: { s: 0, hp: [0, 0, 0], hd: [0, 0, 0], pt: [0, 0, 0], len: 0, t: 0, cd: 0 },
    pull: null, // externally applied pull target (grapple knife) [x,y,z]
    btn: 0,
    boostT: 0,
    padCd: 0,
    moveMul: 1,
    airTime: 0,
  };
}

export function lookDir(yaw, pitch) {
  const cp = Math.cos(pitch);
  return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
}

export function eyePos(s) {
  return [s.pos[0], s.pos[1] + s.height - EYE_OFFSET, s.pos[2]];
}

function accelerate(vel, wx, wz, wishSpeed, accel, dt) {
  const cur = vel[0] * wx + vel[2] * wz;
  const add = wishSpeed - cur;
  if (add <= 0) return;
  let as = accel * wishSpeed * dt;
  if (as > add) as = add;
  vel[0] += as * wx;
  vel[2] += as * wz;
}

function airAccelerate(vel, wx, wz, wishSpeed, dt) {
  const cap = Math.min(wishSpeed, MOVE.airWishCap);
  const cur = vel[0] * wx + vel[2] * wz;
  const add = cap - cur;
  if (add <= 0) return;
  let as = MOVE.airAccel * wishSpeed * dt;
  if (as > add) as = add;
  vel[0] += as * wx;
  vel[2] += as * wz;
}

function applyFriction(vel, friction, dt) {
  const sp = Math.hypot(vel[0], vel[2]);
  if (sp < 0.001) { vel[0] = vel[2] = 0; return; }
  const drop = Math.max(sp, MOVE.stopSpeed) * friction * dt;
  const ns = Math.max(0, sp - drop) / sp;
  vel[0] *= ns;
  vel[2] *= ns;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Returns wall normals [nx,nz] of walls within probe distance. */
function wallContacts(world, s, probe) {
  const out = [];
  const y = s.pos[1] + 0.25, h = Math.max(0.4, s.height - 0.45);
  for (const [nx, nz] of DIRS) {
    if (world.playerBlocked(s.pos[0] - nx * probe, y, s.pos[2] - nz * probe, h)) out.push([nx, nz]);
  }
  return out;
}

function sameN(a, b) { return a[0] === b[0] && a[1] === b[1]; }

function tryMantle(world, s, fx, fz, maxRise, fromGround) {
  const p = s.pos;
  const r = PLAYER_RADIUS;
  const px = p[0] + fx * (r + 0.3), pz = p[2] + fz * (r + 0.3);
  const hits = world.query(px - 0.12, p[1] + 0.25, pz - 0.12, px + 0.12, p[1] + maxRise + 0.6, pz + 0.12);
  if (hits.length === 0) return false;
  let top = -Infinity;
  for (const b of hits) top = Math.max(top, b.max[1]);
  const rise = top - p[1];
  if (rise <= 0.5 || rise > maxRise) return false;
  const e = 0.002;
  // headroom above the current position up to the ledge
  if (world.playerBlocked(p[0], top + e, p[2], CROUCH_HEIGHT, r * 0.9)) return false;
  const dx = p[0] + fx * (r * 2 + 0.25), dz = p[2] + fz * (r * 2 + 0.25);
  let h = STAND_HEIGHT;
  if (world.playerBlocked(dx, top + e, dz, h)) {
    h = CROUCH_HEIGHT;
    if (world.playerBlocked(dx, top + e, dz, h)) return false;
  }
  s.mantleT = 0;
  s.mantleDur = MOVE.mantleTime * (fromGround ? 0.7 : 1) * (0.6 + rise * 0.3);
  s.mantleFrom = [p[0], p[1], p[2]];
  s.mantleTo = [dx, top + e, dz];
  const sp = Math.hypot(s.vel[0], s.vel[2]);
  s.mantleSpeed = fromGround ? Math.max(sp, MOVE.sprintSpeed * 0.9) : Math.max(sp * 0.75, 5.5);
  s.height = h;
  s.crouching = h === CROUCH_HEIGHT;
  s.wall = 0;
  s.climbing = false;
  return true;
}

function endWallRun(s) {
  if (!s.wall) return;
  s.wall = 0;
  s.lastWallN = [s.wallN[0], s.wallN[1]];
  s.lastWallT = 0;
}

function releaseGrapple(s, cd) {
  s.g.s = 0;
  s.g.cd = cd;
  s.g.t = 0;
}

/**
 * Advance movement one tick.
 * @param {object} s move state (mutated)
 * @param {{mx:number,mz:number,yaw:number,pitch:number,b:number}} inp
 * @param {import('./collision.js').World} world
 * @param {object} map map definition (jump pads)
 * @param {number} dt
 * @param {Array} ev event sink: strings for sounds / stats
 */
export function stepMovement(s, inp, world, map, dt, ev) {
  const b = inp.b | 0;
  const pressed = b & ~s.btn;
  s.btn = b;
  s.yaw = inp.yaw;
  s.pitch = Math.max(-1.55, Math.min(1.55, inp.pitch));

  s.slideBoostCd -= dt;
  s.dashCd = (s.dashCd || 0) - dt;
  s.g.cd -= dt;
  s.lastWallT += dt;
  s.padCd -= dt;
  if (s.boostT > 0) s.boostT -= dt;
  if (s.dashCharges < MOVE.dashCharges) {
    s.dashRecharge += dt;
    if (s.dashRecharge >= MOVE.dashRecharge) { s.dashCharges++; s.dashRecharge = 0; }
  }

  const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw);
  const fx = -sy, fz = -cy; // forward
  const rx = cy, rz = -sy; // right
  let mx = Math.max(-1, Math.min(1, inp.mx || 0)), mz = Math.max(-1, Math.min(1, inp.mz || 0));
  let wx = fx * mz + rx * mx, wz = fz * mz + rz * mx;
  let wl = Math.hypot(wx, wz);
  if (wl > 1e-4) { wx /= wl; wz /= wl; wl = Math.min(1, wl); } else { wx = wz = 0; wl = 0; }

  const vel = s.vel;
  const boost = s.boostT > 0 ? 1.3 : 1;

  // ---- Mantle / vault in progress ----
  if (s.mantleT >= 0) {
    s.mantleT += dt;
    const f = Math.min(1, s.mantleT / s.mantleDur);
    const fy = 1 - (1 - Math.min(1, f * 1.6)) ** 2; // rise early
    const fh = f * f; // move forward late
    s.pos[0] = s.mantleFrom[0] + (s.mantleTo[0] - s.mantleFrom[0]) * fh;
    s.pos[1] = s.mantleFrom[1] + (s.mantleTo[1] - s.mantleFrom[1]) * fy;
    s.pos[2] = s.mantleFrom[2] + (s.mantleTo[2] - s.mantleFrom[2]) * fh;
    vel[0] = vel[1] = vel[2] = 0;
    if (f >= 1) {
      s.mantleT = -1;
      vel[0] = fx * s.mantleSpeed;
      vel[2] = fz * s.mantleSpeed;
      vel[1] = 0;
      s.onGround = true;
      s.airJumps = MOVE.airJumps;
    }
    return;
  }

  // ---- Grapple ----
  const g = s.g;
  const eyeY = s.pos[1] + s.height - EYE_OFFSET;
  if ((pressed & BTN.GRAPPLE) && g.s === 0 && g.cd <= 0) {
    const d = lookDir(s.yaw, s.pitch);
    g.s = 1;
    g.t = 0;
    g.hp = [s.pos[0], eyeY - 0.25, s.pos[2]];
    g.hd = d;
    ev.push('gfire');
  }
  if (g.s === 1) {
    g.t += dt;
    if (!(b & BTN.GRAPPLE)) {
      releaseGrapple(s, MOVE.grappleMissCooldown);
    } else {
      const step = MOVE.grappleHookSpeed * dt;
      const hit = world.raycast(g.hp[0], g.hp[1], g.hp[2], g.hd[0], g.hd[1], g.hd[2], step, (bx) => !bx.noGrapple);
      if (hit) {
        g.pt = [g.hp[0] + g.hd[0] * hit.t, g.hp[1] + g.hd[1] * hit.t, g.hp[2] + g.hd[2] * hit.t];
        g.hp = g.pt.slice();
        g.s = 2;
        g.t = 0;
        g.len = Math.hypot(g.pt[0] - s.pos[0], g.pt[1] - eyeY, g.pt[2] - s.pos[2]);
        s.airJumps = MOVE.airJumps;
        endWallRun(s);
        // initial yank so the grapple feels punchy
        const dx = g.pt[0] - s.pos[0], dy = g.pt[1] - eyeY, dz = g.pt[2] - s.pos[2];
        const dl = Math.hypot(dx, dy, dz) || 1;
        const radial = (vel[0] * dx + vel[1] * dy + vel[2] * dz) / dl;
        const yank = Math.max(0, MOVE.grappleYank - Math.max(0, radial) * 0.5);
        vel[0] += dx / dl * yank; vel[1] += dy / dl * yank + (s.onGround ? 3 : 0); vel[2] += dz / dl * yank;
        s.onGround = false;
        ev.push('gattach');
      } else {
        g.hp[0] += g.hd[0] * step; g.hp[1] += g.hd[1] * step; g.hp[2] += g.hd[2] * step;
        if (g.t * MOVE.grappleHookSpeed > MOVE.grappleRange) { releaseGrapple(s, MOVE.grappleMissCooldown); ev.push('gmiss'); }
      }
    }
  } else if (g.s === 2) {
    g.t += dt;
    if (!(b & BTN.GRAPPLE) || g.t > MOVE.grappleMaxTime) {
      releaseGrapple(s, MOVE.grappleCooldown);
      ev.push('grelease');
    } else if (pressed & BTN.JUMP) {
      releaseGrapple(s, MOVE.grappleCooldown);
      vel[1] = Math.max(vel[1], 0) + MOVE.grappleJumpBoost;
      s.jumpBuffer = 0;
      ev.push('grelease');
      ev.push('jump');
    }
  }

  // ---- Jump input buffering ----
  if (pressed & BTN.JUMP) s.jumpBuffer = MOVE.jumpBuffer; else s.jumpBuffer -= dt;
  if (s.onGround) s.coyote = MOVE.coyoteTime; else s.coyote -= dt;

  // ---- Crouch / slide ----
  const wantCrouch = (b & BTN.CROUCH) !== 0 && g.s !== 2;
  let speedH = Math.hypot(vel[0], vel[2]);
  if (s.onGround) {
    if (wantCrouch && !s.sliding && speedH >= MOVE.slideMinSpeed && ((pressed & BTN.CROUCH) || s.airTime > 0.05)) {
      s.sliding = true;
      if (s.slideBoostCd <= 0 && speedH < MOVE.sprintSpeed * 1.6) {
        const k = (speedH + MOVE.slideBoost) / speedH;
        vel[0] *= k; vel[2] *= k;
        s.slideBoostCd = MOVE.slideBoostCooldown;
      }
      ev.push('slide');
    }
    if (s.sliding && (!wantCrouch || speedH < MOVE.slideEndSpeed)) s.sliding = false;
  } else {
    s.sliding = false;
  }
  const targetH = (wantCrouch || s.sliding) ? CROUCH_HEIGHT : STAND_HEIGHT;
  if (targetH < s.height) {
    if (!s.onGround) s.pos[1] += s.height - targetH; // tuck legs in the air
    s.height = targetH;
  } else if (targetH > s.height) {
    if (!world.playerBlocked(s.pos[0], s.pos[1], s.pos[2], targetH)) s.height = targetH;
    else if (!s.onGround && !world.playerBlocked(s.pos[0], s.pos[1] - (targetH - s.height), s.pos[2], targetH)) {
      s.pos[1] -= targetH - s.height; s.height = targetH;
    }
  }
  s.crouching = s.height < STAND_HEIGHT;

  // ---- Walls ----
  let walls = null;
  if (!s.onGround) {
    walls = wallContacts(world, s, MOVE.wallProbe);
  } else {
    s.climbLeft = MOVE.climbTime;
    s.jumpWallN = [0, 0];
    s.lastWallT = 9;
    if (s.wall) endWallRun(s);
  }

  // Wall run maintenance
  if (s.wall) {
    s.wallTime += dt;
    const still = walls.some((n) => sameN(n, s.wallN));
    let dx = fx - s.wallN[0] * (fx * s.wallN[0] + fz * s.wallN[1]);
    let dz = fz - s.wallN[1] * (fx * s.wallN[0] + fz * s.wallN[1]);
    const dl = Math.hypot(dx, dz);
    const along = dl > 0.01 ? (vel[0] * dx + vel[2] * dz) / dl : 0;
    if (!still || mz <= 0 || s.wallTime > MOVE.wallRunMaxTime || along < 1 || g.s === 2) {
      endWallRun(s);
    } else {
      dx /= dl; dz /= dl;
      let sp = along;
      const target = MOVE.wallRunSpeed * boost;
      if (sp < target) sp = Math.min(target, sp + MOVE.wallRunAccel * dt);
      vel[0] = dx * sp - s.wallN[0] * 1.0;
      vel[2] = dz * sp - s.wallN[1] * 1.0;
      const gScale = MOVE.wallRunGravity + Math.max(0, s.wallTime - 1.0) * 0.8;
      vel[1] -= MOVE.gravity * gScale * dt;
      if (vel[1] > 3) vel[1] -= 12 * dt;
    }
  } else if (walls && walls.length && g.s !== 2 && mz > 0 && !s.climbing) {
    // Wall run start
    if (speedH >= MOVE.wallRunMinSpeed && vel[1] > -14) {
      let best = null, bestDot = 0.75;
      for (const n of walls) {
        const facing = -(fx * n[0] + fz * n[1]);
        if (facing > 0.86) continue; // looking into the wall → climb instead
        if (sameN(n, s.lastWallN) && s.lastWallT < MOVE.sameWallDelay) continue;
        const d = Math.abs((vel[0] * n[0] + vel[2] * n[1]) / speedH);
        if (d < bestDot) { bestDot = d; best = n; }
      }
      if (best) {
        s.wall = 1;
        s.wallN = [best[0], best[1]];
        s.wallTime = 0;
        s.airJumps = MOVE.airJumps;
        if (s.dashCharges < 1) { s.dashCharges = 1; s.dashRecharge = 0; }
        if (vel[1] < 0) vel[1] *= 0.25;
        vel[1] = Math.max(vel[1], 1.2);
        ev.push('wallrun');
      }
    }
  }

  // ---- Jumps ----
  let jumped = false;
  if (s.jumpBuffer > 0 && g.s !== 2) {
    let jumpWall = null;
    if (s.wall) jumpWall = s.wallN;
    else if (walls && walls.length && (pressed & BTN.JUMP)) {
      for (const n of walls) {
        const facing = -(fx * n[0] + fz * n[1]);
        if (facing > 0.7 && mz > 0) continue; // facing the wall: climb
        if (sameN(n, s.jumpWallN)) continue;
        jumpWall = n;
        break;
      }
    }
    if (jumpWall) {
      const n = jumpWall;
      const into = vel[0] * n[0] + vel[2] * n[1];
      if (into < 0) { vel[0] -= n[0] * into; vel[2] -= n[1] * into; }
      vel[0] += n[0] * MOVE.wallJumpOut + wx * 2.5;
      vel[2] += n[1] * MOVE.wallJumpOut + wz * 2.5;
      vel[1] = Math.max(vel[1], MOVE.wallJumpUp);
      s.jumpWallN = [n[0], n[1]];
      if (s.wall) endWallRun(s); else { s.lastWallN = [n[0], n[1]]; s.lastWallT = 0; }
      s.jumpBuffer = 0;
      jumped = true;
      ev.push('walljump');
    } else if (s.onGround || s.coyote > 0) {
      vel[1] = MOVE.jumpVel;
      if (s.sliding) {
        const sp = Math.hypot(vel[0], vel[2]);
        if (sp > 0.1) { const k = (sp + MOVE.slideJumpBoost) / sp; vel[0] *= k; vel[2] *= k; }
        s.sliding = false;
        ev.push('slidejump');
      }
      s.onGround = false;
      s.coyote = 0;
      s.jumpBuffer = 0;
      jumped = true;
      ev.push('jump');
    } else if ((pressed & BTN.JUMP) && s.airJumps > 0 && !s.climbing) {
      s.airJumps--;
      vel[1] = Math.max(vel[1], MOVE.doubleJumpVel);
      if (wl > 0) {
        // redirect horizontal momentum toward input, preserving speed
        const sp = Math.hypot(vel[0], vel[2]);
        const ns = Math.max(sp, MOVE.walkSpeed * 0.8);
        vel[0] = vel[0] * 0.35 + wx * ns * 0.65;
        vel[2] = vel[2] * 0.35 + wz * ns * 0.65;
        const k = ns / Math.max(0.01, Math.hypot(vel[0], vel[2]));
        vel[0] *= k; vel[2] *= k;
      }
      s.jumpBuffer = 0;
      jumped = true;
      ev.push('djump');
    }
  }

  // ---- Wall climb ----
  s.climbing = false;
  if (!s.onGround && !s.wall && walls && walls.length && mz > 0 && (b & BTN.JUMP) && s.climbLeft > 0 && g.s !== 2 && !jumped) {
    for (const n of walls) {
      const facing = -(fx * n[0] + fz * n[1]);
      if (facing > 0.7) {
        if (s.climbLeft === MOVE.climbTime) ev.push('climb');
        s.climbing = true;
        s.climbLeft -= dt;
        vel[1] = Math.max(vel[1], MOVE.climbSpeed);
        vel[0] *= 0.8; vel[2] *= 0.8;
        break;
      }
    }
  }

  // ---- Mantle / ledge grab / vault ----
  if (mz > 0 && g.s !== 2 && !s.pull) {
    if (!s.onGround && (vel[1] < 4 || s.climbing)) {
      if (tryMantle(world, s, fx, fz, MOVE.mantleMaxHeight, false)) { ev.push('mantle'); return; }
    } else if (s.onGround && speedH > 3 && !jumped && walls === null) {
      const near = world.playerBlocked(s.pos[0] + fx * 0.3, s.pos[1] + 0.55, s.pos[2] + fz * 0.3, 0.5);
      if (near && tryMantle(world, s, fx, fz, MOVE.vaultMaxHeight, true)) { ev.push('vault'); return; }
    }
  }

  // ---- Air dash ----
  if ((pressed & BTN.DASH) && s.dashCharges > 0 && s.dashCd <= 0) {
    let dx = wl > 0 ? wx : fx, dz = wl > 0 ? wz : fz;
    const sp = Math.hypot(vel[0], vel[2]);
    const ns = Math.max(sp, MOVE.dashSpeed * boost);
    vel[0] = dx * ns; vel[2] = dz * ns;
    vel[1] = Math.max(vel[1], s.onGround ? 3.2 : MOVE.dashUp);
    if (s.onGround) { s.onGround = false; s.sliding = false; }
    s.dashCd = 0.45;
    s.dashCharges--;
    s.dashRecharge = 0;
    if (s.wall) endWallRun(s);
    ev.push('dash');
  }

  // ---- Jump pads ----
  if (map && map.jumpPads && s.padCd <= 0) {
    for (const p of map.jumpPads) {
      if (s.pos[0] > p.min[0] && s.pos[0] < p.max[0] && s.pos[2] > p.min[2] && s.pos[2] < p.max[2] && s.pos[1] >= p.min[1] - 0.1 && s.pos[1] < p.max[1] + 0.6) {
        vel[0] = vel[0] * 0.5 + p.vel[0];
        vel[2] = vel[2] * 0.5 + p.vel[2];
        vel[1] = p.vel[1];
        s.padCd = 0.5;
        s.onGround = false;
        s.airJumps = MOVE.airJumps;
        s.dashCharges = MOVE.dashCharges;
        if (s.wall) endWallRun(s);
        jumped = true;
        ev.push('pad');
        break;
      }
    }
  }

  // ---- Forces ----
  speedH = Math.hypot(vel[0], vel[2]);
  const moveMul = s.moveMul * boost;
  if (s.pull) {
    const dx = s.pull[0] - s.pos[0], dy = s.pull[1] - (s.pos[1] + 0.9), dz = s.pull[2] - s.pos[2];
    const d = Math.hypot(dx, dy, dz) || 1;
    const sp = 30;
    vel[0] += (dx / d * sp - vel[0]) * Math.min(1, 14 * dt);
    vel[1] += (dy / d * sp - vel[1]) * Math.min(1, 14 * dt);
    vel[2] += (dz / d * sp - vel[2]) * Math.min(1, 14 * dt);
    s.onGround = false;
  } else if (g.s === 2) {
    const cyy = s.pos[1] + s.height * 0.7;
    const dx = g.pt[0] - s.pos[0], dy = g.pt[1] - cyy, dz = g.pt[2] - s.pos[2];
    const dist = Math.hypot(dx, dy, dz);
    const nx = dx / dist, ny = dy / dist, nz = dz / dist;
    const swing = (b & BTN.CROUCH) !== 0;
    if (dist < 1.8) {
      releaseGrapple(s, MOVE.grappleCooldown);
      vel[1] = Math.max(vel[1], 5);
      ev.push('grelease');
    } else {
      if (!swing) {
        vel[0] += nx * MOVE.grapplePull * dt;
        vel[1] += ny * MOVE.grapplePull * dt;
        vel[2] += nz * MOVE.grapplePull * dt;
        g.len = Math.max(1.5, Math.min(g.len, dist) - MOVE.grappleReel * dt);
        const radial = vel[0] * nx + vel[1] * ny + vel[2] * nz;
        if (radial > MOVE.grappleMaxPullSpeed) {
          const ex = radial - MOVE.grappleMaxPullSpeed;
          vel[0] -= nx * ex; vel[1] -= ny * ex; vel[2] -= nz * ex;
        }
      } else {
        g.len = Math.min(g.len, dist);
      }
      if (dist >= g.len) {
        const radial = vel[0] * nx + vel[1] * ny + vel[2] * nz;
        if (radial < 0) { vel[0] -= nx * radial; vel[1] -= ny * radial; vel[2] -= nz * radial; }
        const corr = (dist - g.len) * 6;
        vel[0] += nx * corr * dt * 10; vel[1] += ny * corr * dt * 10; vel[2] += nz * corr * dt * 10;
      }
      if (wl > 0) airAccelerate(vel, wx, wz, MOVE.sprintSpeed, dt);
      if (vel[1] > 0) s.onGround = false;
    }
    vel[1] -= MOVE.gravity * dt * ((b & BTN.CROUCH) ? 1 : MOVE.grappleGravity);
  } else if (s.onGround && !jumped) {
    if (s.sliding) {
      applyFriction(vel, MOVE.slideFriction, dt);
      // gentle steering toward look direction
      if (speedH > 0.1) {
        const tx = fx * speedH, tz = fz * speedH;
        const k = Math.min(1, 1.6 * dt);
        vel[0] += (tx - vel[0]) * k * 0.5;
        vel[2] += (tz - vel[2]) * k * 0.5;
      }
    } else {
      applyFriction(vel, MOVE.friction, dt);
      let wish = MOVE.walkSpeed;
      if (s.crouching) wish = MOVE.crouchSpeed;
      else if ((b & BTN.SPRINT) && mz > 0) wish = MOVE.sprintSpeed;
      accelerate(vel, wx, wz, wish * wl * moveMul, MOVE.groundAccel, dt);
    }
    vel[1] -= MOVE.gravity * dt;
  } else {
    if (wl > 0 && !s.wall) {
      airAccelerate(vel, wx, wz, MOVE.sprintSpeed * moveMul, dt);
      // CPM-style air control: rotate velocity toward wish direction
      if (mz !== 0 && speedH > 0.5) {
        const dot = (vel[0] * wx + vel[2] * wz) / speedH;
        if (dot > 0) {
          const k = MOVE.airControl * dot * dot * dt;
          let nx = vel[0] / speedH + wx * k, nz = vel[2] / speedH + wz * k;
          const nl = Math.hypot(nx, nz);
          vel[0] = nx / nl * speedH; vel[2] = nz / nl * speedH;
        }
      }
    }
    if (!s.wall && !s.climbing) vel[1] -= MOVE.gravity * dt;
  }

  // Clamp
  const total = Math.hypot(vel[0], vel[1], vel[2]);
  if (total > MOVE.maxSpeed) { const k = MOVE.maxSpeed / total; vel[0] *= k; vel[1] *= k; vel[2] *= k; }

  // ---- Integrate + collide ----
  const wasGround = s.onGround;
  const fallSpeed = vel[1];
  const c = movePlayer(world, s, vel[0] * dt, vel[1] * dt, vel[2] * dt, s.height, wasGround && !jumped);
  s.onGround = c.ground && fallSpeed <= 0.01;
  if (s.onGround) {
    if (!wasGround) {
      ev.push(fallSpeed < -14 ? 'landhard' : 'land');
      s.airJumps = MOVE.airJumps;
      s.dashCharges = MOVE.dashCharges;
      s.dashRecharge = 0;
      if (s.wall) endWallRun(s);
    }
    s.airTime = 0;
  } else {
    s.airTime += dt;
  }
}

/** Fields of the move state that the server sends back for reconciliation. */
export function serializeMove(s) {
  const r = (v) => Math.round(v * 1000) / 1000;
  return [
    r(s.pos[0]), r(s.pos[1]), r(s.pos[2]), r(s.vel[0]), r(s.vel[1]), r(s.vel[2]),
    s.onGround ? 1 : 0, r(s.height), s.sliding ? 1 : 0, r(s.slideBoostCd), s.airJumps, r(s.coyote), r(s.jumpBuffer),
    s.dashCharges, r(s.dashRecharge), s.wall, s.wallN[0], s.wallN[1], r(s.wallTime), s.lastWallN[0], s.lastWallN[1], r(s.lastWallT),
    s.jumpWallN[0], s.jumpWallN[1], r(s.climbLeft), s.climbing ? 1 : 0, r(s.mantleT), r(s.mantleDur),
    s.mantleFrom.map(r), s.mantleTo.map(r), r(s.mantleSpeed),
    s.g.s, s.g.hp.map(r), s.g.hd.map(r), s.g.pt.map(r), r(s.g.len), r(s.g.t), r(s.g.cd),
    s.btn, r(s.boostT), r(s.padCd), r(s.airTime), s.crouching ? 1 : 0, r(s.yaw), r(s.pitch), r(s.dashCd),
  ];
}

export function deserializeMove(s, a) {
  let i = 0;
  s.pos = [a[i++], a[i++], a[i++]];
  s.vel = [a[i++], a[i++], a[i++]];
  s.onGround = !!a[i++]; s.height = a[i++]; s.sliding = !!a[i++]; s.slideBoostCd = a[i++]; s.airJumps = a[i++];
  s.coyote = a[i++]; s.jumpBuffer = a[i++]; s.dashCharges = a[i++]; s.dashRecharge = a[i++];
  s.wall = a[i++]; s.wallN = [a[i++], a[i++]]; s.wallTime = a[i++]; s.lastWallN = [a[i++], a[i++]]; s.lastWallT = a[i++];
  s.jumpWallN = [a[i++], a[i++]]; s.climbLeft = a[i++]; s.climbing = !!a[i++]; s.mantleT = a[i++]; s.mantleDur = a[i++];
  s.mantleFrom = a[i++].slice(); s.mantleTo = a[i++].slice(); s.mantleSpeed = a[i++];
  s.g.s = a[i++]; s.g.hp = a[i++].slice(); s.g.hd = a[i++].slice(); s.g.pt = a[i++].slice(); s.g.len = a[i++]; s.g.t = a[i++]; s.g.cd = a[i++];
  s.btn = a[i++]; s.boostT = a[i++]; s.padCd = a[i++]; s.airTime = a[i++]; s.crouching = !!a[i++];
  if (a.length > i) { s.yaw = a[i++]; s.pitch = a[i++]; }
  s.dashCd = a.length > i ? a[i++] : 0;
}

export { MAX_HEALTH };

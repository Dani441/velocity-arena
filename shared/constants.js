// Tunable gameplay constants shared by client and server.
// Changing anything here changes the simulation on both sides — keep them in sync
// by deploying client and server together (the Docker image does this).

export const PROTOCOL_VERSION = 3;

export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;
export const SNAPSHOT_EVERY = 2; // ticks between snapshots (30 Hz)
export const INTERP_DELAY = 0.1; // seconds remote players are rendered in the past
export const MAX_REWIND = 0.3; // lag compensation cap (seconds)

export const PLAYER_RADIUS = 0.4;
export const STAND_HEIGHT = 1.8;
export const CROUCH_HEIGHT = 1.1;
export const EYE_OFFSET = 0.15; // eye is this far below the top of the hitbox
export const MAX_HEALTH = 100;

export const MOVE = {
  gravity: 21,
  walkSpeed: 6.2,
  sprintSpeed: 9.2,
  crouchSpeed: 3.4,
  groundAccel: 11,
  friction: 7,
  stopSpeed: 3,
  airAccel: 12,
  airWishCap: 1.2, // quake-style: low cap + high accel = air strafing
  airControl: 3, // extra gentle steering toward wish direction
  jumpVel: 7.4,
  doubleJumpVel: 7.0,
  airJumps: 1,
  coyoteTime: 0.12,
  jumpBuffer: 0.12,
  maxSpeed: 48,

  slideMinSpeed: 6.5,
  slideBoost: 4.2,
  slideBoostCooldown: 1.1,
  slideFriction: 0.9,
  slideEndSpeed: 4.0,
  slideJumpBoost: 1.0,

  dashSpeed: 15,
  dashUp: 1.5,
  dashCharges: 1,
  dashRecharge: 2.2,

  wallRunMinSpeed: 5.5,
  wallRunSpeed: 11,
  wallRunAccel: 12,
  wallRunMaxTime: 1.8,
  wallRunGravity: 0.22,
  wallJumpOut: 7.5,
  wallJumpUp: 7.6,
  wallProbe: 0.35,
  sameWallDelay: 0.45,

  climbSpeed: 6.2,
  climbTime: 0.7,

  mantleMaxHeight: 2.05,
  vaultMaxHeight: 1.3,
  mantleTime: 0.22,

  grappleRange: 55,
  grappleHookSpeed: 140,
  grapplePull: 42,
  grappleYank: 8,
  grappleGravity: 0.6,
  grappleMaxPullSpeed: 30,
  grappleReel: 9,
  grappleCooldown: 0.7,
  grappleMissCooldown: 0.25,
  grappleMaxTime: 4,
  grappleJumpBoost: 4.5,
};

export const RESPAWN_TIME = 1.6;
export const SPAWN_PROTECTION = 1.5;
export const REGEN_DELAY = 4;
export const REGEN_RATE = 28;
export const KILL_Y = -40;

// Input buttons bitmask
export const BTN = {
  JUMP: 1,
  CROUCH: 2,
  SPRINT: 4,
  FIRE: 8,
  ADS: 16,
  RELOAD: 32,
  GRAPPLE: 64,
  ABILITY1: 128,
  ABILITY2: 256,
  MELEE: 512,
  INSPECT: 1024,
  DASH: 2048,
  SWING: 4096,
};

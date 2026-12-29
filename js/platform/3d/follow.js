// A camera behind a hero that walks in a world. The player drags to look round, and pinches or turns the wheel of the mouse
// to come nearer. After a moment the camera glides back.
// Its numbers are a part of the state, because "forward" on a stick or the arrow keys is where the camera looks.
// From Tiger Trail. The game asks for the finger with  touch: { look: true }  (hand.js).
//
//   st.cam = newCamera([x, y, z], yaw)                                    // in start(): the place that it looks at, and where to
//   follow(st.cam, { at: [x, y, z], yaw: cat.heading, high: 0.27, far: 7 }, hand)        // in rules(), one step.
//                                        high: how high it stands, as an angle over the land    far: m from the hero
//   walk(cat, land, ahead(st.cam, hand), 2.3)                             // where the stick or the keys want to go
//   moves: (st) => [[st.cam, 'x', 'y', 'z', 'yaw', 'high', 'far']]        // for an even picture (run.js)
//   show(world.camera, st.cam, (x, z) => height(x, z) + 0.8)              // in pose(): never lower than this
import { FPS } from '../core.js';
import { turnTo } from './walker.js';

const DT = 1 / FPS, HOLD = 3 * FPS; // steps that the player's own look stays
const LOOK = 3.6, UP = 1.6; // rad for a finger that goes over the short side of the screen
const LOW = 0.07, TOP = 1.2; // rad over the land
const NEAR = 3, FAR = 34; // m: how near and how far the player can go
const ease = (rate) => 1 - Math.exp(-rate * DT);

export function newCamera([x, y, z], yaw, { high = 0.25, far = 9 } = {}) { return { x, y, z, yaw, wish: yaw, high, far, hold: 0 }; }

// turn: how fast it glides behind the hero
export function follow(c, { at, yaw, high = 0.25, far = 8, turn = 1.3 }, hand = null) {
  const k = ease(4.5);
  c.x += (at[0] - c.x) * k; c.y += (at[1] - c.y) * k; c.z += (at[2] - c.z) * k;
  if (hand && (hand.dx || hand.dy || hand.zoom !== 1)) {
    c.yaw -= hand.dx * LOOK; c.wish = c.yaw;
    c.high = Math.max(LOW, Math.min(TOP, c.high + hand.dy * UP));
    c.far = Math.max(NEAR, Math.min(FAR, c.far * hand.zoom));
    c.hold = HOLD;
  }
  if (c.hold > 0) { c.hold--; return; }
  c.far += (far - c.far) * ease(1.6);
  c.wish += turnTo(c.wish, yaw) * ease(turn);
  c.yaw += turnTo(c.yaw, c.wish) * ease(2.6);
  c.high += (high - c.high) * ease(1.8);
}
// the heading that the player asks for
export const ahead = (c, hand) => c.yaw + Math.atan2(-hand.dir, -hand.dirY);

// cut to a new place, with no glide
export function cut(c, [x, y, z], yaw) { Object.assign(c, { x, y, z, yaw, wish: yaw, hold: 0 }); }

export function show(camera, c, floor = null) {
  const flat = Math.cos(c.high) * c.far;
  camera.position.set(c.x - Math.cos(c.yaw) * flat, c.y + Math.sin(c.high) * c.far, c.z + Math.sin(c.yaw) * flat);
  if (floor) camera.position.y = Math.max(camera.position.y, floor(camera.position.x, camera.position.z));
  camera.lookAt(c.x, c.y, c.z);
}

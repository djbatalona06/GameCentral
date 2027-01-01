// Every seat you can bat or pitch from. Feet: home plate is 0, the mound is at z = -60.5, and +z is behind the plate.
// at and look are written for a right-handed batter; `side` flips the first number for a left-hander, so the bat never blocks the ball.
// follow: how far the camera leans after the ball. hide: how much the catcher fades (1.1 is gone).
export const CAMS = {
  eyes:   { name: 'Catcher’s Eyes',   at: [0.3, 5.1, 9.5],     look: [0, 2.2, -30],     fov: 38,  hide: 1.1 },
  zone:   { name: 'Strike Zone',      at: [1.6, 8.6, 25.5],    look: [0.5, 4.7, -20],   fov: 25,  hide: 0.62 },
  high:   { name: 'High',             at: [1, 15, 26],         look: [0.4, 2.6, -14],   fov: 31,  hide: 0.4 },
  behind: { name: 'Behind Pitcher',   at: [-6.6, 12.4, -101],  look: [1.7, 4.5, 0],     fov: 11.4, small: 9.4, fixed: true },
  wide:   { name: 'Wide',             at: [4, 12, 38],         look: [0.8, 4.6, -24],   fov: 27,  hide: 0.5, follow: 0.12 },
  low:    { name: 'Low Behind',       at: [2.6, 3.6, 23],      look: [0.4, 4.6, -20],   fov: 25,  hide: 0.8, only: 'bat' },
  above:  { name: 'High Wide',        at: [1.6, 22, 40],       look: [0.4, 2.4, -20],   fov: 29,  hide: 0.3, follow: 0.08, only: 'bat' },
  mirror: { name: 'Catcher’s Mirror', at: [1.4, 6.4, 19],      look: [0.2, 2.9, -40],   fov: 24,  hide: 1.1, only: 'pitch' },
  center: { name: 'Center Field',     at: [-15, 33, -298],     look: [0.7, 4.6, 0],     fov: 4.4, small: 3.8, fixed: true, only: 'pitch' },
};
export const seats = (job) => Object.keys(CAMS).filter((id) => (CAMS[id].only ?? job) === job);
export const seat = (id, job) => (seats(job).includes(id) ? CAMS[id] : CAMS[job === 'bat' ? 'zone' : 'behind']);
// Where the camera goes: [position, target, field of view].
export function aim(cam, side, short = false) {
  const flip = ([x, y, z]) => [cam.fixed ? x : x * side, y, z];
  return [flip(cam.at), flip(cam.look), (short && cam.small) || cam.fov];
}

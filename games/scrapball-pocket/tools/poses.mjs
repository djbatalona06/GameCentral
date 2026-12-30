// Copies the poses and moves from Night Shift into Rust, so both games throw and swing the same way.
// Run: node tools/poses.mjs > src/poses.rs
import { CLIPS, FLAT } from '../../scrapball-nightshift/src/poses.js';
const names = Object.keys(FLAT.R), num = (n) => (Number.isInteger(+n.toFixed(3)) ? `${+n.toFixed(3)}.0` : `${+n.toFixed(3)}`);
console.log(`//! Made by tools/poses.mjs. Change scrapball-nightshift/src/poses.js instead.
#![cfg_attr(rustfmt, rustfmt_skip)]
pub const SIZE: usize = ${FLAT.R.idle.length};
pub type Pose = [f32; SIZE];
pub const NAMES: [&str; ${names.length}] = [${names.map((n) => `"${n}"`).join(', ')}];
pub const RIGHT: [Pose; ${names.length}] = [
${names.map((n) => `    [${[...FLAT.R[n]].map(num).join(', ')}],`).join('\n')}
];
pub const LEFT: [Pose; ${names.length}] = [
${names.map((n) => `    [${[...FLAT.L[n]].map(num).join(', ')}],`).join('\n')}
];
/// Timed moves: (seconds from the start, pose).
pub const CLIPS: [(&str, &[(f32, usize)]); ${Object.keys(CLIPS).length}] = [
${Object.entries(CLIPS).map(([k, v]) => `    ("${k}", &[${v.map(([t, n]) => `(${num(t)}, ${names.indexOf(n)})`).join(', ')}]),`).join('\n')}
];`);

// Seeded random numbers (sfc32): the same seed gives the same game,
// which is what makes the screenshot scenes repeatable.
export function createRandom(seed) {
  let a = seed | 0;
  let b = (seed ^ 0x9e3779b9) | 0;
  let c = (seed * 2654435761) | 0;
  let d = (seed ^ 0x85ebca6b) | 0;
  return function random() {
    a |= 0; b |= 0; c |= 0; d |= 0;
    let t = (a + b + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return ((t >>> 0) % 1000000) / 1000000;
  };
}

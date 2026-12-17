import { EDGE_FACELETS, validate } from './core.mjs';

// Unmirrored camera view. From the initial grip: y, y, x', y, y.
// Exactly one quarter turn between captures. U and L must be rotated back
// before indexing stickers in the solver's standard URFDLB net.
export const ORDER = [2, 1, 5, 0, 4, 3];
export const TOP = [2, 0, 0, 2, 2, 0];
export function netFace(face, readings) {
  if (face === 0) return [...readings].reverse();
  if (face === 4) return rotateFace(readings);
  return readings;
}

export function unchangedFace(samples, previous) {
  return previous && samples.every((sample, i) => estimate(sample) === estimate(previous[i]));
}
export const SAMPLE_SIZE = 144;
export const FRAME_FRACTION = 0.78;
const median = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
const hueGap = (a, b) => Math.abs((a - b + 540) % 360 - 180);

function describe([r, g, b]) {
  const value = Math.max(r, g, b);
  const delta = value - Math.min(r, g, b);
  let hue = 0;
  if (delta) {
    if (value === r) hue = (g - b) / delta;
    else if (value === g) hue = 2 + (b - r) / delta;
    else hue = 4 + (r - g) / delta;
  }
  return { hue: (hue * 60 + 360) % 360, saturation: delta / (value || 1), value };
}

export function estimate({ hue, saturation }) {
  if (saturation < 0.26) return 0;
  if (hue < 14 || hue >= 325) return 1;
  if (hue < 42) return 4;
  if (hue < 85) return 3;
  return hue < 178 ? 2 : 5;
}

// Median over a ring avoids the central logo, specular spots and the bevels.
// The image is the unmirrored square inside the on-screen grid, already downscaled.
export function readFrame(data, size = 3) {
  const pitch = SAMPLE_SIZE / size;
  const samples = [];
  let clean = true;
  for (let tile = 0; tile < size * size; tile++) {
    const cx = (tile % size + 0.5) * pitch;
    const cy = (Math.floor(tile / size) + 0.5) * pitch;
    const pixels = [];
    for (let dy = -12; dy <= 12; dy += 2) {
      for (let dx = -12; dx <= 12; dx += 2) {
        if ((tile === 4 || size === 2) && Math.max(Math.abs(dx), Math.abs(dy)) < 9) continue;
        const i = ((cy + dy) * SAMPLE_SIZE + cx + dx) * 4;
        pixels.push([data[i], data[i + 1], data[i + 2]]);
      }
    }
    const rgb = [0, 1, 2].map(channel => median(pixels.map(p => p[channel])));
    const sample = describe(rgb);
    const outliers = pixels.filter(p => p.some((v, k) => Math.abs(rgb[k] - v) > 48)).length;
    if (outliers > pixels.length * (tile === 4 ? 0.38 : 0.23) || sample.value < 48) clean = false;
    samples.push(sample);
  }

  // Check for changes at expected boundaries, including thin seams on a solved face.
  // A stable flat wall or a tabletop must never count as a face.
  let borders = 0;
  for (const vertical of [false, true]) {
    for (let row = 0; row < size; row++) {
      for (let boundary = pitch; boundary < SAMPLE_SIZE; boundary += pitch) {
        const along = (row + 0.5) * pitch;
        let strength = 0;
        for (let pos = boundary - 9; pos <= boundary + 9; pos++) {
          const index = (vertical ? along * SAMPLE_SIZE + pos : pos * SAMPLE_SIZE + along) * 4;
          const stride = vertical ? 4 : SAMPLE_SIZE * 4;
          for (let k = 0; k < 3; k++) {
            strength = Math.max(strength, Math.abs(data[index + k - 2 * stride] - data[index + k + 2 * stride]));
          }
        }
        if (strength >= 25) borders++;
      }
    }
  }
  if (size === 2) return { samples, clean, ready: clean && borders >= 2 };
  const center = samples[4];
  const face = estimate(center);
  const clearCenter = face === 0 ? center.saturation < 0.22 && center.value > 85
    : center.saturation > 0.32 && (center.hue < 255 || center.hue > 321);
  return { samples, face, clean, ready: clean && clearCenter && borders >= 5 };
}

function similar(a, b) {
  return Math.abs(a.value - b.value) < 38 && Math.abs(a.saturation - b.saturation) < 0.21
    && (Math.min(a.saturation, b.saturation) < 0.24 || hueGap(a.hue, b.hue) < 11);
}

export class StableFace {
  frames = [];
  reset() { this.frames = []; }
  feed(frame, expected) {
    if (!frame.ready || frame.face !== expected) {
      this.reset();
      return null;
    }
    const first = this.frames[0];
    if (first && !frame.samples.every((sample, i) => similar(sample, first[i]))) this.reset();
    this.frames.push(frame.samples);
    if (this.frames.length < 6) return null;
    const result = frame.samples.map((_, i) => {
      const tiles = this.frames.map(samples => samples[i]);
      const origin = tiles[0].hue;
      const offset = median(tiles.map(t => (t.hue - origin + 540) % 360 - 180));
      return { hue: (origin + offset + 360) % 360, saturation: median(tiles.map(t => t.saturation)), value: median(tiles.map(t => t.value)) };
    });
    this.reset();
    return result;
  }
}

function distance(sample, ref) {
  // Hue is undefined near gray. Discount brightness so a shaded white stays white.
  const chromaticity = Math.max(0, Math.min(sample.saturation, ref.saturation) - 0.22);
  const hue = hueGap(sample.hue, ref.hue) * Math.min(1, chromaticity * 3);
  const chroma = (sample.saturation - ref.saturation) * 43;
  return Math.hypot(hue, chroma, (sample.value - ref.value) * 0.025);
}

// Minimum cost matching. Each of the six measured centres has eight free slots.
// Keep the original estimate when balancing would force an implausible colour.
function balancedIndices(costs, slots = 8) {
  const n = costs.length;
  const potential = new Float64Array(n + 1), price = new Float64Array(n + 1);
  const owner = new Int32Array(n + 1), previous = new Int32Array(n + 1);
  for (let row = 1; row <= n; row++) {
    owner[0] = row;
    let slot = 0;
    const unused = new Float64Array(n + 1).fill(Infinity);
    const seen = new Uint8Array(n + 1);
    do {
      seen[slot] = 1;
      const current = owner[slot];
      let delta = Infinity, next = 0;
      for (let j = 1; j <= n; j++) {
        if (seen[j]) continue;
        const reduced = costs[current - 1][Math.floor((j - 1) / slots)] - potential[current] - price[j];
        if (reduced < unused[j]) { unused[j] = reduced; previous[j] = slot; }
        if (unused[j] < delta) { delta = unused[j]; next = j; }
      }
      for (let j = 0; j <= n; j++) {
        if (seen[j]) { potential[owner[j]] += delta; price[j] -= delta; }
        else unused[j] -= delta;
      }
      slot = next;
    } while (owner[slot]);
    do {
      const prior = previous[slot];
      owner[slot] = owner[prior];
      slot = prior;
    } while (slot);
  }
  const result = [];
  for (let j = 1; j <= n; j++) result[owner[j] - 1] = Math.floor((j - 1) / slots);
  return result;
}

// Without centres, match all 24 observations to four slots per colour.
// Keep the nearest reading when the quota would hide a missing colour.
// With weak light, use the four least saturated tiles to estimate white.
export function classifyPocket(faces) {
  const samples = faces.flat();
  const white = [...samples].sort((a,b) => a.saturation - b.saturation).slice(0, 4);
  const neutral = Math.min(0.3, median(white.map(s => s.saturation)));
  const costs = samples.map(s => [0, 357, 136, 55, 29, 217].map((h,i) => {
    if (i === 0) return Math.max(0, s.saturation - neutral) * 92;
    return hueGap(s.hue, h) + Math.max(0, 0.48 - s.saturation) * 105;
  }));
  const assigned = balancedIndices(costs, 4);
  const uncertain = new Set();
  const colors = costs.map((row, i) => {
    const [best, next] = [...row].sort((a,b) => a-b);
    const chosen = assigned[i];
    const sample = samples[i];
    if (sample.value < 60 || best > 19 || next - best < 7 || row[chosen] !== best) uncertain.add(i);
    return row[chosen] > best + 17 || row[chosen] > 51 ? row.indexOf(best) : chosen;
  });
  return { colors, uncertain, rotated: [] };
}

export function classify(faces) {
  const refs = faces.map(face => face[4]);
  const costs = faces.flat().filter((_, i) => i % 9 !== 4).map(tile => refs.map(ref => distance(tile, ref)));
  const assigned = balancedIndices(costs);
  const uncertain = new Set();
  const colors = [];
  let row = 0;
  for (let index = 0; index < 54; index++) {
    if (index % 9 === 4) { colors.push(Math.floor(index / 9)); continue; }
    const scores = costs[row];
    const [best, second] = [...scores].sort((a, b) => a - b);
    const chosen = assigned[row++];
    if (scores[chosen] > best + 11 || scores[chosen] > 28) colors.push(scores.indexOf(best));
    else colors.push(chosen);
    if (scores[chosen] !== best || second - best < 5 || best > 16) uncertain.add(index);
  }
  return { colors, uncertain };
}

const CLOCKWISE = [6, 3, 0, 7, 4, 1, 8, 5, 2];
export function rotateFace(values) { return (values.length === 4 ? [2, 0, 3, 1] : CLOCKWISE).map(i => values[i]); }

// Try only quarter-turns, never reflect a face or change a colour. Most candidates
// can be discarded after checking the first few edges, even on a budget phone.
export function orientScan(colors, uncertain) {
  const original = { colors, uncertain, rotated: [] };
  if (validate(colors).valid) return original;
  if (ORDER.some(color => colors.filter(c => c === color).length !== 9)) return original;
  const variants = ORDER.map(face => {
    let indices = Array.from({ length: 9 }, (_, i) => face * 9 + i);
    const unique = new Map();
    for (let turn = 0; turn < 4; turn++) {
      const key = indices.map(i => colors[i]).join('');
      if (!unique.has(key)) unique.set(key, indices);
      indices = rotateFace(indices);
    }
    return [...unique.values()];
  });
  const state = Array(54).fill(-1), mapping = [];
  const edgePairs = new Set(EDGE_FACELETS.map(([a, b]) => [Math.floor(a / 9), Math.floor(b / 9)].sort().join('')));
  function edgesPossible() {
    const used = new Set();
    for (const [a, b] of EDGE_FACELETS) {
      if (state[a] === -1 || state[b] === -1) continue;
      const key = [state[a], state[b]].sort().join('');
      if (!edgePairs.has(key) || used.has(key)) return false;
      used.add(key);
    }
    return true;
  }
  const matches = [];
  function search(depth) {
    if (matches.length > 1) return;
    if (depth === 6) {
      if (validate(state).valid) matches.push([...mapping]);
      return;
    }
    const start = ORDER[depth] * 9;
    for (const indices of variants[depth]) {
      indices.forEach((source, i) => { state[start + i] = colors[source]; mapping[start + i] = source; });
      if (edgesPossible()) search(depth + 1);
    }
    state.fill(-1, start, start + 9);
  }
  search(0);
  if (matches.length !== 1) return { ...original, ambiguous: matches.length > 1 };
  const map = matches[0];
  const flags = new Set();
  map.forEach((source, i) => { if (uncertain.has(source)) flags.add(i); });
  return { colors: map.map(i => colors[i]), uncertain: flags, rotated: ORDER.filter(f => map[f * 9] !== f * 9) };
}

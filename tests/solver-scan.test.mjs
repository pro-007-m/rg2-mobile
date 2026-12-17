import test from 'node:test';
import assert from 'node:assert/strict';
import { SOLVED, applyAlg, validate } from '../data/solver/core.mjs';
import { SAMPLE_SIZE, ORDER, TOP, netFace, classifyPocket, unchangedFace, readFrame, StableFace, classify, rotateFace, orientScan } from '../data/solver/scan-colors.mjs';

import {home, turn} from '../data/pocket/engine.mjs';
import {validate2} from '../data/puzzles/solver-two.mjs';
const palette = [[239, 241, 238], [216, 32, 51], [25, 173, 86], [242, 213, 11], [239, 111, 21], [28, 84, 212]];
const scramble = applyAlg(SOLVED, "R U2 L' D B2 R F U' L2");
function frame(tiles, brightness = 1, seam = 2) {
  const size = SAMPLE_SIZE;
  const pixels = new Uint8ClampedArray(size * size * 4);
  const n = Math.sqrt(tiles.length), pitch = size / n;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tile = Math.floor(y / pitch) * n + Math.floor(x / pitch);
      const border = x % pitch < seam || y % pitch < seam;
      const logo = tile === 4 && Math.abs(x - size / 2) < 8 && Math.abs(y - size / 2) < 8;
      const color = border ? [23, 24, 21] : logo ? palette[5] : palette[tiles[tile]];
      const offset = (y * size + x) * 4;
      for (let k = 0; k < 3; k++) pixels[offset + k] = color[k] * brightness + (x * y % 9) - 4;
    }
  }
  return readFrame(pixels, n);
}

test('camera reads a shuffled 3x3 with a centre logo, exposure shifts and noise', () => {
  const faces = [];
  for (const f of ORDER) {
    const data = frame(scramble.slice(f * 9, f * 9 + 9), 0.6 + f * 0.08);
    assert.equal(data.face, f);
    assert.equal(data.ready, true);
    faces[f] = data.samples;
  }
  const result = classify(faces);
  assert.deepEqual(result.colors, [...scramble]);
  assert.equal(result.uncertain.size, 0);
});

test('motion, wrong centre, a dark lens and flat fields cannot trigger automatic capture', () => {
  const stable = new StableFace();
  const face = frame(scramble.slice(18, 27));
  for (let i = 0; i < 10; i++) assert.equal(stable.feed(face, 1), null);
  for (let i = 0; i < 5; i++) assert.equal(stable.feed(face, 2), null);
  assert.equal(stable.feed(frame(SOLVED.slice(18, 27)), 2), null);
  for (let i = 0; i < 5; i++) assert.equal(stable.feed(face, 2), null);
  assert.equal(stable.feed(face, 2).length, 9);
  assert.equal(frame(SOLVED.slice(18, 27), 1, 0).ready, false);
  assert.equal(frame(SOLVED.slice(18, 27), 0.1).ready, false);
});

test('rotation repair respects sticker mapping, never fabricates a colour or accepts a flipped edge', () => {
  const colors = [...scramble];
  const uncertain = new Set([20]);
  colors.splice(18, 9, ...rotateFace(colors.slice(18, 27)));
  const match = orientScan(colors, uncertain);
  assert.deepEqual(match.colors, [...scramble]);
  assert.deepEqual([...match.uncertain], [18]);
  const flipped = [...SOLVED];
  [flipped[5], flipped[10]] = [flipped[10], flipped[5]];
  assert.equal(validate(orientScan(flipped, new Set()).colors).valid, false);
  const badCount = [...SOLVED];
  badCount[5] = 3;
  assert.deepEqual(orientScan(badCount, new Set()).colors, badCount);
});

test('several misoriented faces are resolved only when there is a unique legal scan', () => {
  const mixed = ORDER.map((_, f) => {
    let face = [...scramble.slice(f * 9, f * 9 + 9)];
    for (let n = 0; n < f % 4; n++) face = rotateFace(face);
    return face;
  }).flat();
  assert.deepEqual(orientScan(mixed, new Set()).colors, [...scramble]);
  const symmetric = [...applyAlg(SOLVED, 'R')];
  symmetric.splice(0, 9, ...rotateFace(symmetric.slice(0, 9)));
  const result = orientScan(symmetric, new Set());
  assert.equal(result.ambiguous, true);
  assert.deepEqual(result.colors, symmetric);
});

test('camera prompts give six different faces with the correct upper edge and net orientation', () => {
  for (const [n, move] of [[2, turn], [3, applyAlg]]) {
    const area = n*n, ids = Uint32Array.from({length:6*area}, (_,i) => i);
    let pose = ids;
    for (const [index, motion] of ["","y","y","x'","y","y"].entries()) {
      if (motion) pose = move(pose, motion);
      const f = ORDER[index];
      assert.equal(Math.floor(pose[0]/area), TOP[f]);
      assert.deepEqual([...netFace(f, Array.from(pose.slice(2*area,3*area)))], [...ids.slice(f*area,(f+1)*area)]);
    }
  }
});

test('2x2 camera reconstructs 24 legal grips with noise, shadows and no centres', () => {
  for(const tip of ["","x","x'","x2","z","z'"]) for(const spin of ["","y","y'","y2"]){
    const state=turn(home,["R U2 R F U F R2 U",tip,spin].filter(Boolean).join(" "));
    let pose=state;
    const readings=[];
    for(const [index,motion] of ["","y","y","x'","y","y"].entries()){
      if(motion)pose=turn(pose,motion);
      const f=ORDER[index],data=frame(pose.slice(8,12),0.58+0.07*f);
      assert.equal(data.ready,true);
      assert.equal(data.face,undefined);
      const stable=new StableFace();
      for(let j=0;j<5;j++)assert.equal(stable.feed(data),null);
      readings[f]=netFace(f,stable.feed(data));
      assert.ok(unchangedFace(data.samples,data.samples));
    }
    const result=classifyPocket(readings);
    assert.deepEqual(result.colors,[...state]);
    assert.ok(validate2(result.colors).valid);
  }
  assert.equal(frame([2,2,2,2],1,0).ready,false);
  assert.equal(frame([2,2,2,2],0.1).ready,false);
  assert.deepEqual(rotateFace([1,2,3,4]),[3,1,4,2]);
});

test('2x2 incorrect colours are flagged, never invented to satisfy a quota',()=>{
  const faces=Array.from({length:6},(_,f)=>frame(Array(4).fill(f)).samples);
  faces[3][0]=faces[2][0];
  const result=classifyPocket(faces);
  assert.equal(result.colors[12],2);
  assert.equal(validate2(result.colors).valid,false);
  assert.ok(result.uncertain.size);
});

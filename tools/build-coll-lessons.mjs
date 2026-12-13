// Run node tools/build-coll-lessons.mjs to regenerate the bundled lesson data.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { SOLVED, applyAlg, applyMove, invertAlg, analyze, centers, isOLL,
  areCornersSolved, restoreFrameSequence, MOVE_PERMUTATIONS } from '../data/solver/core.mjs';
import { compileCatalog, cornerKey, moveMetrics } from '../data/solver/catalog.mjs';

const base = applyAlg(SOLVED, 'x2');
const yaws = ['', 'y', 'y2', "y'"], aufs = ['', 'U', 'U2', "U'"];
const codes = ['AS','H','L','Pi','S','T','U'].flatMap(family =>
  Array.from({length:family==='H'?4:6}, (_, i) => family+' '+(i+1)));
const stickers = Uint8Array.from({length:54}, (_,i) => i);
const tokens = new Map(Object.keys(MOVE_PERMUTATIONS).map(m => [String(applyMove(stickers,m)),m]));
const face = move => move.replace(/['2]/g,'');
const amount = move => move.endsWith('2')?2:move.endsWith("'")?3:1;
const signature = state => cornerKey(analyze(state));
const remaps = new Map();

function pushTurn(moves, turn) {
  if (!turn) return;
  if (!moves.length || face(moves.at(-1))!==face(turn)) return moves.push(turn);
  const sum = (amount(moves.pop()) + amount(turn)) % 4;
  if (sum) moves.push(face(turn)+['','','2',"'"][sum]);
}

// Move whole-cube rotations to the end by conjugation. A wide turn can also
// be written as a turn of the opposite face plus a change of frame. Keep
// both notations when they are exact and use no explicit regrips.
function fixedFrame(sequence, expand) {
  const moves = [], frame = [];
  for (const token of sequence) {
    if (/^[xyz]/.test(token)) { pushTurn(frame,token); continue; }
    let turn = token;
    if (expand && token.includes('w')) {
      turn = {R:'L',L:'R',U:'D',D:'U',F:'B',B:'F'}[token[0]] + token.slice(2);
    }
    const key = frame.join(' ')+' '+turn;
    if (!remaps.has(key)) {
      const perm = applyAlg(stickers,[...frame,turn,...invertAlg(frame)]);
      const mapped = tokens.get(String(perm));
      if (!mapped) throw Error('Cannot map '+key);
      remaps.set(key,mapped);
    }
    pushTurn(moves,remaps.get(key));
    if (turn!==token) {
      for (const m of restoreFrameSequence(base,applyMove(base,token))) pushTurn(frame,m);
    }
  }
  if (String(centers(applyAlg(base,frame)))!==String(centers(base))) return null;
  if (String(applyAlg(stickers,sequence))!==String(applyAlg(stickers,moves))) {
    throw Error('Changed move effect: '+sequence.join(' '));
  }
  return moves;
}

const familiar = new Set(["R U R' U'", "U R U' R'", "R' U' R U", "U' R' U R",
  "F R U R'", "R' F R F'", "F R' F' R", "L' U' L U", "L' U L U'",
  "R U R'", "R U' R'", "R U2 R'", "R' U R", "R' U' R", "R' U2 R",
  "R' D' R", "R' D R", "R D R'", "R D' R'", "F' U F", "F' U' F",
  "F R F'", "F R' F'", "L' U2 L", "L' U' L", "L' U L"]);

// Partition the formula into short chunks, rewarding familiar triggers.
function chunks(moves) {
  const best = [{value:0, groups:[]}];
  for (let i=1; i<=moves.length; i++) {
    for (let n=1; n<=Math.min(i,5); n++) {
      const tag = moves.slice(i-n,i).join(' ');
      const weight = familiar.has(tag)?n*1.1:[0,-2,-.55,.35,.55,.18][n];
      const value = best[i-n].value + weight;
      if (!best[i] || value>best[i].value) best[i] = {value, groups:[...best[i-n].groups,n]};
    }
  }
  return best.at(-1);
}

function rate(moves, id) {
  const faces = moves.map(face), {score} = moveMetrics(moves), {groups,value} = chunks(moves);
  const penalty = faces.reduce((s,f) => s+({U:0,R:0,Rw:.22,F:.46,M:.56,L:.64,Uw:.78,
    D:1.5,B:2.6,S:1.8,E:2.2}[f]??1.25),0);
  const links = new Set(moves.slice(1).map((m,i) => moves[i]+' '+m));
  const ease = penalty+new Set(faces).size*2+moves.length*.55+links.size*.42-value*.23+
    Math.max(0,moves.length-16)*1.6;
  return {id,moves,formula:moves.join(' '),score,ease,groups};
}

const order = (a,b) => a.score-b.score || a.ease-b.ease || a.moves.length-b.moves.length ||
  (a.formula<b.formula?-1:a.formula>b.formula?1:0);

// Enumerate all four fronts and both AUFs. Group by the *actual* eight
// corner coordinates. Edge permutation is intentionally absent from the key.
function collect(records) {
  const cases = new Map();
  for (const record of records) {
    const source = record.sourceRecords.find(s => s.source?.name==='SpeedCubeDB');
    if (!source || !codes.includes(source.caseId)) throw Error('Unexpected COLL source '+record.id);
    for (const y of yaws) {
      const seq = [...(y?[y]:[]), ...record.moves, ...invertAlg(y)];
      for (const expand of seq.some(m=>m.includes('w'))?[false,true]:[false]) {
        const body = fixedFrame(seq,expand);
        if (!body) continue;
        for (const before of aufs) for (const after of aufs) {
          const moves = before?[before]:[];
          for (const m of body) pushTurn(moves,m);
          pushTurn(moves,after);
          const start = applyAlg(base,invertAlg(moves));
          const key = signature(start);
          if (!cases.has(key)) cases.set(key,{code:source.caseId,variants:new Map()});
          const {code,variants} = cases.get(key);
          if (code!==source.caseId) throw Error('Conflicting COLL labels: '+code+' and '+source.caseId);
          const formula = moves.join(' ');
          if (!variants.has(formula)) variants.set(formula, rate(moves,record.id));
        }
      }
    }
  }
  return cases;
}

// Swapping neighbouring R and L turns or writing M as R Rw' does not
// constitute an additional strategy. Compare each run of parallel layers.
const runEffects = new Map();
function strategy({moves}) {
  const runs = [];
  for (const turn of moves) {
    const axis = ['RLM','UDE','FBS'].find(a => a.includes(turn[0]));
    if (runs.at(-1)?.axis!==axis) runs.push({axis,turns:[]});
    runs.at(-1).turns.push(turn);
  }
  return runs.map(({turns}) => {
    const key = turns.join(' ');
    if (!runEffects.has(key)) runEffects.set(key,String(applyAlg(stickers,turns)));
    return runEffects.get(key);
  }).join('|');
}

function select({variants}) {
  const all = [...variants.values()].sort(order);
  const distinct = new Set();
  const sorted = all.filter(v => {
    const key = strategy(v);
    if (distinct.has(key)) return false;
    distinct.add(key);
    return true;
  });
  if (sorted.length<3) return null;
  const [quick,...rest] = sorted;
  const [easy] = [...rest].sort((a,b) => a.ease-b.ease || order(a,b));
  const [balanced] = rest.filter(c => c!==easy).sort((a,b) =>
    a.score+.55*a.ease-(b.score+.55*b.ease) || order(a,b));
  const choices = [quick,balanced,easy];
  const [setup] = all.map(c => rate(invertAlg(c.moves),c.id)).sort(order);
  const start = applyAlg(base,setup.moves);
  for (const choice of choices) {
    const end = applyAlg(start,choice.moves);
    if (!isOLL(end) || !areCornersSolved(end) || String(centers(end))!==String(centers(base))) {
      throw Error('Invalid COLL formula '+choice.formula);
    }
  }
  const effort = easy.ease+balanced.ease*.7+quick.ease*.4;
  return {setup:setup.formula, choices, effort};
}

export function buildCollLessons(source=JSON.parse(readFileSync(new URL('../data/solver/algorithm-data.json',import.meta.url)))) {
  const records = source.records.filter(r => r.family==='COLL' && r.source?.name==='SpeedCubeDB');
  const catalog = compileCatalog({records},{setActive:false});
  const cases = collect(catalog.records);
  if (cases.size!==624) throw Error('Missing COLL positions: '+cases.size+'/624');
  return codes.map((code,i) => {
    const views = [...cases.values()].filter(c => c.code===code).map(select).filter(Boolean);
    const [best] = views.sort((a,b) => a.choices[0].score-b.choices[0].score ||
      a.effort-b.effort || order(a.choices[0],b.choices[0]));
    if (!best) throw Error('Incomplete COLL case '+code);
    const choices = best.choices.map(({id,formula,score,groups}) => ({id,formula,score,groups}));
    return {number:i+1,id:'COLL-CASE-'+(i+1),code,setup:best.setup,choices};
  });
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const list = buildCollLessons();
  writeFileSync(new URL('../data/lessons/coll.json',import.meta.url),'[\n'+list.map(l=>JSON.stringify(l)).join(',\n')+'\n]\n');
  console.log('Verified COLL lessons',list.length);
}

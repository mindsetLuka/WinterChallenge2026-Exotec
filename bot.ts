declare function readline(): string;

interface Pos { x: number; y: number }

const DIRS: Record<string, Pos> = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};
const DN = ['UP', 'DOWN', 'LEFT', 'RIGHT'];
const OPP: Record<string, string> = { UP: 'DOWN', DOWN: 'UP', LEFT: 'RIGHT', RIGHT: 'LEFT' };

const myId = parseInt(readline());
const W = parseInt(readline());
const H = parseInt(readline());
const walls: boolean[][] = [];
for (let y = 0; y < H; y++) {
  const r = readline();
  walls[y] = [];
  for (let x = 0; x < W; x++) walls[y][x] = r[x] === '#';
}
const BPP = parseInt(readline());
const myIds: number[] = [];
for (let i = 0; i < BPP; i++) myIds.push(parseInt(readline()));
const oppIds: number[] = [];
for (let i = 0; i < BPP; i++) oppIds.push(parseInt(readline()));

function sk(x: number, y: number): string { return `${x},${y}`; }
function inG(x: number, y: number): boolean { return x >= 0 && x < W && y >= 0 && y < H; }

function facing(b: Pos[]): string | null {
  if (b.length < 2) return null;
  const dx = b[0].x - b[1].x, dy = b[0].y - b[1].y;
  for (const n of DN) if (DIRS[n].x === dx && DIRS[n].y === dy) return n;
  return null;
}

let supGrid: Uint8Array;
let fallGrid: Int32Array;

function buildGrids(psSet: Set<string>): void {
  supGrid = new Uint8Array(W * H);
  fallGrid = new Int32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const ci = y * W + x;
      if (walls[y][x]) { fallGrid[ci] = -2; continue; }

      if ((y + 1 < H && walls[y + 1][x])
        || (y + 1 < H && psSet.has(sk(x, y + 1)))
        || psSet.has(sk(x, y))) {
        supGrid[ci] = 1;
      }

      let fy = y;
      while (fy + 1 < H && !walls[fy + 1][x] && !psSet.has(sk(x, fy + 1))) fy++;
      fallGrid[ci] = (fy + 1 >= H) ? -1 : fy;
    }
  }
}

function gravDM(sources: Pos[], maxAir: number): Int32Array {
  const sz = W * H;
  const MA1 = maxAir + 1;
  const dist = new Int32Array(sz * MA1).fill(-1);
  const result = new Int32Array(sz).fill(-1);
  const q: number[] = [];

  for (const p of sources) {
    if (!inG(p.x, p.y) || walls[p.y][p.x]) continue;
    const ci = p.y * W + p.x;
    const air = supGrid[ci] ? 0 : 1;
    if (air > maxAir) continue;
    const si = air * sz + ci;
    if (dist[si] !== -1) continue;
    dist[si] = 0;
    if (result[ci] === -1) result[ci] = 0;
    q.push(si);
  }

  let qi = 0;
  while (qi < q.length) {
    const state = q[qi++];
    const ci = state % sz;
    const air = (state - ci) / sz;
    const cx = ci % W, cy = (ci - cx) / W;
    const nd = dist[state] + 1;

    for (const n of DN) {
      const nx = cx + DIRS[n].x, ny = cy + DIRS[n].y;
      if (!inG(nx, ny) || walls[ny][nx]) continue;

      let nci = ny * W + nx;
      let newAir: number;

      if (supGrid[nci]) {
        newAir = 0;
      } else if (air + 1 <= maxAir) {
        newAir = air + 1;
      } else {
        const landed = fallGrid[nci];
        if (landed < 0) continue;
        nci = landed * W + nx;
        newAir = 0;
      }

      const nsi = newAir * sz + nci;
      if (dist[nsi] !== -1) continue;
      dist[nsi] = nd;
      if (result[nci] === -1) result[nci] = nd;
      q.push(nsi);
    }
  }

  return result;
}

function gd(x: number, y: number, dm: Int32Array): number {
  return inG(x, y) ? dm[y * W + x] : -1;
}

interface FallResult { ok: boolean; body: Pos[]; fd: number }

function simFall(body: Pos[], ps: Set<string>, sup: Set<string>): FallResult {
  for (let fd = 0; fd <= H + 2; fd++) {
    let supported = false, allOut = true;
    for (let i = 0; i < body.length; i++) {
      const py = body[i].y + fd;
      if (py < H + 1) allOut = false;
      const bx = body[i].x, by = py + 1;
      if (inG(bx, by)) {
        if (walls[by][bx]) { supported = true; break; }
        const k = sk(bx, by);
        if (ps.has(k) || sup.has(k)) { supported = true; break; }
      }
    }
    if (supported) {
      return { ok: true, body: fd === 0 ? body : body.map(p => ({ x: p.x, y: p.y + fd })), fd };
    }
    if (allOut) return { ok: false, body, fd };
  }
  return { ok: false, body, fd: H + 3 };
}

function bodyHas(b: Pos[], key: string): boolean {
  for (const p of b) if (sk(p.x, p.y) === key) return true;
  return false;
}

function moveBody(b: Pos[], nx: number, ny: number, eat: boolean): Pos[] {
  const r: Pos[] = [{ x: nx, y: ny }];
  const len = eat ? b.length : b.length - 1;
  for (let i = 0; i < len; i++) r.push(b[i]);
  return r;
}

let evPS: Set<string>;
let evOB: Set<string>;
let evDM: Int32Array;

const MAX_DEPTH = 3;
const DISCOUNT = 0.55;

function evaluate(body: Pos[], dir: string, depth: number): number {
  const f = facing(body);
  if (f && dir === OPP[f]) return -Infinity;

  const head = body[0];
  const d = DIRS[dir];
  const nx = head.x + d.x, ny = head.y + d.y;
  const nk = sk(nx, ny);

  if (!inG(nx, ny)) {
    const nb = moveBody(body, nx, ny, false);
    const g = simFall(nb, evPS, evOB);
    if (!g.ok) return -90000;
    let s = -300 - g.fd * 15;
    if (depth < MAX_DEPTH) {
      let best = -Infinity;
      for (const d2 of DN) {
        const v = evaluate(g.body, d2, depth + 1);
        if (v > best) best = v;
      }
      if (best > -Infinity) s += best * DISCOUNT;
    }
    return s;
  }

  if (walls[ny][nx]) return body.length <= 3 ? -100000 : -50000;

  const eat = evPS.has(nk);
  const tailKey = sk(body[body.length - 1].x, body[body.length - 1].y);
  const selfHit = eat ? bodyHas(body, nk) : (bodyHas(body, nk) && nk !== tailKey);
  const oppHit = evOB.has(nk);

  if (selfHit || oppHit) {
    if (eat) return (body.length + 1) <= 3 ? -100000 : -500;
    return body.length <= 3 ? -100000 : -50000;
  }

  const nb = moveBody(body, nx, ny, eat);
  let ate: string | null = null;
  if (eat) { ate = nk; evPS.delete(ate); }

  const g = simFall(nb, evPS, evOB);
  if (!g.ok) {
    if (ate) evPS.add(ate);
    return -90000;
  }

  let s = 0;
  if (eat) s += 3000;
  s -= g.fd * 15;

  const gh = g.body[0];
  const dd = gd(gh.x, gh.y, evDM);
  if (dd >= 0) s -= dd * 10;
  else if (evPS.size > 0) s -= 1000;

  if (depth < MAX_DEPTH) {
    let best = -Infinity;
    for (const d2 of DN) {
      const v = evaluate(g.body, d2, depth + 1);
      if (v > best) best = v;
    }
    if (best > -Infinity) s += best * DISCOUNT;
  } else {
    let mob = 0;
    for (const d2 of DN) {
      if (d2 === OPP[dir]) continue;
      const mx = gh.x + DIRS[d2].x, my = gh.y + DIRS[d2].y;
      if (inG(mx, my) && !walls[my][mx] && !bodyHas(g.body, sk(mx, my)) && !evOB.has(sk(mx, my))) mob++;
    }
    s += mob * 10;
    if (mob === 0) s -= 500;
  }

  if (ate) evPS.add(ate);
  return s;
}

while (true) {
  const psc = parseInt(readline());
  const psList: Pos[] = [];
  const psSet = new Set<string>();
  for (let i = 0; i < psc; i++) {
    const [sx, sy] = readline().split(' ');
    const p = { x: parseInt(sx), y: parseInt(sy) };
    psList.push(p);
    psSet.add(sk(p.x, p.y));
  }

  const sc = parseInt(readline());
  const snakes = new Map<number, Pos[]>();
  for (let i = 0; i < sc; i++) {
    const parts = readline().split(' ');
    const id = parseInt(parts[0]);
    const body = parts[1].split(':').map(seg => {
      const [a, b] = seg.split(',');
      return { x: parseInt(a), y: parseInt(b) };
    });
    snakes.set(id, body);
  }

  buildGrids(psSet);

  const oppHeads: Pos[] = [];
  let maxOppLen = 3;
  for (const oid of oppIds) {
    const ob = snakes.get(oid);
    if (ob) {
      oppHeads.push(ob[0]);
      if (ob.length > maxOppLen) maxOppLen = ob.length;
    }
  }
  const oppDM = oppHeads.length > 0 ? gravDM(oppHeads, maxOppLen) : new Int32Array(W * H).fill(9999);

  const globalDM = gravDM(psList, 6);

  const cmds: string[] = [];
  const claimed = new Set<string>();
  const moved = new Map<number, Pos[]>();

  const alive = myIds.filter(id => snakes.has(id));
  alive.sort((a, b) => {
    const ha = snakes.get(a)![0], hb = snakes.get(b)![0];
    const da = gd(ha.x, ha.y, globalDM), db = gd(hb.x, hb.y, globalDM);
    return (da < 0 ? 99999 : da) - (db < 0 ? 99999 : db);
  });

  for (const sid of alive) {
    const body = snakes.get(sid)!;
    const head = body[0];
    const face = facing(body);

    const ob = new Set<string>();
    for (const [oid, obody] of snakes) {
      if (oid === sid) continue;
      const actual = moved.get(oid) || obody;

      let willEat = false;
      const isOpp = oppIds.indexOf(oid) !== -1;
      if (isOpp) {
        const oh = actual[0];
        for (const dd of DN) {
          if (psSet.has(sk(oh.x + DIRS[dd].x, oh.y + DIRS[dd].y))) {
            willEat = true; break;
          }
        }
      }

      for (let i = 0; i < actual.length; i++) {
        if (i === actual.length - 1 && !willEat && isOpp) continue;
        ob.add(sk(actual[i].x, actual[i].y));
      }
    }

    const maxAir = Math.max(body.length - 1, 3);
    const myDM = gravDM([head], maxAir);
    const unclaimed = psList.filter(p => !claimed.has(sk(p.x, p.y)));
    const priority = unclaimed.filter(p => {
      const myD = myDM[p.y * W + p.x];
      const oppD = oppDM[p.y * W + p.x];
      return myD >= 0 && (oppD < 0 || oppD >= 9999 || myD <= oppD + 2);
    });
    const dmSource = priority.length > 0 ? priority : unclaimed.length > 0 ? unclaimed : psList;
    const dm = gravDM(dmSource, maxAir);

    evPS = psSet;
    evOB = ob;
    evDM = dm;

    let bestDir = '', bestScore = -Infinity;

    for (const dir of DN) {
      if (face && dir === OPP[face]) continue;

      let score = evaluate(body, dir, 0);

      const dd = DIRS[dir];
      const nx = head.x + dd.x, ny = head.y + dd.y;
      if (inG(nx, ny) && !psSet.has(sk(nx, ny))) {
        for (const oid of oppIds) {
          const oBody = snakes.get(oid);
          if (!oBody) continue;
          const oh = oBody[0];
          for (const od of DN) {
            if (oh.x + DIRS[od].x === nx && oh.y + DIRS[od].y === ny) {
              score -= 60;
              break;
            }
          }
        }
      }

      if (score > bestScore) { bestScore = score; bestDir = dir; }
    }

    if (bestDir) {
      cmds.push(`${sid} ${bestDir}`);
      const dd = DIRS[bestDir];
      const nx = head.x + dd.x, ny = head.y + dd.y;
      const tk = sk(nx, ny);

      if (psSet.has(tk)) claimed.add(tk);

      const eat = inG(nx, ny) && psSet.has(tk);
      const nb = moveBody(body, nx, ny, eat);
      const localPs = new Set(psSet);
      if (eat) localPs.delete(tk);
      const g = simFall(nb, localPs, ob);
      if (g.ok) moved.set(sid, g.body);
    }
  }

  console.log(cmds.length > 0 ? cmds.join(';') : 'WAIT');
}

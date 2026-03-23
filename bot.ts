declare function readline(): string;

interface Pos {
  x: number;
  y: number;
}

const DIR_OFFSETS: Record<string, Pos> = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

const DIR_NAMES = ['UP', 'DOWN', 'LEFT', 'RIGHT'];

const OPPOSITE: Record<string, string> = {
  UP: 'DOWN',
  DOWN: 'UP',
  LEFT: 'RIGHT',
  RIGHT: 'LEFT',
};

const myId = parseInt(readline());
const W = parseInt(readline());
const H = parseInt(readline());

const walls: boolean[][] = [];
for (let y = 0; y < H; y++) {
  const row = readline();
  walls[y] = [];
  for (let x = 0; x < W; x++) {
    walls[y][x] = row[x] === '#';
  }
}

const botsPerPlayer = parseInt(readline());
const myIds: number[] = [];
for (let i = 0; i < botsPerPlayer; i++) myIds.push(parseInt(readline()));
const oppIds: number[] = [];
for (let i = 0; i < botsPerPlayer; i++) oppIds.push(parseInt(readline()));

function sk(x: number, y: number): string {
  return `${x},${y}`;
}

function inGrid(x: number, y: number): boolean {
  return x >= 0 && x < W && y >= 0 && y < H;
}

function getFacing(body: Pos[]): string | null {
  if (body.length < 2) return null;
  const dx = body[0].x - body[1].x;
  const dy = body[0].y - body[1].y;
  for (const name of DIR_NAMES) {
    if (DIR_OFFSETS[name].x === dx && DIR_OFFSETS[name].y === dy) return name;
  }
  return null;
}

function buildDistMap(psList: Pos[]): Int32Array {
  const dist = new Int32Array(W * H).fill(-1);
  const qx: Int16Array = new Int16Array(W * H);
  const qy: Int16Array = new Int16Array(W * H);
  let qHead = 0;
  let qTail = 0;

  for (const ps of psList) {
    dist[ps.y * W + ps.x] = 0;
    qx[qTail] = ps.x;
    qy[qTail] = ps.y;
    qTail++;
  }

  while (qHead < qTail) {
    const cx = qx[qHead];
    const cy = qy[qHead];
    qHead++;
    const nd = dist[cy * W + cx] + 1;

    for (const name of DIR_NAMES) {
      const d = DIR_OFFSETS[name];
      const nx = cx + d.x;
      const ny = cy + d.y;
      if (!inGrid(nx, ny) || walls[ny][nx]) continue;
      const idx = ny * W + nx;
      if (dist[idx] !== -1) continue;
      dist[idx] = nd;
      qx[qTail] = nx;
      qy[qTail] = ny;
      qTail++;
    }
  }

  return dist;
}

function getDist(x: number, y: number, dm: Int32Array): number {
  if (!inGrid(x, y)) return -1;
  return dm[y * W + x];
}

function isBodySupported(
  body: Pos[],
  psSet: Set<string>,
  supportSet: Set<string>
): boolean {
  for (const p of body) {
    const bx = p.x;
    const by = p.y + 1;
    if (inGrid(bx, by)) {
      if (walls[by][bx]) return true;
      const bk = sk(bx, by);
      if (psSet.has(bk) || supportSet.has(bk)) return true;
    }
  }
  return false;
}

function simulateFall(
  body: Pos[],
  psSet: Set<string>,
  supportSet: Set<string>
): { alive: boolean; body: Pos[]; fallDist: number } {
  let cur = body;
  let fallDist = 0;
  const maxFall = H + 5;

  while (!isBodySupported(cur, psSet, supportSet)) {
    cur = cur.map(p => ({ x: p.x, y: p.y + 1 }));
    fallDist++;
    if (cur.every(p => p.y >= H + 1) || fallDist > maxFall) {
      return { alive: false, body: cur, fallDist };
    }
  }

  return { alive: true, body: cur, fallDist };
}

while (true) {
  const psCount = parseInt(readline());
  const psList: Pos[] = [];
  const psSet = new Set<string>();

  for (let i = 0; i < psCount; i++) {
    const [sx, sy] = readline().split(' ');
    const p: Pos = { x: parseInt(sx), y: parseInt(sy) };
    psList.push(p);
    psSet.add(sk(p.x, p.y));
  }

  const snakeCount = parseInt(readline());
  const snakes = new Map<number, Pos[]>();
  const allBodySet = new Set<string>();

  for (let i = 0; i < snakeCount; i++) {
    const parts = readline().split(' ');
    const id = parseInt(parts[0]);
    const body = parts[1].split(':').map(s => {
      const [a, b] = s.split(',');
      return { x: parseInt(a), y: parseInt(b) };
    });
    snakes.set(id, body);
    for (const p of body) allBodySet.add(sk(p.x, p.y));
  }

  const dm = buildDistMap(psList);
  const commands: string[] = [];
  const claimedPS = new Set<string>();

  const myAlive = myIds.filter(id => snakes.has(id));
  myAlive.sort((a, b) => {
    const ha = snakes.get(a)![0];
    const hb = snakes.get(b)![0];
    const da = getDist(ha.x, ha.y, dm);
    const db = getDist(hb.x, hb.y, dm);
    return (da < 0 ? 99999 : da) - (db < 0 ? 99999 : db);
  });

  for (const sid of myAlive) {
    const body = snakes.get(sid)!;
    const head = body[0];
    const face = getFacing(body);
    const tailKey = sk(body[body.length - 1].x, body[body.length - 1].y);

    const otherBodySet = new Set<string>();
    for (const [oid, obody] of snakes) {
      if (oid === sid) continue;
      for (const p of obody) otherBodySet.add(sk(p.x, p.y));
    }

    const selfBodySet = new Set<string>();
    for (const p of body) selfBodySet.add(sk(p.x, p.y));

    let bestDir = '';
    let bestScore = -Infinity;

    for (const dirName of DIR_NAMES) {
      if (face && dirName === OPPOSITE[face]) continue;

      const d = DIR_OFFSETS[dirName];
      const nx = head.x + d.x;
      const ny = head.y + d.y;
      let score = 0;

      if (!inGrid(nx, ny)) {
        const newBody: Pos[] = [{ x: nx, y: ny }];
        for (let i = 0; i < body.length - 1; i++) newBody.push(body[i]);
        const grav = simulateFall(newBody, psSet, otherBodySet);
        if (!grav.alive) {
          score = -90000;
        } else {
          score = -200;
          score -= grav.fallDist * 10;
          const gh = grav.body[0];
          const dd = getDist(gh.x, gh.y, dm);
          if (dd >= 0) score += Math.max(0, 200 - dd * 5);
        }
        if (score > bestScore) { bestScore = score; bestDir = dirName; }
        continue;
      }

      if (walls[ny][nx]) {
        score = body.length <= 3 ? -100000 : -50000;
        if (score > bestScore) { bestScore = score; bestDir = dirName; }
        continue;
      }

      const nk = sk(nx, ny);
      const eating = psSet.has(nk);
      const selfHit = eating
        ? selfBodySet.has(nk)
        : (selfBodySet.has(nk) && nk !== tailKey);
      const oppHit = otherBodySet.has(nk);

      if (selfHit || oppHit) {
        score = body.length <= 3 ? -100000 : -50000;
        if (!selfHit && oppHit) {
          for (const oid of oppIds) {
            const ob = snakes.get(oid);
            if (ob && sk(ob[ob.length - 1].x, ob[ob.length - 1].y) === nk) {
              score += 30000;
              break;
            }
          }
        }
        if (score > bestScore) { bestScore = score; bestDir = dirName; }
        continue;
      }

      const newBody: Pos[] = [{ x: nx, y: ny }];
      if (eating) {
        for (const p of body) newBody.push(p);
      } else {
        for (let i = 0; i < body.length - 1; i++) newBody.push(body[i]);
      }

      const newPsSet = new Set(psSet);
      if (eating) newPsSet.delete(nk);

      const grav = simulateFall(newBody, newPsSet, otherBodySet);
      if (!grav.alive) {
        score = -90000;
        if (score > bestScore) { bestScore = score; bestDir = dirName; }
        continue;
      }

      if (eating) {
        score += 1000;
        if (claimedPS.has(nk)) score -= 200;
      }

      score -= grav.fallDist * 10;

      const gh = grav.body[0];
      const dd = getDist(gh.x, gh.y, dm);
      if (dd >= 0) {
        score += Math.max(0, 200 - dd * 5);
      }

      const nbKeys = new Set(newBody.map(p => sk(p.x, p.y)));
      let mobility = 0;
      for (const d2 of DIR_NAMES) {
        if (d2 === OPPOSITE[dirName]) continue;
        const mx = gh.x + DIR_OFFSETS[d2].x;
        const my = gh.y + DIR_OFFSETS[d2].y;
        if (inGrid(mx, my) && !walls[my][mx]) {
          if (!nbKeys.has(sk(mx, my)) && !otherBodySet.has(sk(mx, my))) {
            mobility++;
          }
        }
      }
      score += mobility * 8;

      for (const oid of oppIds) {
        const ob = snakes.get(oid);
        if (!ob) continue;
        const oh = ob[0];
        for (const od of DIR_NAMES) {
          if (oh.x + DIR_OFFSETS[od].x === nx && oh.y + DIR_OFFSETS[od].y === ny) {
            score -= 40;
            break;
          }
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestDir = dirName;
      }
    }

    if (bestDir) {
      commands.push(`${sid} ${bestDir}`);
      const dd = DIR_OFFSETS[bestDir];
      const tk = sk(head.x + dd.x, head.y + dd.y);
      if (psSet.has(tk)) claimedPS.add(tk);
    }
  }

  console.log(commands.length > 0 ? commands.join(';') : 'WAIT');
}

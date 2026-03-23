import sys
from collections import deque


def log(*args):
    print(*args, file=sys.stderr, flush=True)


my_id = int(input())
W = int(input())
H = int(input())

walls = set()
wall_flat = bytearray(W * H)
for y in range(H):
    row = input()
    for x in range(W):
        if row[x] == '#':
            walls.add((x, y))
            wall_flat[x * H + y] = 1

nbots = int(input())
my_ids = [int(input()) for _ in range(nbots)]
opp_ids = [int(input()) for _ in range(nbots)]

DX = (0, 0, -1, 1)
DY = (-1, 1, 0, 0)
DN = ('UP', 'DOWN', 'LEFT', 'RIGHT')
OPPOSITE = {
    (0, -1): (0, 1), (0, 1): (0, -1),
    (-1, 0): (1, 0), (1, 0): (-1, 0),
    (0, 0): (0, 0)
}
HP1 = H + 1


def get_facing(body):
    if len(body) < 2:
        return (0, -1)
    return (body[0][0] - body[1][0], body[0][1] - body[1][1])


def do_bfs(sx, sy, solid, max_air, max_d=80):
    """Gravity-aware BFS from (sx, sy).

    Air budget models the snake body providing support: the snake can walk
    up to max_air steps over unsupported cells before gravity pulls it down.

    Returns (dist, fdist):
      dist[x*H+y]       — min turns to reach cell (x, y)
      fdist[(x*H+y)*4+d] — min turns to reach (x, y) when the first step was direction d
    """
    MA = max_air + 1
    HH = H + 1
    size = W * H
    INF = max_d + 1

    dist = [INF] * size
    fdist = [INF] * (size * 4)

    sol = bytearray(W * HP1)
    for x in range(W):
        sol[x * HP1 + H] = 1
    for cx, cy in solid:
        if 0 <= cx < W and 0 <= cy <= H:
            sol[cx * HP1 + cy] = 1

    vis_size = W * HH * MA
    vis = bytearray(vis_size)

    si = sx * HH * MA + (sy + 1) * MA
    vis[si] = 1
    dist[sx * H + sy] = 0

    q = deque()
    q.append((sx, sy, 0, 0, -1))

    while q:
        x, y, air, d, fd = q.popleft()
        if d >= max_d:
            continue
        nd = d + 1

        for i in range(4):
            nx = x + DX[i]
            ny = y + DY[i]

            if nx < 0 or nx >= W or ny < -1 or ny >= H:
                continue
            if ny >= 0 and wall_flat[nx * H + ny]:
                continue

            by = ny + 1
            if by < 0:
                sup = False
            elif by >= H:
                sup = True
            else:
                sup = bool(sol[nx * HP1 + by])

            if sup:
                na, fx, fy = 0, nx, ny
            elif air < max_air:
                na, fx, fy = air + 1, nx, ny
            else:
                fy = max(ny, 0)
                while fy + 1 < H and not sol[nx * HP1 + fy + 1]:
                    fy += 1
                if fy >= H:
                    continue
                if fy >= 0 and wall_flat[nx * H + fy]:
                    continue
                fx, na = nx, 0

            if fy < -1 or fy >= H or fx < 0 or fx >= W:
                continue

            nfd = fd if fd >= 0 else i
            vidx = fx * HH * MA + (fy + 1) * MA + na
            if vidx < 0 or vidx >= vis_size or vis[vidx]:
                continue
            vis[vidx] = 1

            if 0 <= fy < H:
                fci = fx * H + fy
                if nd < dist[fci]:
                    dist[fci] = nd
                ffi = fci * 4 + nfd
                if nd < fdist[ffi]:
                    fdist[ffi] = nd

            q.append((fx, fy, na, nd, nfd))

    return dist, fdist


while True:
    n = int(input())
    apples = []
    aset = set()
    for _ in range(n):
        x, y = map(int, input().split())
        apples.append((x, y))
        aset.add((x, y))

    sc = int(input())
    bots = {}
    for _ in range(sc):
        parts = input().split()
        bid = int(parts[0])
        body = []
        for seg in parts[1].split(':'):
            cx, cy = seg.split(',')
            body.append((int(cx), int(cy)))
        bots[bid] = body

    base = walls | aset

    my_res = {}
    for bid in my_ids:
        if bid not in bots:
            continue
        body = bots[bid]
        hx, hy = body[0]
        ma = max(min(len(body) - 1, 5), 2)

        solid = set(base)
        for bid2, b2 in bots.items():
            if bid2 != bid:
                solid.update(b2)

        my_res[bid] = do_bfs(hx, hy, solid, ma)

    MAX_D = 81
    pairs = []
    for bid in my_ids:
        if bid not in my_res:
            continue
        darr, _ = my_res[bid]
        for apple in apples:
            aci = apple[0] * H + apple[1]
            ad = darr[aci]
            if ad >= MAX_D:
                ad = 999
            omd = 999
            for oid in opp_ids:
                if oid in bots:
                    oh = bots[oid][0]
                    md = abs(oh[0] - apple[0]) + abs(oh[1] - apple[1])
                    omd = min(omd, md)
            pairs.append((ad, -(omd - ad), bid, apple))

    pairs.sort()
    asgn = {}
    used_s = set()
    used_a = set()
    alive = sum(1 for b in my_ids if b in bots)

    for ad, _, bid, apple in pairs:
        if bid in used_s:
            continue
        if apple in used_a and len(aset) - len(used_a) >= alive - len(used_s):
            continue
        asgn[bid] = apple
        used_s.add(bid)
        used_a.add(apple)

    for bid in my_ids:
        if bid not in bots or bid in asgn:
            continue
        if bid in my_res:
            darr, _ = my_res[bid]
            ba, bd = None, 9999
            for a in apples:
                aci = a[0] * H + a[1]
                ad = darr[aci]
                if ad < bd:
                    bd, ba = ad, a
            if ba:
                asgn[bid] = ba

    cmds = []
    for bid in my_ids:
        if bid not in bots:
            continue
        body = bots[bid]
        hx, hy = body[0]
        fc = get_facing(body)
        opp = OPPOSITE[fc]
        body_full = set(body)
        body_no_tail = set(body[:-1])

        target = asgn.get(bid)
        chosen = None

        if target and bid in my_res:
            _, fdarr = my_res[bid]
            tci = target[0] * H + target[1]

            opts = sorted(range(4), key=lambda i: fdarr[tci * 4 + i])
            for fidx in opts:
                if fdarr[tci * 4 + fidx] >= MAX_D:
                    break
                dx, dy = DX[fidx], DY[fidx]
                if (dx, dy) == opp:
                    continue
                nx, ny = hx + dx, hy + dy
                if ny == -1 and 0 <= nx < W:
                    chosen = DN[fidx]
                    break
                if not (0 <= nx < W and 0 <= ny < H):
                    continue
                if wall_flat[nx * H + ny]:
                    continue
                eat = (nx, ny) in aset
                bc = body_full if eat else body_no_tail
                if (nx, ny) in bc:
                    continue
                chosen = DN[fidx]
                break

        if not chosen:
            best_sc = 9999
            for i in range(4):
                dx, dy = DX[i], DY[i]
                if (dx, dy) == opp:
                    continue
                nx, ny = hx + dx, hy + dy
                if not (0 <= nx < W and 0 <= ny < H):
                    continue
                if wall_flat[nx * H + ny]:
                    continue
                eat = (nx, ny) in aset
                bc = body_full if eat else body_no_tail
                if (nx, ny) in bc:
                    continue
                if apples:
                    md = min(abs(nx - a[0]) + abs(ny - a[1]) for a in apples)
                else:
                    md = 0
                if md < best_sc:
                    best_sc = md
                    chosen = DN[i]

        if not chosen:
            for i in range(4):
                if (DX[i], DY[i]) != opp:
                    nx, ny = hx + DX[i], hy + DY[i]
                    if 0 <= nx < W and 0 <= ny < H and not wall_flat[nx * H + ny]:
                        chosen = DN[i]
                        break

        if not chosen:
            for i in range(4):
                if (DX[i], DY[i]) != opp:
                    chosen = DN[i]
                    break

        if not chosen:
            chosen = 'UP'

        cmds.append(f"{bid} {chosen}")

    print(";".join(cmds) if cmds else "WAIT", flush=True)

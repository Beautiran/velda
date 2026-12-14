'use strict';
// Velda - dungeon generator. Pure functions, no DOM, so it can be tested in Node.
// Cell values: 0 floor, 1 wall, 2 torch wall, 3 exit door, 4 stairs up (start).

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];   // N E S W

function generateLevel(level, seed, levelDef) {
    const r = mulberry32(seed);
    const n = 15 + 2 * level;                       // 17 .. 31, always odd
    const grid = Array.from({ length: n }, () => new Array(n).fill(1));

    // maze by depth-first carving on odd cells
    const stack = [[1, 1]];
    grid[1][1] = 0;
    while (stack.length) {
        const [x, y] = stack[stack.length - 1];
        const order = [0, 1, 2, 3].sort(() => r() - 0.5);
        let moved = false;
        for (const d of order) {
            const nx = x + DIRS[d][0] * 2, ny = y + DIRS[d][1] * 2;
            if (nx < 1 || ny < 1 || nx > n - 2 || ny > n - 2 || grid[ny][nx] === 0) continue;
            grid[y + DIRS[d][1]][x + DIRS[d][0]] = 0;
            grid[ny][nx] = 0;
            stack.push([nx, ny]);
            moved = true;
            break;
        }
        if (!moved) stack.pop();
    }
    // a few rooms
    for (let i = 0; i < 2 + level; i++) {
        const w = 1 + 2 * ri(r, 1, 2), h = 1 + 2 * ri(r, 1, 2);
        const x = 1 + 2 * ri(r, 0, Math.floor((n - 2 - w) / 2)), y = 1 + 2 * ri(r, 0, Math.floor((n - 2 - h) / 2));
        for (let yy = y; yy < y + h && yy < n - 1; yy++) for (let xx = x; xx < x + w && xx < n - 1; xx++) grid[yy][xx] = 0;
    }
    // a few loops
    for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
        if (grid[y][x] !== 1) continue;
        const h = grid[y][x - 1] === 0 && grid[y][x + 1] === 0 && grid[y - 1][x] === 1 && grid[y + 1][x] === 1;
        const v = grid[y - 1][x] === 0 && grid[y + 1][x] === 0 && grid[y][x - 1] === 1 && grid[y][x + 1] === 1;
        if ((h || v) && r() < 0.07) grid[y][x] = 0;
    }

    const floorNeighbors = (x, y) => DIRS.filter(([dx, dy]) => grid[y + dy] && grid[y + dy][x + dx] === 0).length;

    // distances from the start
    const dist = Array.from({ length: n }, () => new Array(n).fill(-1));
    const q = [[1, 1]];
    dist[1][1] = 0;
    let maxD = 0;
    for (let qi = 0; qi < q.length; qi++) {
        const [x, y] = q[qi];
        for (const [dx, dy] of DIRS) {
            const nx = x + dx, ny = y + dy;
            if (grid[ny][nx] === 0 && dist[ny][nx] < 0) {
                dist[ny][nx] = dist[y][x] + 1;
                maxD = Math.max(maxD, dist[ny][nx]);
                q.push([nx, ny]);
            }
        }
    }
    const cells = q.map(([x, y]) => ({ x, y, d: dist[y][x] }));

    // start: stairs up behind the party
    const startDir = grid[1][2] === 0 ? 1 : 2;
    grid[1][0] = 4;
    const start = { x: 1, y: 1, dir: startDir };

    // boss: always in the far quarter of the level
    let far = cells.filter((c) => c.d >= maxD * 0.72);
    if (!far.length) far = cells.filter((c) => c.d >= maxD * 0.5);
    const bossCell = pick(r, far);

    // exit door: at a dead end fairly near the start, so the player must walk back with the key
    let deadEnds = cells.filter((c) => c.d > 3 && floorNeighbors(c.x, c.y) === 1 &&
                                       Math.hypot(c.x - bossCell.x, c.y - bossCell.y) > 4);
    let exitPool = deadEnds.filter((c) => c.d >= maxD * 0.15 && c.d <= maxD * 0.5);
    if (!exitPool.length) exitPool = deadEnds.length ? deadEnds : cells.filter((c) => c.d > 3 && c.d < maxD * 0.5);
    // the door needs a wall next to its cell (inside a room there may be none); very rarely that empties the pool
    const hasWall = (c) => DIRS.some(([dx, dy]) => grid[c.y + dy][c.x + dx] === 1);
    exitPool = exitPool.filter(hasWall);
    if (!exitPool.length) exitPool = cells.filter((c) => c.d > 3 && hasWall(c));
    const exitCell = pick(r, exitPool);
    const walls = DIRS.map(([dx, dy], d) => ({ x: exitCell.x + dx, y: exitCell.y + dy, d }))
                      .filter((w) => grid[w.y][w.x] === 1 && w.x >= 0 && w.y >= 0 && w.x < n && w.y < n);
    const door = pick(r, walls);
    grid[door.y][door.x] = 3;

    // torches on some walls that touch a floor
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        if (grid[y][x] === 1 && DIRS.some(([dx, dy]) => grid[y + dy] && grid[y + dy][x + dx] === 0) && r() < 0.09) grid[y][x] = 2;
    }

    // chests: dead ends first
    const used = new Set([`1,1`, `${bossCell.x},${bossCell.y}`, `${exitCell.x},${exitCell.y}`]);
    const key = (c) => `${c.x},${c.y}`;
    const chestWanted = 2 + Math.ceil(level / 2);
    const chests = [];
    const pool = cells.filter((c) => c.d > 3 && floorNeighbors(c.x, c.y) === 1 && !used.has(key(c))).sort(() => r() - 0.5);
    const rest = cells.filter((c) => c.d > 4 && !used.has(key(c))).sort(() => r() - 0.5);
    for (const c of pool.concat(rest)) {
        if (chests.length >= chestWanted) break;
        if (used.has(key(c))) continue;
        used.add(key(c));
        chests.push({ id: 'c' + chests.length, x: c.x, y: c.y });
    }

    // monsters
    const enemies = [];
    enemies.push({ id: 'boss', type: levelDef.boss, x: bossCell.x, y: bossCell.y, boss: true });
    const bossGuards = DIRS.map(([dx, dy]) => ({ x: bossCell.x + dx, y: bossCell.y + dy })).filter((c) => grid[c.y][c.x] === 0);
    for (const g of bossGuards.slice(0, 2)) {
        used.add(key(g));
        enemies.push({ id: 'e' + enemies.length, type: pick(r, levelDef.enemies), x: g.x, y: g.y });
    }
    const wanted = 5 + level * 2;
    const spots = cells.filter((c) => c.d >= 5 && !used.has(key(c))).sort(() => r() - 0.5);
    for (const c of spots) {
        if (enemies.length >= wanted + 3) break;
        if (enemies.some((e) => Math.abs(e.x - c.x) + Math.abs(e.y - c.y) < 3)) continue;
        used.add(key(c));
        enemies.push({ id: 'e' + enemies.length, type: pick(r, levelDef.enemies), x: c.x, y: c.y });
    }

    return { n, grid, start, boss: bossCell, exit: { cx: exitCell.x, cy: exitCell.y, dx: door.x, dy: door.y }, chests, enemies, dist, maxD };
}

if (typeof module !== 'undefined') module.exports = { generateLevel, DIRS };

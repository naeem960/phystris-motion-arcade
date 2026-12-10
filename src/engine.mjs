export const shapes = [
  [[0,1],[1,1],[2,1],[3,1]], [[0,0],[1,0],[0,1],[1,1]],
  [[1,0],[0,1],[1,1],[2,1]], [[1,0],[2,0],[0,1],[1,1]],
  [[0,0],[1,0],[1,1],[2,1]], [[0,0],[0,1],[1,1],[2,1]],
  [[2,0],[0,1],[1,1],[2,1]]
];
export const modes = {
  classic: { name: 'Classic Motion', detail: 'Find your rhythm as gravity builds.', pace: 900 },
  chill: { name: 'Chill', detail: 'Slower drops and seated-friendly controls.', pace: 1550 },
  sprint: { name: 'Sprint', detail: 'Clear 20 lines against the clock.', pace: 950, goal: 20 },
  survival: { name: 'Survival', detail: 'New obstacles rise every 5 pieces.', pace: 740 },
  daily: { name: 'Daily Challenge', detail: 'One shared seed each day. Clear 12 lines.', pace: 850, goal: 12 },
  practice: { name: 'Practice', detail: 'Learn the controls without automatic gravity.', pace: Infinity },
  workout: { name: 'Workout', detail: 'Earn bonuses by mixing movements and line clears.', pace: 1100 }
};
export const dayKey = () => new Date().toISOString().slice(0, 10);
export function hash(value) {
  let seed = 2166136261;
  for (const char of value) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  return seed >>> 0;
}

export class Game {
  constructor({ mode = 'classic', seed = Date.now(), width = 10, height = 20 } = {}) {
    Object.assign(this, { mode, width, height, board: Array.from({length: height}, () => Array(width).fill(0)),
      seed: seed >>> 0 || 1, score: 0, lines: 0, level: 1, combo: -1, placed: 0, elapsed: 0,
      fall: 0, grounded: 0, resets: 0, held: null, usedHold: false, state: 'playing', queue: [], cleared: [], activity: 0, totalMotion: 0 });
    this.fill();
    this.spawn();
  }
  random(max) {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(this.seed / 4294967296 * max);
  }
  fill() {
    while (this.queue.length < 5) {
      const bag = shapes.map((_, index) => index);
      for (let j = bag.length - 1; j > 0; j--) {
        const i = this.random(j + 1);
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      this.queue.push(...bag);
    }
  }
  spawn(id = this.queue.shift()) {
    this.fill();
    this.piece = { id, cells: shapes[id], x: Math.floor((this.width - 3) / 2), y: -1 };
    this.fall = this.grounded = this.resets = 0;
    if (!this.fits(this.piece)) this.state = 'lost';
  }
  fits(piece) {
    return piece.cells.every(([cx, cy]) => {
      const x = cx + piece.x, y = cy + piece.y;
      return x >= 0 && x < this.width && y < this.height && (y < 0 || !this.board[y][x]);
    });
  }
  shift(dx, dy, reset = false) {
    const trial = { ...this.piece, x: this.piece.x + dx, y: this.piece.y + dy };
    if (!this.fits(trial)) return false;
    this.piece = trial;
    if (dy || (reset && this.resets++ < 12)) this.grounded = 0;
    return true;
  }
  ghost() {
    const target = { ...this.piece };
    while (this.fits({ ...target, y: target.y + 1 })) target.y++;
    return target;
  }
  action(action, motion = false) {
    if (this.state !== 'playing') return '';
    let result = '';
    if (action === 'left' || action === 'right') result = this.shift(action === 'left' ? -1 : 1, 0, true) ? 'move' : '';
    if (action === 'down' && this.shift(0, 1)) {
      this.score++;
      result = 'move';
    }
    if (action === 'drop') {
      const target = this.ghost();
      this.score += (target.y - this.piece.y) * 2;
      this.piece = target;
      result = this.lock();
    }
    if (action === 'hold' && !this.usedHold) {
      const previous = this.held;
      this.held = this.piece.id;
      this.spawn(previous ?? undefined);
      this.usedHold = true;
      result = 'hold';
    }
    if ((action === 'cw' || action === 'ccw') && this.piece.id !== 1) {
      const axis = this.piece.id === 0 ? 3 : 2;
      const cells = this.piece.cells.map(([x,y]) => action === 'cw' ? [axis - y,x] : [y,axis - x]);
      for (const [x,y] of [[0,0],[-1,0],[1,0],[0,-1],[-2,0],[2,0],[0,-2]]) {
        const trial = { ...this.piece, cells, x: this.piece.x + x, y: this.piece.y + y };
        if (!this.fits(trial)) continue;
        this.piece = trial;
        if (this.resets++ < 12) this.grounded = 0;
        result = 'rotate';
        break;
      }
    }
    if (motion && result) {this.activity++;this.totalMotion++;}
    return result;
  }
  lock() {
    const { cells, id, x, y } = this.piece;
    if (cells.some(([,cy]) => y + cy < 0)) {
      this.state = 'lost';
      return 'lock';
    }
    for (const [cx,cy] of cells) this.board[y + cy][x + cx] = id + 1;
    this.cleared = [];
    const remaining = this.board.filter((row,index) => {
      if (!row.every(Boolean)) return true;
      this.cleared.push(index);
      return false;
    });
    const count = this.cleared.length;
    this.board = [...Array.from({length: count}, () => Array(this.width).fill(0)), ...remaining];
    this.combo = count ? this.combo + 1 : -1;
    this.score += count ? (([0, 100, 300, 550, 850][count] ?? count * 250) + this.combo * 55) * this.level : 0;
    if (count && this.mode === 'workout' && this.activity >= 8) {
      this.score += 250;
      this.activity -= 8;
    }
    this.lines += count;
    this.level = 1 + Math.floor(this.lines / 6);
    this.placed++;
    if (this.mode === 'survival' && this.placed % 5 === 0) this.garbage(1);
    this.usedHold = false;
    if (modes[this.mode].goal && this.lines >= modes[this.mode].goal) this.state = 'won';
    if (this.state === 'playing') this.spawn();
    return count ? 'clear' : 'lock';
  }
  garbage(count) {
    for (let i = 0; i < count; i++) {
      if (this.board.shift().some(Boolean)) this.state = 'lost';
      const gap = this.random(this.width);
      this.board.push(Array.from({length: this.width}, (_,x) => x === gap ? 0 : 8));
    }
  }
  tick(ms) {
    if (this.state !== 'playing') return '';
    this.elapsed += ms;
    this.fall += ms;
    const interval = Math.max(80, modes[this.mode].pace * 0.83 ** (this.level - 1));
    if (this.fall >= interval) {
      this.fall -= interval;
      this.shift(0, 1);
    }
    if (!this.fits({ ...this.piece, y: this.piece.y + 1 })) {
      this.grounded += ms;
      if (this.grounded >= (this.mode === 'chill' ? 850 : this.mode === 'practice' ? Infinity : 510)) return this.lock();
    } else this.grounded = 0;
    return '';
  }
}

import {advance,VIRTUAL_STEP} from './pacing.js';
// Deterministic local playback; this engine makes no AWS calls.
export class Engine {
    constructor(render) { this.render = render; this.steps = []; this.pos = 0; this.duration = VIRTUAL_STEP; this.profiles = []; this.speed = 1; this.running = false; this.raf = 0; this.last = null; }
    get total() { return this.steps.length * this.duration; }
    snapshot() { const i = Math.min(this.steps.length - 1, Math.floor(this.pos / this.duration + 1e-8)); return { steps: this.steps, index: i, step: this.steps[i], fraction: this.pos >= this.total ? 1 : Math.max(0, (this.pos - i * this.duration) / this.duration), pos: this.pos, total: this.total, running: this.running, pace: this.profiles[i] }; }
    draw() { if (this.steps.length)
        this.render(this.snapshot()); }
    load(steps, profiles = []) { this.pause(); this.steps = steps; this.profiles = profiles; this.pos = 0; this.draw(); }
    pause() { this.running = false; if (this.raf)
        cancelAnimationFrame(this.raf); this.raf = 0; this.last = null; this.draw(); }
    play() { if (this.running || !this.steps.length)
        return; if (this.pos >= this.total)
        this.pos = 0; this.running = true; this.last = null; this.draw(); this.raf = requestAnimationFrame(t => this.tick(t)); }
    tick(t) { if (!this.running)
        return; if (this.last !== null)
        this.pos = advance(this.pos, Math.min((t - this.last) / 1000, .1) * this.speed, this.profiles, this.steps.length, this.duration); this.last = t; if (this.pos >= this.total) {
        this.running = false;
        this.raf = 0;
        this.last = null;
        this.draw();
        this.onComplete?.();
        return;
    } this.draw(); this.raf = requestAnimationFrame(v => this.tick(v)); }
    seek(t) { this.pause(); this.pos = Math.max(0, Math.min(this.total, t)); this.draw(); }
    restart() { this.seek(0); }
    forward() { this.seek((Math.floor(this.pos / this.duration + 1e-8) + 1) * this.duration); }
    back() { this.seek(Math.max(0, Math.min(this.steps.length - 1, Math.floor(this.pos / this.duration + 1e-8)) - 1) * this.duration); }
}


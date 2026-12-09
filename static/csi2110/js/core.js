(function (root) {
  'use strict';

  const NS = (root.AlgoStudio = root.AlgoStudio || {});

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function easeInOutCubic(t) {
    t = clamp(t, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function quadBezier(p0, p1, p2, t) {
    const u = 1 - t;
    return {
      x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    };
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function svgEl(tag, attrs, parent) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const k in attrs) {
        if (attrs[k] !== undefined && attrs[k] !== null) {
          node.setAttribute(k, String(attrs[k]));
        }
      }
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  function clearSvg(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  /**
   * Continuous Timeline Controller
   * Supports:
   *  - Pausing at any integer frame OR mid-transition fractional position
   *  - Continuous scrubbing across [0, frames.length - 1]
   *  - Auto-pause on any frame marked state === 'invalid'
   *  - Smooth forward and backward single-step transitions
   */
  class TimelineController {
    constructor(callbacks) {
      this.cb = callbacks || {};
      this.frames = [];
      this.position = 0; // float in [0, frames.length - 1]
      this.playing = false;
      this.speed = 1.0; // 0.25 .. 2.0
      this.pauseOnInvalid = true;

      this._raf = null;
      this._lastTs = 0;
      this._mode = 'idle'; // 'idle' | 'play' | 'step'
      this._stepTarget = 0;
      this._dwellRemaining = 0;
      this._lastReportedIdx = -1;
      this._lastPausedInvalidIdx = -1;

      this.baseTransitionMs = 760;
      this.baseDwellMs = 920;
    }

    setFrames(frames, startIndex = 0) {
      this.stop();
      this.frames = frames && frames.length ? frames : [];
      const idx = clamp(startIndex, 0, Math.max(0, this.frames.length - 1));
      this.position = idx;
      this._lastReportedIdx = -1;
      this._lastPausedInvalidIdx = -1;
      this._emitRender(true);
      this._emitState();
    }

    get length() {
      return this.frames.length;
    }

    get currentIndex() {
      if (!this.frames.length) return 0;
      return clamp(Math.round(this.position), 0, this.frames.length - 1);
    }

    setSpeed(mult) {
      this.speed = clamp(Number(mult) || 1, 0.2, 4);
      this._emitState();
    }

    setPauseOnInvalid(flag) {
      this.pauseOnInvalid = !!flag;
      this._emitState();
    }

    play() {
      if (this.frames.length <= 1) return;
      if (this.position >= this.frames.length - 1 - 1e-4) {
        this.position = 0;
        this._lastPausedInvalidIdx = -1;
      }
      // If currently paused on an invalid frame, mark it acknowledged so we advance past it
      const curIdx = Math.round(this.position);
      if (Math.abs(this.position - curIdx) < 1e-3 && this.frames[curIdx]?.state === 'invalid') {
        this._lastPausedInvalidIdx = curIdx;
      }
      this.playing = true;
      this._mode = 'play';
      this._dwellRemaining = 0;
      this._lastTs = performance.now();
      this._emitState();
      this._schedule();
    }

    pause() {
      if (!this.playing && this._mode === 'idle') return;
      this.playing = false;
      this._mode = 'idle';
      if (this._raf) {
        cancelAnimationFrame(this._raf);
        this._raf = null;
      }
      this._emitState();
    }

    stop() {
      this.pause();
    }

    togglePlay() {
      if (this.playing) this.pause();
      else this.play();
    }

    stepTo(targetIndex, animate = true) {
      if (!this.frames.length) return;
      const target = clamp(Math.round(targetIndex), 0, this.frames.length - 1);
      this.pause();
      if (!animate || Math.abs(this.position - target) < 1e-4) {
        this.position = target;
        this._emitRender(true);
        this._emitState();
        return;
      }
      // If jumping more than 1 frame, start from the adjacent frame so the transition is local & clean
      if (Math.abs(this.position - target) > 1.001) {
        this.position = target > this.position ? target - 1 : target + 1;
      }
      this._mode = 'step';
      this._stepTarget = target;
      this.playing = false;
      this._lastTs = performance.now();
      this._emitState();
      this._schedule();
    }

    stepNext() {
      if (!this.frames.length) return;
      const base = this._mode === 'step' ? this._stepTarget : this.currentIndex;
      const next = Math.min(this.frames.length - 1, base + 1);
      this.stepTo(next, true);
    }

    stepPrev() {
      if (!this.frames.length) return;
      const base = this._mode === 'step' ? this._stepTarget : this.currentIndex;
      const prev = Math.max(0, base - 1);
      this.stepTo(prev, true);
    }

    scrubTo(floatPos) {
      if (!this.frames.length) return;
      this.pause();
      this.position = clamp(floatPos, 0, Math.max(0, this.frames.length - 1));
      this._emitRender(false);
      this._emitState();
    }

    _schedule() {
      if (this._raf) cancelAnimationFrame(this._raf);
      this._raf = requestAnimationFrame((ts) => this._tick(ts));
    }

    _tick(ts) {
      this._raf = null;
      const dt = Math.min(64, Math.max(0, ts - this._lastTs));
      this._lastTs = ts;

      const transMs = this.baseTransitionMs / this.speed;
      const dwellMs = this.baseDwellMs / this.speed;

      if (this._mode === 'step') {
        const dir = this._stepTarget > this.position ? 1 : -1;
        const delta = dt / Math.max(120, transMs * 0.85);
        const nextPos = this.position + dir * delta;
        if ((dir > 0 && nextPos >= this._stepTarget) || (dir < 0 && nextPos <= this._stepTarget)) {
          this.position = this._stepTarget;
          this._mode = 'idle';
          this._emitRender(true);
          this._emitState();
          return;
        }
        this.position = nextPos;
        this._emitRender(false);
        this._emitState();
        this._schedule();
        return;
      }

      if (this._mode === 'play') {
        if (this._dwellRemaining > 0) {
          this._dwellRemaining -= dt;
          if (this._dwellRemaining > 0) {
            this._schedule();
            return;
          }
        }

        const prevFloor = Math.floor(this.position + 1e-6);
        const nextInteger = Math.min(this.frames.length - 1, prevFloor + 1);
        const delta = dt / Math.max(120, transMs);
        let nextPos = this.position + delta;

        if (nextPos >= nextInteger) {
          this.position = nextInteger;
          this._emitRender(true);

          // Finished all frames
          if (nextInteger >= this.frames.length - 1) {
            this.playing = false;
            this._mode = 'idle';
            this._emitState();
            return;
          }

          // Auto-pause when landing on an INVALID intermediary state!
          const landed = this.frames[nextInteger];
          if (
            this.pauseOnInvalid &&
            landed &&
            landed.state === 'invalid' &&
            this._lastPausedInvalidIdx !== nextInteger
          ) {
            this._lastPausedInvalidIdx = nextInteger;
            this.playing = false;
            this._mode = 'idle';
            this._emitState();
            if (this.cb.onInvalidAutoPause) this.cb.onInvalidAutoPause(landed, nextInteger);
            return;
          }

          // Brief readable dwell before starting next transition
          this._dwellRemaining = landed && landed.state === 'invalid' ? dwellMs * 1.35 : dwellMs;
          this._emitState();
          this._schedule();
          return;
        }

        this.position = nextPos;
        this._emitRender(false);
        this._emitState();
        this._schedule();
      }
    }

    _emitRender(forceMeta) {
      if (!this.frames.length) {
        if (this.cb.onRender) this.cb.onRender(null, null, 0, 0, 0);
        return;
      }
      const maxIdx = this.frames.length - 1;
      const pos = clamp(this.position, 0, maxIdx);
      const idxA = Math.floor(pos);
      const idxB = Math.min(maxIdx, idxA + 1);
      const rawFrac = pos - idxA;
      const easedT = rawFrac < 1e-4 ? 0 : rawFrac > 1 - 1e-4 ? 1 : easeInOutCubic(rawFrac);
      const displayIdx = rawFrac >= 0.5 ? idxB : idxA;

      if (this.cb.onRender) {
        this.cb.onRender(this.frames[idxA], this.frames[idxB], easedT, displayIdx, rawFrac);
      }
      if (forceMeta || displayIdx !== this._lastReportedIdx) {
        this._lastReportedIdx = displayIdx;
        if (this.cb.onFrameChange) {
          this.cb.onFrameChange(this.frames[displayIdx], displayIdx, rawFrac);
        }
      }
    }

    _emitState() {
      if (this.cb.onStateChange) {
        this.cb.onStateChange({
          playing: this.playing,
          stepping: this._mode === 'step',
          position: this.position,
          index: this.currentIndex,
          length: this.frames.length,
          speed: this.speed,
          pauseOnInvalid: this.pauseOnInvalid,
        });
      }
    }
  }

  /**
   * Smooth Pan & Zoom SVG Viewport helper
   */
  class StageViewport {
    constructor(svg) {
      this.svg = svg;
      this.scale = 1;
      this.tx = 0;
      this.ty = 0;
      this.userTransformed = false;
      this._contentBounds = { x: 0, y: 0, w: 900, h: 520 };
      this._dragging = false;
      this._dragStart = null;
      this._panEnabled = true;

      this._bindEvents();
    }

    setPanEnabled(enabled) {
      this._panEnabled = !!enabled;
    }

    _bindEvents() {
      this.svg.addEventListener(
        'wheel',
        (e) => {
          if (!this._panEnabled) return;
          e.preventDefault();
          const rect = this.svg.getBoundingClientRect();
          const px = e.clientX - rect.left;
          const py = e.clientY - rect.top;
          const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
          this.zoomAt(px, py, factor);
        },
        { passive: false }
      );

      this.svg.addEventListener('pointerdown', (e) => {
        if (!this._panEnabled) return;
        if (e.button !== 0) return;
        // Only pan when dragging background (not interactive nodes/edges)
        if (e.target !== this.svg && !e.target.hasAttribute('data-pan-bg')) return;
        this._dragging = true;
        this._dragStart = { x: e.clientX, y: e.clientY, tx: this.tx, ty: this.ty };
        this.svg.setPointerCapture(e.pointerId);
      });

      this.svg.addEventListener('pointermove', (e) => {
        if (!this._dragging || !this._dragStart) return;
        const dx = e.clientX - this._dragStart.x;
        const dy = e.clientY - this._dragStart.y;
        if (Math.abs(dx) + Math.abs(dy) < 2) return;
        this.tx = this._dragStart.tx + dx;
        this.ty = this._dragStart.ty + dy;
        this.userTransformed = true;
        this.apply();
      });

      const endDrag = () => {
        this._dragging = false;
        this._dragStart = null;
      };
      this.svg.addEventListener('pointerup', endDrag);
      this.svg.addEventListener('pointercancel', endDrag);
    }

    zoomAt(px, py, factor) {
      const nextScale = clamp(this.scale * factor, 0.35, 3.2);
      const ratio = nextScale / this.scale;
      this.tx = px - (px - this.tx) * ratio;
      this.ty = py - (py - this.ty) * ratio;
      this.scale = nextScale;
      this.userTransformed = true;
      this.apply();
    }

    zoomCenter(factor) {
      const rect = this.svg.getBoundingClientRect();
      this.zoomAt(rect.width / 2, rect.height / 2, factor);
    }

    setBounds(bounds, forceFit = false) {
      if (!bounds) return;
      this._contentBounds = bounds;
      if (forceFit || !this.userTransformed) {
        this.fit(false);
      } else {
        this.apply();
      }
    }

    fit(resetUserFlag = true) {
      if (resetUserFlag) this.userTransformed = false;
      const rect = this.svg.getBoundingClientRect();
      const vw = Math.max(300, rect.width || 900);
      const vh = Math.max(240, rect.height || 520);
      const b = this._contentBounds;
      const padX = 36;
      const padY = 48;
      const sx = (vw - padX * 2) / Math.max(1, b.w);
      const sy = (vh - padY * 2) / Math.max(1, b.h);
      this.scale = clamp(Math.min(sx, sy, 1.35), 0.38, 1.45);
      this.tx = vw / 2 - (b.x + b.w / 2) * this.scale;
      this.ty = vh / 2 - (b.y + b.h / 2) * this.scale;
      this.apply();
    }

    screenToWorld(clientX, clientY) {
      const rect = this.svg.getBoundingClientRect();
      return {
        x: (clientX - rect.left - this.tx) / this.scale,
        y: (clientY - rect.top - this.ty) / this.scale,
      };
    }

    worldToScreen(wx, wy) {
      return {
        x: wx * this.scale + this.tx,
        y: wy * this.scale + this.ty,
      };
    }

    apply() {
      const g = this.svg.querySelector('g.stage-world');
      if (g) {
        g.setAttribute('transform', `translate(${this.tx.toFixed(2)}, ${this.ty.toFixed(2)}) scale(${this.scale.toFixed(4)})`);
      }
    }
  }

  NS.Core = {
    lerp,
    clamp,
    easeInOutCubic,
    quadBezier,
    escapeHtml,
    svgEl,
    clearSvg,
    TimelineController,
    StageViewport,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = NS.Core;
  }
})(typeof window !== 'undefined' ? window : globalThis);

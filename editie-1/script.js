/* ==========================================================================
   EDITIE-1/SCRIPT.JS — Editie 1: De Text (interactieve WALK-voetstappen)
   ========================================================================== */
class FootstepWalker {
  constructor(leftEl, rightEl) {
    this.shoes = [leftEl, rightEl];
    this.gap = 6;

    this.recalculate(true);
    this.bindEvents();
    this.tick(performance.now());
  }

  recalculate(resetPositions = false) {
    const rect = this.shoes[0].getBoundingClientRect();
    if (rect.width > 0) {
      this.wordWidth = rect.width;
      this.wordHeight = rect.height;
      this.minStride = this.wordWidth + this.gap;
    }

    if (resetPositions) {
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight / 2;
      this.mouse = { x: cx, y: cy };
      this.groundPos = [
        { x: cx - this.minStride, y: cy },
        { x: cx, y: cy }
      ];
      this.frontShoeIdx = 1;
      this.isStepping = false;
      this.stepStartTime = 0;
      this.stepDuration = 115;
      this.stepStartPos = { x: 0, y: 0 };
      this.stepTargetPos = { x: 0, y: 0 };

      this.renderShoe(this.shoes[0], this.groundPos[0].x, this.groundPos[0].y, 0);
      this.renderShoe(this.shoes[1], this.groundPos[1].x, this.groundPos[1].y, 0);
    }
  }

  renderShoe(el, tipX, tipY, tiltDeg = 0) {
    const rad = tiltDeg * (Math.PI / 180);
    const halfW = this.wordWidth * 0.5;
    const liftFromTilt = Math.abs(Math.sin(rad)) * halfW * 0.85;
    el.style.transform = `translate3d(${tipX}px, ${tipY - liftFromTilt}px, 0) translate(-100%, -50%) rotate(${tiltDeg}deg)`;
  }

  bindEvents() {
    window.addEventListener('resize', () => this.recalculate(false));

    window.addEventListener('mousemove', (e) => {
      soundEngine.unlock();
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    });
  }
    // MOBILE FIX — Tikken om te wandelen
    window.addEventListener('pointerdown', (e) => {
      if (window.innerWidth > 768) return;
      if (e.target.closest('a, button')) return;

      soundEngine.unlock();
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    });

  overlapsStanding(candX, candY, standX, standY) {
    const dx = Math.abs(candX - standX);
    const dy = Math.abs(candY - standY);
    return dx < (this.wordWidth + this.gap) && dy < (this.wordHeight + this.gap);
  }

  startNextStep(now) {
    const frontPos = this.groundPos[this.frontShoeIdx];
    const dx = this.mouse.x - frontPos.x;
    const dy = this.mouse.y - frontPos.y;
    const distToMouse = Math.hypot(dx, dy);

    if (distToMouse < this.minStride) return;

    const backShoeIdx = 1 - this.frontShoeIdx;
    const movingShoe = this.shoes[backShoeIdx];
    const standingShoe = this.shoes[this.frontShoeIdx];

    movingShoe.classList.remove('on-ground');
    movingShoe.classList.add('in-air');
    standingShoe.classList.remove('in-air');
    standingShoe.classList.add('on-ground');

    this.stepStartPos = { ...this.groundPos[backShoeIdx] };

    const stepDist = Math.min(distToMouse, this.minStride * 1.12);
    const ratio = stepDist / distToMouse;
    let targetX = frontPos.x + dx * ratio;
    let targetY = frontPos.y + dy * ratio;

    if (this.overlapsStanding(targetX, targetY, frontPos.x, frontPos.y)) {
      const safeRatio = this.minStride / Math.max(1, Math.abs(dx));
      if (Math.abs(dx) > 1) {
        targetX = frontPos.x + Math.sign(dx) * this.minStride;
        targetY = frontPos.y + dy * Math.min(safeRatio, 1.5);
      } else {
        targetY = frontPos.y + Math.sign(dy) * (this.wordHeight + this.gap);
      }
    }

    this.stepTargetPos = { x: targetX, y: targetY };
    this.isStepping = true;
    this.stepStartTime = now;
  }

  getFootRollAngle(t) {
    if (t < 0.25) {
      const p = t / 0.25;
      return Math.sin(p * (Math.PI / 2)) * 18;
    } else if (t < 0.78) {
      const p = (t - 0.25) / 0.53;
      const smooth = p * p * (3 - 2 * p);
      return 18 - smooth * 34;
    } else {
      const p = (t - 0.78) / 0.22;
      const snap = 1 - Math.pow(1 - p, 2);
      return -16 * (1 - snap);
    }
  }

  tick(now) {
    if (!this.isStepping) {
      this.startNextStep(now);
    } else {
      const backShoeIdx = 1 - this.frontShoeIdx;
      const movingShoe = this.shoes[backShoeIdx];

      const elapsed = now - this.stepStartTime;
      const t = Math.min(1, elapsed / this.stepDuration);
      const movePhase = Math.min(1, t / 0.82);
      const easedMove = 1 - Math.pow(1 - movePhase, 2.5);

      const curX = this.stepStartPos.x + (this.stepTargetPos.x - this.stepStartPos.x) * easedMove;
      const curY = this.stepStartPos.y + (this.stepTargetPos.y - this.stepStartPos.y) * easedMove;

      const arcHeight = Math.max(30, this.wordHeight * 0.85);
      const liftY = Math.sin(movePhase * Math.PI) * arcHeight;
      const rollDeg = this.getFootRollAngle(t);

      this.renderShoe(movingShoe, curX, curY - liftY, rollDeg);

      if (t >= 1) {
        this.groundPos[backShoeIdx] = { ...this.stepTargetPos };
        this.renderShoe(movingShoe, this.stepTargetPos.x, this.stepTargetPos.y, 0);

        soundEngine.playDryStep(backShoeIdx === 0, 1.0);

        this.frontShoeIdx = backShoeIdx;
        this.isStepping = false;
      }
    }
    requestAnimationFrame((nextNow) => this.tick(nextNow));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new FootstepWalker(
    document.getElementById('shoe-left'),
    document.getElementById('shoe-right')
  );
});

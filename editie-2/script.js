/* ==========================================================================
   EDITIE-2/SCRIPT.JS — Editie 2: Het Beeld (oneindige zwart-wit carrousel)
   ========================================================================== */
class InfiniteWalkCarousel {
  constructor() {
    this.stage = document.getElementById('carousel-stage');
    this.backdrop = document.getElementById('detail-backdrop');
    this.detailFocus = document.getElementById('detail-focus');
    this.detailImageBox = document.getElementById('detail-image-box');
    this.detailMeta = document.getElementById('detail-meta');
    this.detailIndexEl = document.getElementById('detail-index');
    this.detailNoteEl = document.getElementById('detail-note');

    this.currentPos = 0;
    this.targetPos = 0;
    this.lastDetentIndex = 0;

    this.isDragging = false;
    this.dragStartX = 0;
    this.dragStartPos = 0;
    this.dragDistance = 0;
    this.wheelTimeout = null;

    this.isDetailOpen = false;
    this.activeDataIndex = 0;

    this.slotOffsets = [-3, -2, -1, 0, 1, 2, 3];
    this.slotElements = this.slotOffsets.map((offset) => {
      const el = document.createElement('div');
      el.className = 'photo-card';
      el.dataset.slotOffset = offset;
      this.stage.appendChild(el);
      return el;
    });

    this.bindEvents();
    this.render(true);
    this.tick();
  }

  mod(n, m) {
    return ((n % m) + m) % m;
  }

  getMetrics() {
    const vw = window.innerWidth;
    const isMobile = vw <= 768;
    const cardWidth = isMobile ? vw * 0.64 : vw * 0.272;
    const centerScale = isMobile ? 1.06 : 1.08;
    const gap = isMobile ? vw * 0.045 : vw * 0.0185;
    const pitch = cardWidth + gap;
    const centerExtraHalf = ((centerScale - 1) * cardWidth) / 2;

    return { cardWidth, centerScale, pitch, centerExtraHalf };
  }

  populateCardContent(el, frame) {
    if (el.dataset.frameId === frame.id) return;
    el.dataset.frameId = frame.id;
    if (frame.src) {
      el.innerHTML = `<img src="${frame.src}" alt="Wandeling ${frame.id}" loading="eager">`;
    } else {
      el.innerHTML = '';
    }
  }

  render(force = false) {
    const { centerScale, pitch, centerExtraHalf } = this.getMetrics();
    const baseIndex = Math.round(this.currentPos);

    if (!force && baseIndex !== this.lastDetentIndex) {
      this.lastDetentIndex = baseIndex;
      soundEngine.playCarouselClick();
      if (this.isDetailOpen) {
        this.updateDetailContent(this.mod(baseIndex, WALK_FRAMES.length), true);
      }
    }

    this.slotElements.forEach((el, idx) => {
      const offset = this.slotOffsets[idx];
      const virtualIndex = baseIndex + offset;
      const d = virtualIndex - this.currentPos;
      const absD = Math.abs(d);

      const focusFactor = Math.max(0, 1 - Math.min(1, absD));
      const smoothFocus = focusFactor * focusFactor * (3 - 2 * focusFactor);
      const scale = 1 + (centerScale - 1) * smoothFocus;

      const extraShift = Math.sign(d) * centerExtraHalf * Math.min(1, absD);
      const x = d * pitch + extraShift;

      el.style.transform = `translate3d(calc(-50% + ${x}px), -50%, 0) scale(${scale})`;
      el.style.zIndex = absD < 0.45 ? 10 : 5;
      el.classList.toggle('is-center', absD < 0.25);

      const dataIndex = this.mod(virtualIndex, WALK_FRAMES.length);
      el.dataset.virtualIndex = virtualIndex;
      el.dataset.dataIndex = dataIndex;
      this.populateCardContent(el, WALK_FRAMES[dataIndex]);
    });
  }

  tick() {
    const ease = this.isDragging ? 0.35 : 0.16;
    const diff = this.targetPos - this.currentPos;

    if (Math.abs(diff) > 0.0002) {
      this.currentPos += diff * ease;
      this.render();
    } else if (this.currentPos !== this.targetPos) {
      this.currentPos = this.targetPos;
      this.render();
    }

    requestAnimationFrame(() => this.tick());
  }

  snapToNearest() {
    this.targetPos = Math.round(this.targetPos);
  }

  openDetail(dataIndex) {
    this.isDetailOpen = true;
    this.stage.classList.add('detail-open');
    this.backdrop.classList.add('open');
    this.detailFocus.classList.add('open');
    this.updateDetailContent(dataIndex, false);
  }

  closeDetail() {
    this.isDetailOpen = false;
    this.stage.classList.remove('detail-open');
    this.backdrop.classList.remove('open');
    this.detailFocus.classList.remove('open');
  }

  updateDetailContent(dataIndex, animate = true) {
    this.activeDataIndex = dataIndex;
    const frame = WALK_FRAMES[dataIndex];
    const total = String(WALK_FRAMES.length).padStart(2, '0');

    const applyData = () => {
      this.detailIndexEl.textContent = `${frame.id} / ${total}`;
      this.detailNoteEl.textContent = frame.note;
      if (frame.src) {
        this.detailImageBox.innerHTML = `<img src="${frame.src}" alt="Wandeling ${frame.id}">`;
      } else {
        this.detailImageBox.innerHTML = '';
      }
    };

    if (!animate) {
      applyData();
      return;
    }

    this.detailMeta.classList.add('is-switching');
    setTimeout(() => {
      applyData();
      this.detailMeta.classList.remove('is-switching');
    }, 120);
  }

  bindEvents() {
    this.stage.addEventListener('pointerdown', (e) => {
      soundEngine.unlock();
      this.isDragging = true;
      this.dragStartX = e.clientX;
      this.dragStartPos = this.targetPos;
      this.dragDistance = 0;
      this.stage.classList.add('is-dragging');
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.dragStartX;
      this.dragDistance = Math.abs(dx);
      const { pitch } = this.getMetrics();
      this.targetPos = this.dragStartPos - dx / pitch;
    });

    window.addEventListener('pointerup', (e) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      this.stage.classList.remove('is-dragging');

      if (this.dragDistance < 6) {
        const clickedCard = e.target.closest('.photo-card');
        if (clickedCard) {
          const virtualIdx = Number(clickedCard.dataset.virtualIndex);
          const dataIdx = Number(clickedCard.dataset.dataIndex);
          const isCentered = Math.abs(virtualIdx - Math.round(this.currentPos)) === 0;

          if (isCentered) {
            this.targetPos = virtualIdx;
            this.openDetail(dataIdx);
          } else {
            this.targetPos = virtualIdx;
          }
          return;
        }
      }

      this.snapToNearest();
    });

    window.addEventListener('wheel', (e) => {
      soundEngine.unlock();
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const { pitch } = this.getMetrics();
      this.targetPos += delta / (pitch * 1.35);

      clearTimeout(this.wheelTimeout);
      this.wheelTimeout = setTimeout(() => {
        this.snapToNearest();
      }, 110);
    }, { passive: true });

    this.backdrop.addEventListener('click', (e) => {
      soundEngine.unlock();
      const vw = window.innerWidth;
      if (e.clientX < vw * 0.26) {
        this.targetPos = Math.round(this.targetPos) - 1;
      } else if (e.clientX > vw * 0.74) {
        this.targetPos = Math.round(this.targetPos) + 1;
      } else {
        this.closeDetail();
      }
    });

    this.detailImageBox.addEventListener('click', () => {
      this.closeDetail();
    });

    window.addEventListener('keydown', (e) => {
      soundEngine.unlock();
      if (e.key === 'ArrowRight') {
        this.targetPos = Math.round(this.targetPos) + 1;
      } else if (e.key === 'ArrowLeft') {
        this.targetPos = Math.round(this.targetPos) - 1;
      } else if (e.key === 'Escape' && this.isDetailOpen) {
        this.closeDetail();
      }
    });

    window.addEventListener('resize', () => this.render(true));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new InfiniteWalkCarousel();
});

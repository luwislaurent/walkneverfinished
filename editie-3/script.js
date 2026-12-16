/* ==========================================================================
   EDITIE-3/SCRIPT.JS — Editie 3: Twee Schermen (Desktop + Phone View + QR)
   ========================================================================== */
class EditionThreeController {
  constructor(playlist) {
    this.playlist = playlist;
    this.currentTrackIndex = 0;
    this.isPlaying = false;
    this.isShuffle = false;
    this.elapsedSec = 0;
    this.sortMode = 0;
    this.searchQuery = '';

    this.carouselPos = 0;
    this.carouselTargetPos = 0;
    this.lastDetentIndex = 0;
    this.isDraggingCarousel = false;
    this.dragStartX = 0;
    this.dragStartPos = 0;
    this.dragDistance = 0;
    this.lastDragX = 0;
    this.lastDragTime = 0;
    this.dragVelocity = 0;
    this.wheelSnapTimeout = null;
    this.wheelDeltaAccum = 0;
    this.slideNodes = [];

    const params = new URLSearchParams(window.location.search);
    const isSmallScreen = window.innerWidth <= 768;
    this.role = params.get('role') || (isSmallScreen ? 'phone' : 'desktop');
    this.roomId = params.get('room') || this.generateRoomId();
    this.isConnected = false;

    this.isScrubbing = false;
    this.trackRowNodes = new Map();

    this.audioEl = new Audio();
    this.audioEl.preload = 'metadata';
    this.useSynthFallback = false;
    this.audioCtx = null;
    this.synthInterval = null;
    this.masterGain = null;
    this.progressTimer = null;

    this.cacheDOM();
    this.bindEvents();
    this.setupAudioHandlers();
    this.initSyncChannels();
    this.startCarouselLoop();

    this.applyViewMode(this.role);
    this.loadTrack(0, false, false);
    this.renderPhoneTracklist();
    this.updateQrModalContent();
  }

  generateRoomId() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 4; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }

  cacheDOM() {
    this.desktopView = document.getElementById('ed3DesktopView');
    this.phoneView = document.getElementById('ed3PhoneView');

    this.mpPlayBtn = document.getElementById('ed3MpPlayBtn');
    this.mpPlayIcon = document.getElementById('ed3MpPlayIcon');
    this.mpCoverImg = document.getElementById('ed3MpCoverImg');
    this.mpMarqueeTrack = document.getElementById('ed3MpMarqueeTrack');
    this.connDotDesktop = document.getElementById('ed3ConnDotDesktop');

    this.carouselStage = document.getElementById('ed3CarouselStage');
    this.carouselTrack = document.getElementById('ed3CarouselTrack');

    this.openQrBtn = document.getElementById('ed3OpenQrBtn');
    this.closeQrBtn = document.getElementById('ed3CloseQrBtn');
    this.qrModalBackdrop = document.getElementById('ed3QrModalBackdrop');
    this.qrSvgContainer = document.getElementById('ed3QrSvgContainer');
    this.qrRoomLabel = document.getElementById('ed3QrRoomLabel');
    this.qrUrlInput = document.getElementById('ed3QrUrlInput');
    this.qrHint = document.getElementById('ed3QrHint');
    this.switchToPhoneBtn = document.getElementById('ed3SwitchToPhoneBtn');
    this.switchToDesktopBtn = document.getElementById('ed3SwitchToDesktopBtn');

    this.connDotPhone = document.getElementById('ed3ConnDotPhone');
    this.searchInput = document.getElementById('ed3SearchInput');
    this.sortBtn = document.getElementById('ed3SortBtn');
    this.phoneTracklist = document.getElementById('ed3PhoneTracklist');
    this.phoneMainPlayBtn = document.getElementById('ed3PhoneMainPlayBtn');
    this.phonePlayIcon = document.getElementById('ed3PhonePlayIcon');
    this.phoneShuffleBtn = document.getElementById('ed3PhoneShuffleBtn');
    this.phoneScrubber = document.getElementById('ed3PhoneScrubber');
    this.phoneScrubberFill = document.getElementById('ed3PhoneScrubberFill');
    this.phoneScrubberThumb = document.getElementById('ed3PhoneScrubberThumb');
    this.phoneElapsed = document.getElementById('ed3PhoneElapsed');
    this.phoneDuration = document.getElementById('ed3PhoneDuration');
  }

  bindEvents() {
    this.mpPlayBtn.addEventListener('click', () => {
      if (typeof soundEngine !== 'undefined') soundEngine.unlock();
      this.togglePlay(true);
    });
    this.phoneMainPlayBtn.addEventListener('click', () => {
      if (typeof soundEngine !== 'undefined') soundEngine.unlock();
      this.togglePlay(true);
    });

    this.phoneShuffleBtn.addEventListener('click', () => {
      this.isShuffle = !this.isShuffle;
      this.phoneShuffleBtn.classList.toggle('is-active', this.isShuffle);
    });

    this.searchInput.addEventListener('input', (e) => {
      this.searchQuery = e.target.value.trim().toLowerCase();
      this.renderPhoneTracklist();
    });

    this.sortBtn.addEventListener('click', () => {
      this.sortMode = (this.sortMode + 1) % 3;
      const labels = ['SORT', 'SORT: A–Z', 'SORT: DUUR'];
      this.sortBtn.textContent = labels[this.sortMode];
      this.renderPhoneTracklist();
    });

    // Vloeiend slepen en tikken op de voortgangsbalk (Phone View)
    const scrubFromClientX = (clientX) => {
      const rect = this.phoneScrubber.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const track = this.playlist[this.currentTrackIndex];
      this.seekTo(ratio * track.durationSec, true);
    };

    this.phoneScrubber.addEventListener('pointerdown', (e) => {
      this.isScrubbing = true;
      this.phoneScrubber.setPointerCapture(e.pointerId);
      scrubFromClientX(e.clientX);
    });

    this.phoneScrubber.addEventListener('pointermove', (e) => {
      if (!this.isScrubbing) return;
      scrubFromClientX(e.clientX);
    });

    const endScrub = (e) => {
      if (!this.isScrubbing) return;
      this.isScrubbing = false;
      if (e && e.pointerId !== undefined && this.phoneScrubber.hasPointerCapture(e.pointerId)) {
        this.phoneScrubber.releasePointerCapture(e.pointerId);
      }
    };
    this.phoneScrubber.addEventListener('pointerup', endScrub);
    this.phoneScrubber.addEventListener('pointercancel', endScrub);

    // ========================================================================
    // CARROUSEL SWIPEN, SLEPEN, KLIKKEN OP ZIJKANTEN & TRACKPAD SCROLLEN
    // ========================================================================
    const getSlideSpacingPx = () => Math.min(window.innerWidth * 0.298, 442);

    this.carouselStage.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (typeof soundEngine !== 'undefined') soundEngine.unlock();
      clearTimeout(this.wheelSnapTimeout);
      this.isDraggingCarousel = true;
      this.dragStartX = e.clientX;
      this.dragStartPos = this.carouselPos;
      this.dragDistance = 0;
      this.lastDragX = e.clientX;
      this.lastDragTime = performance.now();
      this.dragVelocity = 0;
      this.carouselStage.setPointerCapture(e.pointerId);
    });

    this.carouselStage.addEventListener('pointermove', (e) => {
      if (!this.isDraggingCarousel) return;
      const now = performance.now();
      const dt = Math.max(1, now - this.lastDragTime);
      const spacing = getSlideSpacingPx();

      const dxTotal = e.clientX - this.dragStartX;
      const dxStep = e.clientX - this.lastDragX;
      this.dragDistance = Math.abs(dxTotal);

      this.carouselPos = this.dragStartPos - dxTotal / spacing;
      this.carouselTargetPos = this.carouselPos;
      this.dragVelocity = -(dxStep / spacing) / (dt / 16.67);

      this.lastDragX = e.clientX;
      this.lastDragTime = now;
    });

    const endCarouselDrag = (e) => {
      if (!this.isDraggingCarousel) return;
      this.isDraggingCarousel = false;
      if (e && e.pointerId !== undefined && this.carouselStage.hasPointerCapture(e.pointerId)) {
        this.carouselStage.releasePointerCapture(e.pointerId);
      }

      // Klik op linker- of rechterfoto schuift er direct naartoe
      if (this.dragDistance < 8 && e && typeof e.clientX === 'number') {
        const vw = window.innerWidth;
        if (e.clientX < vw * 0.34) {
          this.carouselTargetPos = Math.round(this.carouselPos) - 1;
          return;
        } else if (e.clientX > vw * 0.66) {
          this.carouselTargetPos = Math.round(this.carouselPos) + 1;
          return;
        }
      }

      // Gevoelige swipe-drempel zodat ook een rustige veeg op iPad of muis doorgaat
      const deltaFromStart = this.carouselPos - this.dragStartPos;
      const momentum = Math.max(-1.2, Math.min(1.2, this.dragVelocity * 3.8));
      let projected = this.carouselPos + momentum;

      if (Math.abs(deltaFromStart) > 0.14 && Math.round(projected) === Math.round(this.dragStartPos)) {
        projected = this.dragStartPos + Math.sign(deltaFromStart);
      }

      this.carouselTargetPos = Math.round(projected);
    };

    this.carouselStage.addEventListener('pointerup', endCarouselDrag);
    this.carouselStage.addEventListener('pointercancel', endCarouselDrag);

    // Trackpad & muiswiel: vangt ook zachte MacBook-swipes netjes op
    this.carouselStage.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (typeof soundEngine !== 'undefined') soundEngine.unlock();
      const spacing = getSlideSpacingPx();
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;

      this.carouselTargetPos += delta / (spacing * 1.15);
      this.wheelDeltaAccum += delta;

      clearTimeout(this.wheelSnapTimeout);
      this.wheelSnapTimeout = setTimeout(() => {
        const base = Math.round(this.carouselPos);
        if (Math.abs(this.wheelDeltaAccum) > 22 && Math.round(this.carouselTargetPos) === base) {
          this.carouselTargetPos = base + Math.sign(this.wheelDeltaAccum);
        } else {
          this.carouselTargetPos = Math.round(this.carouselTargetPos);
        }
        this.wheelDeltaAccum = 0;
      }, 130);
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      if (document.activeElement === this.searchInput || document.activeElement === this.qrUrlInput) return;
      if (e.key === 'ArrowLeft') {
        this.carouselTargetPos = Math.round(this.carouselTargetPos) - 1;
      }
      if (e.key === 'ArrowRight') {
        this.carouselTargetPos = Math.round(this.carouselTargetPos) + 1;
      }
      if (e.key === ' ') {
        e.preventDefault();
        this.togglePlay(true);
      }
    });

    this.switchToPhoneBtn.addEventListener('click', () => this.applyViewMode('phone'));
    this.switchToDesktopBtn.addEventListener('click', () => this.applyViewMode('desktop'));

    this.openQrBtn.addEventListener('click', () => {
      this.updateQrModalContent();
      this.qrModalBackdrop.classList.remove('ed3-hidden');
    });
    this.closeQrBtn.addEventListener('click', () => {
      this.qrModalBackdrop.classList.add('ed3-hidden');
    });
    this.qrModalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.qrModalBackdrop) {
        this.qrModalBackdrop.classList.add('ed3-hidden');
      }
    });
    this.qrUrlInput.addEventListener('input', (e) => {
      const val = e.target.value.trim();
      if (val) {
        this.qrSvgContainer.innerHTML = PureQRGenerator.generateSVG(val);
        this.updateQrHintForUrl(val);
      }
    });
  }

  applyViewMode(mode) {
    this.role = mode;
    if (mode === 'phone') {
      this.phoneView.classList.remove('ed3-hidden');
    } else {
      this.phoneView.classList.add('ed3-hidden');
    }
  }

  setupAudioHandlers() {
    this.audioEl.addEventListener('error', () => {
      this.useSynthFallback = true;
      if (this.isPlaying) {
        this.startSynthLoop();
      }
    });

    this.audioEl.addEventListener('loadedmetadata', () => {
      if (this.audioEl.duration && !Number.isNaN(this.audioEl.duration)) {
        const track = this.playlist[this.currentTrackIndex];
        track.durationSec = Math.round(this.audioEl.duration);
        track.durationLabel = this.formatTime(track.durationSec);
        this.updateProgressUI();
        this.updatePhoneTracklistStates();
      }
    });

    this.audioEl.addEventListener('loadeddata', () => {
      this.useSynthFallback = false;
      this.stopSynthLoop();
    });

    this.audioEl.addEventListener('ended', () => {
      this.handleTrackEnded();
    });

    this.progressTimer = setInterval(() => {
      if (!this.isPlaying || this.isScrubbing) return;
      const track = this.playlist[this.currentTrackIndex];
      if (!this.useSynthFallback && this.audioEl.duration && !Number.isNaN(this.audioEl.duration)) {
        this.elapsedSec = this.audioEl.currentTime;
      } else {
        this.elapsedSec += 0.25;
        if (this.elapsedSec >= track.durationSec) {
          this.handleTrackEnded();
          return;
        }
      }
      this.updateProgressUI();
    }, 250);
  }

  ensureAudioContext() {
    if (!this.audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      this.audioCtx = new AudioContextClass();

      const compressor = this.audioCtx.createDynamicsCompressor();
      compressor.threshold.value = -24;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.01;
      compressor.release.value = 0.25;

      this.masterGain = this.audioCtx.createGain();
      this.masterGain.gain.value = 0.14;

      compressor.connect(this.masterGain);
      this.masterGain.connect(this.audioCtx.destination);
      this.compressorNode = compressor;
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  startSynthLoop() {
    this.stopSynthLoop();
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    const track = this.playlist[this.currentTrackIndex];
    const beatMs = Math.round((60 / track.tempo) * 1000);
    let step = 0;
    const ratios = [1, 1.2, 1.5, 1.333];

    const playPulse = () => {
      if (!this.isPlaying || !this.useSynthFallback) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();

      osc.type = step % 4 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(track.baseFreq * ratios[step % ratios.length], now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(460, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.28, now + 0.06);
      env.gain.exponentialRampToValueAtTime(0.0001, now + (beatMs / 1000) * 0.9);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.compressorNode);

      osc.start(now);
      osc.stop(now + (beatMs / 1000));
      step++;
    };

    playPulse();
    this.synthInterval = setInterval(playPulse, beatMs);
  }

  stopSynthLoop() {
    if (this.synthInterval) {
      clearInterval(this.synthInterval);
      this.synthInterval = null;
    }
  }

  loadTrack(index, autoPlay = true, broadcast = true) {
    this.currentTrackIndex = (index + this.playlist.length) % this.playlist.length;

    // Reset carrousel-status schoon zodat swipen na het wisselen van liedje altijd werkt
    clearTimeout(this.wheelSnapTimeout);
    this.isDraggingCarousel = false;
    this.wheelDeltaAccum = 0;
    this.carouselPos = 0;
    this.carouselTargetPos = 0;
    this.lastDetentIndex = 0;
    this.elapsedSec = 0;

    const track = this.playlist[this.currentTrackIndex];
    this.stopSynthLoop();

    this.useSynthFallback = false;
    this.audioEl.src = track.audioSrc;
    this.audioEl.load();

    this.mpCoverImg.onerror = () => {
      this.mpCoverImg.onerror = null;
      this.mpCoverImg.src = track.photos[0];
    };
    this.mpCoverImg.src = track.cover;

    const marqueeSnippet = `
      <span class="ed3-mp-marquee-item">
        ${this.escapeHtml(track.title)}
        <span class="ed3-mp-marquee-artist">— ${this.escapeHtml(track.artist)}</span>
      </span>
    `;
    this.mpMarqueeTrack.innerHTML = marqueeSnippet + marqueeSnippet;

    this.renderCarousel();
    this.updatePhoneTracklistStates();
    this.updateProgressUI();

    if (autoPlay) {
      this.setPlaying(true, false);
    } else {
      this.updatePlayIcons();
    }

    if (broadcast) {
      this.broadcastState({
        type: 'SELECT_TRACK',
        trackIndex: this.currentTrackIndex,
        isPlaying: this.isPlaying
      });
    }
  }

  setPlaying(shouldPlay, broadcast = true) {
    this.isPlaying = shouldPlay;
    if (this.isPlaying) {
      if (this.role === 'desktop' || !this.isConnected) {
        const playPromise = this.audioEl.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            this.useSynthFallback = true;
            this.startSynthLoop();
          });
        }
      }
    } else {
      this.audioEl.pause();
      this.stopSynthLoop();
    }

    this.updatePlayIcons();
    this.updatePhoneTracklistStates();

    if (broadcast) {
      this.broadcastState({
        type: 'SET_PLAYING',
        isPlaying: this.isPlaying
      });
    }
  }

  togglePlay(broadcast = true) {
    this.setPlaying(!this.isPlaying, broadcast);
  }

  seekTo(seconds, broadcast = true) {
    const track = this.playlist[this.currentTrackIndex];
    this.elapsedSec = Math.max(0, Math.min(track.durationSec, seconds));
    if (!this.useSynthFallback && this.audioEl.duration && !Number.isNaN(this.audioEl.duration)) {
      this.audioEl.currentTime = this.elapsedSec;
    }
    this.updateProgressUI();

    if (broadcast) {
      this.broadcastState({
        type: 'SEEK',
        elapsedSec: this.elapsedSec
      });
    }
  }

  handleTrackEnded() {
    if (this.isShuffle) {
      let next = Math.floor(Math.random() * this.playlist.length);
      if (next === this.currentTrackIndex && this.playlist.length > 1) {
        next = (next + 1) % this.playlist.length;
      }
      this.loadTrack(next, true, true);
    } else {
      this.loadTrack(this.currentTrackIndex + 1, true, true);
    }
  }

  updatePlayIcons() {
    const pauseSvg = '<rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect>';
    const playSvg = '<polygon points="6,4 20,12 6,20"></polygon>';
    this.mpPlayIcon.innerHTML = this.isPlaying ? pauseSvg : playSvg;
    this.phonePlayIcon.innerHTML = this.isPlaying ? pauseSvg : playSvg;
  }

  updateProgressUI() {
    const track = this.playlist[this.currentTrackIndex];
    const ratio = track.durationSec > 0 ? Math.min(1, this.elapsedSec / track.durationSec) : 0;
    const pct = `${(ratio * 100).toFixed(2)}%`;

    this.phoneScrubberFill.style.width = pct;
    this.phoneScrubberThumb.style.left = pct;
    this.phoneElapsed.textContent = this.formatTime(this.elapsedSec);
    this.phoneDuration.textContent = track.durationLabel;
  }

  formatTime(sec) {
    const s = Math.floor(sec);
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
  }

  renderCarousel() {
    const track = this.playlist[this.currentTrackIndex];
    this.carouselTrack.innerHTML = '';
    this.slideNodes = [];

    track.photos.forEach((photoUrl, idx) => {
      const slide = document.createElement('div');
      slide.className = 'ed3-slide';

      const img = document.createElement('img');
      img.src = photoUrl;
      img.alt = `${track.title} — foto ${idx + 1}`;
      img.onerror = () => {
        const fallbackSvg = encodeURIComponent(
          `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">` +
          `<rect width="600" height="800" fill="#181818"/>` +
          `<rect x="28" y="28" width="544" height="744" fill="none" stroke="#444444" stroke-width="2"/>` +
          `<text x="300" y="385" fill="#ffffff" font-family="Helvetica, Arial, sans-serif" font-size="22" font-weight="bold" text-anchor="middle">#${track.number} · FOTO 0${idx + 1}</text>` +
          `<text x="300" y="420" fill="#888888" font-family="Helvetica, Arial, sans-serif" font-size="14" text-anchor="middle">${track.title.toUpperCase()}</text>` +
          `</svg>`
        );
        img.src = `data:image/svg+xml;utf8,${fallbackSvg}`;
      };

      slide.appendChild(img);
      this.carouselTrack.appendChild(slide);
      this.slideNodes.push(slide);
    });

    this.layoutCarouselSlides();
  }

  startCarouselLoop() {
    const tick = () => {
      if (!this.isDraggingCarousel) {
        const diff = this.carouselTargetPos - this.carouselPos;
        if (Math.abs(diff) > 0.0005) {
          this.carouselPos += diff * 0.16;
        } else {
          this.carouselPos = this.carouselTargetPos;
        }
      }

      const detent = Math.round(this.carouselPos);
      if (detent !== this.lastDetentIndex) {
        this.lastDetentIndex = detent;
        if (typeof soundEngine !== 'undefined') {
          soundEngine.playCarouselClick();
        }
      }

      this.layoutCarouselSlides();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  layoutCarouselSlides() {
    const total = this.slideNodes.length;
    if (total === 0) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const centerW = Math.min(vw * 0.295, 440);
    const centerH = Math.min(vh * 0.74, 660);
    const sideW = Math.min(vw * 0.265, 395);
    const sideH = Math.min(vh * 0.665, 590);
    const spacing = Math.min(vw * 0.298, 442);

    for (let idx = 0; idx < total; idx++) {
      const slide = this.slideNodes[idx];

      let offset = (idx - this.carouselPos) % total;
      if (offset > total / 2) offset -= total;
      if (offset < -total / 2) offset += total;

      const absOffset = Math.abs(offset);

      if (absOffset > 2.6) {
        slide.style.opacity = '0';
        slide.style.zIndex = '1';
        continue;
      }

      const t = Math.min(1, absOffset);
      const smoothT = t * t * (3 - 2 * t);

      const w = centerW + (sideW - centerW) * smoothT;
      const h = centerH + (sideH - centerH) * smoothT;
      const x = offset * spacing;

      let opacity = 1;
      if (absOffset <= 1) {
        opacity = 1 - 0.14 * absOffset;
      } else {
        opacity = Math.max(0, 0.86 - 0.48 * (absOffset - 1));
      }

      slide.style.width = `${w.toFixed(1)}px`;
      slide.style.height = `${h.toFixed(1)}px`;
      slide.style.transform = `translate3d(calc(-50% + ${x.toFixed(1)}px), -50%, 0)`;
      slide.style.opacity = opacity.toFixed(3);
      slide.style.zIndex = String(Math.round(10 - absOffset * 2));
    }
  }

  /* ========================================================================
     PHONE VIEW TRACKLIST (ZONDER FLIKKEREND HERTEKENEN)
     ======================================================================== */
  renderPhoneTracklist() {
    let items = this.playlist.map((track, originalIndex) => ({ track, originalIndex }));

    if (this.searchQuery) {
      items = items.filter(({ track }) =>
        track.title.toLowerCase().includes(this.searchQuery) ||
        track.artist.toLowerCase().includes(this.searchQuery) ||
        track.album.toLowerCase().includes(this.searchQuery)
      );
    }

    if (this.sortMode === 1) {
      items.sort((a, b) => a.track.title.localeCompare(b.track.title));
    } else if (this.sortMode === 2) {
      items.sort((a, b) => a.track.durationSec - b.track.durationSec);
    }

    this.phoneTracklist.innerHTML = '';
    this.trackRowNodes.clear();

    items.forEach(({ track, originalIndex }) => {
      const row = document.createElement('div');
      row.className = 'ed3-phone-track-row';

      const thumb = document.createElement('div');
      thumb.className = 'ed3-phone-track-thumb';
      const img = document.createElement('img');
      img.src = track.cover;
      img.alt = track.title;
      img.onerror = () => {
        img.onerror = null;
        img.src = track.photos[0];
      };
      thumb.appendChild(img);

      const pill = document.createElement('div');
      pill.className = 'ed3-phone-track-pill';

      const info = document.createElement('div');
      info.className = 'ed3-phone-track-info';
      info.innerHTML = `
        <div class="ed3-phone-track-title">${this.escapeHtml(track.title)}</div>
        <div class="ed3-phone-track-artist">${this.escapeHtml(track.artist)}</div>
      `;

      const right = document.createElement('div');
      right.className = 'ed3-phone-track-right';

      pill.appendChild(info);
      pill.appendChild(right);
      row.appendChild(thumb);
      row.appendChild(pill);

      row.addEventListener('click', () => {
        if (typeof soundEngine !== 'undefined') soundEngine.unlock();
        if (originalIndex === this.currentTrackIndex) {
          this.togglePlay(true);
        } else {
          this.loadTrack(originalIndex, true, true);
        }
      });

      this.phoneTracklist.appendChild(row);
      this.trackRowNodes.set(originalIndex, { row, right, track });
    });

    this.updatePhoneTracklistStates();
  }

  updatePhoneTracklistStates() {
    if (this.trackRowNodes.size === 0) {
      this.renderPhoneTracklist();
      return;
    }

    this.trackRowNodes.forEach(({ row, right, track }, originalIndex) => {
      const isActive = originalIndex === this.currentTrackIndex;
      row.classList.toggle('is-active', isActive);

      if (isActive && this.isPlaying) {
        right.innerHTML = `
          <span class="ed3-eq-bars"><span></span><span></span><span></span></span>
          <span>${track.durationLabel}</span>
        `;
      } else {
        right.innerHTML = `<span>${track.durationLabel}</span>`;
      }
    });
  }

  initSyncChannels() {
    if ('BroadcastChannel' in window) {
      this.bc = new BroadcastChannel(`twtns_ed3_${this.roomId}`);
      this.bc.onmessage = (event) => this.handleIncomingMessage(event.data);
    }

    this.loadPeerScript(() => {
      if (typeof window.Peer === 'undefined') return;
      const hostPeerId = `twtns-ed3-host-${this.roomId}`;

      if (this.role === 'desktop') {
        this.peer = new window.Peer(hostPeerId);
        this.peer.on('connection', (conn) => {
          this.activePeerConn = conn;
          this.setConnectionStatus(true);
          conn.on('data', (data) => this.handleIncomingMessage(data));
          conn.on('close', () => this.setConnectionStatus(false));

          setTimeout(() => {
            conn.send({
              type: 'SYNC_STATE',
              trackIndex: this.currentTrackIndex,
              isPlaying: this.isPlaying,
              elapsedSec: this.elapsedSec
            });
          }, 300);
        });
      } else {
        this.peer = new window.Peer();
        this.peer.on('open', () => {
          const conn = this.peer.connect(hostPeerId, { reliable: true });
          conn.on('open', () => {
            this.activePeerConn = conn;
            this.setConnectionStatus(true);
          });
          conn.on('data', (data) => this.handleIncomingMessage(data));
          conn.on('close', () => this.setConnectionStatus(false));
        });
      }
    });
  }

  loadPeerScript(callback) {
    if (typeof window.Peer !== 'undefined') {
      callback();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
    script.async = true;
    script.onload = callback;
    script.onerror = () => {};
    document.head.appendChild(script);
  }

  setConnectionStatus(connected) {
    this.isConnected = connected;
    this.connDotDesktop.classList.toggle('is-connected', connected);
    this.connDotPhone.classList.toggle('is-connected', connected);
  }

  broadcastState(payload) {
    if (this.bc) {
      this.bc.postMessage(payload);
    }
    if (this.activePeerConn && this.activePeerConn.open) {
      this.activePeerConn.send(payload);
    }
  }

  handleIncomingMessage(msg) {
    if (!msg || !msg.type) return;
    this.setConnectionStatus(true);

    if (msg.type === 'SELECT_TRACK') {
      this.loadTrack(msg.trackIndex, msg.isPlaying, false);
    } else if (msg.type === 'SET_PLAYING') {
      this.setPlaying(msg.isPlaying, false);
    } else if (msg.type === 'SEEK') {
      this.seekTo(msg.elapsedSec, false);
    } else if (msg.type === 'SYNC_STATE') {
      this.loadTrack(msg.trackIndex, msg.isPlaying, false);
      this.seekTo(msg.elapsedSec || 0, false);
    }
  }

  buildPhoneConnectUrl() {
    const url = new URL(window.location.href);
    url.searchParams.set('role', 'phone');
    url.searchParams.set('room', this.roomId);
    return url.toString();
  }

  updateQrHintForUrl(urlStr) {
    if (urlStr.startsWith('file://')) {
      this.qrHint.classList.add('is-warning');
      this.qrHint.textContent =
        'LET OP: file:// werkt niet op je gsm. Upload je map naar GitHub Pages (of gebruik VS Code Live Server met je laptop-IP) zodat je gsm de QR-code kan openen.';
    } else if (urlStr.includes('127.0.0.1') || urlStr.includes('localhost')) {
      this.qrHint.classList.add('is-warning');
      this.qrHint.textContent =
        'LET OP: 127.0.0.1 / localhost verwijst op je gsm naar je gsm zelf. Vervang dat hierboven door je laptop wifi-IP of gebruik je live GitHub Pages URL.';
    } else {
      this.qrHint.classList.remove('is-warning');
      this.qrHint.textContent =
        'Scan deze QR-code met de camera van je gsm: hij opent meteen de Phone View en koppelt live met dit scherm.';
    }
  }

  updateQrModalContent() {
    const connectUrl = this.buildPhoneConnectUrl();
    this.qrRoomLabel.textContent = `SESSIE CODE: ${this.roomId}`;
    this.qrUrlInput.value = connectUrl;
    this.qrSvgContainer.innerHTML = PureQRGenerator.generateSVG(connectUrl);
    this.updateQrHintForUrl(connectUrl);
  }

  escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.editionThreeApp = new EditionThreeController(EDITION3_PLAYLIST);
});

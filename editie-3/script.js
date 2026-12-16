/* ==========================================================================
   HIER PAS JE DE VIERKANTE FOTO OP HET GSM-SCHERMPJE AAN
   1. Sleep je foto in de map:  covers/
   2. Vul hieronder de exacte bestandsnaam in (hoofdlettergevoelig op GitHub!)
   ========================================================================== */
const GHENT_MAP_IMAGE_NAME = 'gent-kaart.jpg';

/* ==========================================================================
   EDITIE-3/SCRIPT.JS — Editie 3: Twee Schermen (Desktop + Phone View + QR)
   ========================================================================== */
class EditionThreeController {
  constructor(playlist) {
    this.playlist = playlist;
    this.currentTrackIndex = 0;
    this.currentLoadedAudioSrc = '';
    this.audioElTrackIndex = -1;
    this.isPlaying = false;
    this.isShuffle = false;
    this.hasSelectedSong = false;
    this.isExpanded = false;
    this.audioTarget = 'phone';
    this.elapsedSec = 0;
    this.pendingSeekSec = null;
    this.sortMode = 0;
    this.searchQuery = '';
    this.isScrubbing = false;
    this.lastSeekBroadcastTime = 0;
    this.lastHeartbeatTime = 0;
    this.lastTargetSwitchAt = 0;
    this.lastSliderHandledAt = 0;
    this.msgCounter = 0;
    this.seenMsgIds = new Set();
    this.hasPrimedAudio = false;
    this.isPrimingAudio = false;
    this.reconnectTimer = null;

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
    this.trackRowNodes = new Map();

    const params = new URLSearchParams(window.location.search);
    const isSmallScreen = window.innerWidth <= 768;
    this.role = params.get('role') || (isSmallScreen ? 'phone' : 'desktop');
    this.roomId = params.get('room') || this.generateRoomId();
    this.isConnected = false;

    this.audioEl = new Audio();
    this.audioEl.preload = 'auto';
    this.audioEl.setAttribute('playsinline', '');
    this.useSynthFallback = false;
    this.audioCtx = null;
    this.synthInterval = null;
    this.masterGain = null;
    this.progressTimer = null;

    this.cacheDOM();
    this.ensureUnlockBanner();
    this.loadGhentMapImage();
    this.bindEvents();
    this.setupAudioHandlers();
    this.initSyncChannels();
    this.startCarouselLoop();

    this.applyViewMode(this.role);
    this.loadTrack(0, false, false);
    this.renderPhoneTracklist();
    this.syncPhonePlayerUI();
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

  loadGhentMapImage() {
    if (!GHENT_MAP_IMAGE_NAME || !this.ghentMapCard) return;
    const rawPath = `covers/${GHENT_MAP_IMAGE_NAME}`;
    const src = typeof encodeMediaPath === 'function'
      ? encodeMediaPath(rawPath)
      : `../${rawPath.split('/').map(encodeURIComponent).join('/')}`;
    const testImg = new Image();
    testImg.onload = () => {
      this.ghentMapCard.innerHTML = `<img src="${src}" alt="Walk in Gent">`;
    };
    testImg.src = src;
  }

  ensureUnlockBanner() {
    const cluster = document.querySelector('.ed3-top-right-cluster');
    if (!cluster) return;
    let btn = document.getElementById('ed3AudioUnlockBtn');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'ed3AudioUnlockBtn';
      btn.className = 'ed3-audio-unlock-btn ed3-hidden';
      btn.textContent = 'KLIK HIER VOOR AUDIO OP LAPTOP';
      cluster.appendChild(btn);
    }
    this.audioUnlockBtn = btn;
    this.audioUnlockBtn.addEventListener('click', () => {
      if (typeof soundEngine !== 'undefined') soundEngine.unlock();
      this.hasPrimedAudio = true;
      this.audioUnlockBtn.classList.add('ed3-hidden');
      this.syncLocalAudioPlayback();
    });
  }

  setUnlockBannerVisible(visible) {
    if (!this.audioUnlockBtn) return;
    this.audioUnlockBtn.classList.toggle('ed3-hidden', !(visible && this.role === 'desktop'));
  }

  primeDesktopAudio() {
    if (this.role !== 'desktop' || this.hasPrimedAudio || this.isPrimingAudio || this.isPlaying) return;
    if (!this.audioEl || !this.audioEl.src) return;
    this.isPrimingAudio = true;
    const prevMuted = this.audioEl.muted;
    this.audioEl.muted = true;
    const p = this.audioEl.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        this.hasPrimedAudio = true;
        this.isPrimingAudio = false;
        this.setUnlockBannerVisible(false);
        if (!this.isPlaying || !this.shouldPlayAudioHere()) {
          this.audioEl.pause();
          if (this.elapsedSec === 0) {
            try { this.audioEl.currentTime = 0; } catch (e) {}
          }
        }
        this.audioEl.muted = prevMuted;
      }).catch(() => {
        this.isPrimingAudio = false;
        this.audioEl.muted = prevMuted;
      });
    } else {
      this.isPrimingAudio = false;
      this.audioEl.muted = prevMuted;
    }
  }

  shouldPlayAudioHere() {
    if (!this.isConnected) return true;
    return this.role === this.audioTarget;
  }

  getAccurateCurrentTime() {
    if (this.shouldPlayAudioHere() && !this.useSynthFallback && this.audioEl.duration && !Number.isNaN(this.audioEl.duration) && !this.audioEl.paused) {
      return this.audioEl.currentTime;
    }
    return this.elapsedSec;
  }

  cacheDOM() {
    this.desktopView = document.getElementById('ed3DesktopView');
    this.phoneView = document.getElementById('ed3PhoneView');

    // Desktop mini-player & carrousel
    this.mpPlayBtn = document.getElementById('ed3MpPlayBtn');
    this.mpPlayIcon = document.getElementById('ed3MpPlayIcon');
    this.mpCoverImg = document.getElementById('ed3MpCoverImg');
    this.mpMarqueeTrack = document.getElementById('ed3MpMarqueeTrack');
    this.connDotDesktop = document.getElementById('ed3ConnDotDesktop');

    this.carouselStage = document.getElementById('ed3CarouselStage');
    this.carouselTrack = document.getElementById('ed3CarouselTrack');

    // QR & view switches
    this.openQrBtn = document.getElementById('ed3OpenQrBtn');
    this.closeQrBtn = document.getElementById('ed3CloseQrBtn');
    this.qrModalBackdrop = document.getElementById('ed3QrModalBackdrop');
    this.qrSvgContainer = document.getElementById('ed3QrSvgContainer');
    this.qrRoomLabel = document.getElementById('ed3QrRoomLabel');
    this.qrUrlInput = document.getElementById('ed3QrUrlInput');
    this.qrHint = document.getElementById('ed3QrHint');
    this.switchToPhoneBtn = document.getElementById('ed3SwitchToPhoneBtn');
    this.switchToDesktopBtn = document.getElementById('ed3SwitchToDesktopBtn');

    // Phone View (Stand 1, 2 & 3)
    this.connDotPhone = document.getElementById('ed3ConnDotPhone');
    this.ghentMapCard = document.getElementById('ghentMapCard');
    this.searchInput = document.getElementById('searchInput');
    this.sortBtn = document.getElementById('sortBtn');
    this.shuffleBtn = document.getElementById('shuffleBtn');
    this.bigPlayBtn = document.getElementById('bigPlayBtn');
    this.bigPlayIcon = document.getElementById('bigPlayIcon');
    this.tracklistEl = document.getElementById('tracklist');

    this.miniBar = document.getElementById('bottomMiniBar');
    this.miniOpenSheetArea = document.getElementById('miniOpenSheetArea');
    this.miniCover = document.getElementById('miniCover');
    this.miniSongTitle = document.getElementById('miniSongTitle');
    this.miniSongArtist = document.getElementById('miniSongArtist');
    this.miniPlayBtn = document.getElementById('miniPlayBtn');
    this.miniPlayIcon = document.getElementById('miniPlayIcon');
    this.miniScrubber = document.getElementById('miniScrubber');
    this.miniScrubberFill = document.getElementById('miniScrubberFill');
    this.miniScrubberThumb = document.getElementById('miniScrubberThumb');
    this.miniElapsed = document.getElementById('miniElapsed');
    this.miniDuration = document.getElementById('miniDuration');

    this.expandedSheet = document.getElementById('expandedSheet');
    this.sheetCoverBox = document.getElementById('sheetCoverBox');
    this.sheetCoverImg = document.getElementById('sheetCoverImg');
    this.sheetCoverText = document.getElementById('sheetCoverText');
    this.sheetCollapseBtn = document.getElementById('sheetCollapseBtn');
    this.sheetSongTitle = document.getElementById('sheetSongTitle');
    this.sheetSongArtist = document.getElementById('sheetSongArtist');
    this.prevTrackBtn = document.getElementById('prevTrackBtn');
    this.nextTrackBtn = document.getElementById('nextTrackBtn');
    this.sheetPlayBtn = document.getElementById('sheetPlayBtn');
    this.sheetPlayIcon = document.getElementById('sheetPlayIcon');
    this.sheetScrubber = document.getElementById('sheetScrubber');
    this.sheetScrubberFill = document.getElementById('sheetScrubberFill');
    this.sheetScrubberThumb = document.getElementById('sheetScrubberThumb');
    this.sheetElapsed = document.getElementById('sheetElapsed');
    this.sheetDuration = document.getElementById('sheetDuration');
  }

  bindEvents() {
    document.addEventListener('pointerdown', () => {
      if (this.role === 'desktop') {
        this.primeDesktopAudio();
      }
    }, { passive: true });

    this.mpPlayBtn.addEventListener('click', () => {
      if (typeof soundEngine !== 'undefined') soundEngine.unlock();
      this.hasPrimedAudio = true;
      this.hasSelectedSong = true;
      this.togglePlay(true);
    });

    this.bigPlayBtn.addEventListener('click', () => {
      if (typeof soundEngine !== 'undefined') soundEngine.unlock();
      if (!this.hasSelectedSong) {
        this.hasSelectedSong = true;
        this.isExpanded = false;
        this.isPlaying = true;
        this.syncLocalAudioPlayback();
        this.broadcastState({
          type: 'SELECT_TRACK',
          trackIndex: this.currentTrackIndex,
          elapsedSec: this.elapsedSec,
          isPlaying: true,
          audioTarget: this.audioTarget
        });
      } else {
        this.togglePlay(true);
      }
      this.syncPhonePlayerUI();
    });

    this.miniPlayBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (typeof soundEngine !== 'undefined') soundEngine.unlock();
      this.togglePlay(true);
    });

    this.miniOpenSheetArea.addEventListener('click', (e) => {
      if (e.target.closest('[data-device-slider]') || e.target.closest('#miniPlayBtn')) return;
      this.setExpanded(true);
    });

    // GSM (links) / LAPTOP (rechts) slider: tikken én vegen
    document.querySelectorAll('[data-device-slider]').forEach((sliderEl) => {
      let downX = 0;
      let isSliding = false;

      sliderEl.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        isSliding = true;
        downX = e.clientX;
        if (sliderEl.setPointerCapture) {
          try { sliderEl.setPointerCapture(e.pointerId); } catch (err) {}
        }
      });

      sliderEl.addEventListener('pointerup', (e) => {
        if (!isSliding) return;
        isSliding = false;
        e.stopPropagation();
        e.preventDefault();
        if (sliderEl.hasPointerCapture && sliderEl.hasPointerCapture(e.pointerId)) {
          try { sliderEl.releasePointerCapture(e.pointerId); } catch (err) {}
        }
        if (typeof soundEngine !== 'undefined') soundEngine.unlock();
        this.lastSliderHandledAt = performance.now();

        const dx = e.clientX - downX;
        let nextTarget;
        if (Math.abs(dx) > 10) {
          nextTarget = dx > 0 ? 'laptop' : 'phone';
        } else {
          const rect = sliderEl.getBoundingClientRect();
          nextTarget = (e.clientX - rect.left) > rect.width * 0.5 ? 'laptop' : 'phone';
        }
        this.setAudioTarget(nextTarget, true);
      });

      sliderEl.addEventListener('pointercancel', (e) => {
        isSliding = false;
        if (sliderEl.hasPointerCapture && sliderEl.hasPointerCapture(e.pointerId)) {
          try { sliderEl.releasePointerCapture(e.pointerId); } catch (err) {}
        }
      });

      sliderEl.addEventListener('click', (e) => {
        e.stopPropagation();
        if (performance.now() - this.lastSliderHandledAt < 350) return;
        if (typeof soundEngine !== 'undefined') soundEngine.unlock();
        const rect = sliderEl.getBoundingClientRect();
        this.setAudioTarget((e.clientX - rect.left) > rect.width * 0.5 ? 'laptop' : 'phone', true);
      });
    });

    this.sheetCollapseBtn.addEventListener('click', () => this.setExpanded(false));
    this.sheetCoverBox.addEventListener('click', () => this.setExpanded(false));
    this.sheetPlayBtn.addEventListener('click', () => {
      if (typeof soundEngine !== 'undefined') soundEngine.unlock();
      this.togglePlay(true);
    });
    this.prevTrackBtn.addEventListener('click', () => {
      if (typeof soundEngine !== 'undefined') soundEngine.unlock();
      this.prevSong(true);
    });
    this.nextTrackBtn.addEventListener('click', () => {
      if (typeof soundEngine !== 'undefined') soundEngine.unlock();
      this.nextSong(true);
    });

    this.shuffleBtn.addEventListener('click', () => {
      this.isShuffle = !this.isShuffle;
      this.shuffleBtn.classList.toggle('active', this.isShuffle);
      this.broadcastState({ type: 'SET_SHUFFLE', isShuffle: this.isShuffle });
    });

    this.searchInput.addEventListener('input', (e) => {
      this.searchQuery = e.target.value.trim().toLowerCase();
      this.renderPhoneTracklist();
    });

    this.sortBtn.addEventListener('click', () => {
      this.sortMode = (this.sortMode + 1) % 3;
      const labels = ['SORT', 'A–Z', 'DUUR'];
      this.sortBtn.textContent = labels[this.sortMode];
      this.renderPhoneTracklist();
    });

    this.attachScrubber(this.miniScrubber);
    this.attachScrubber(this.sheetScrubber);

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
      if (typeof soundEngine !== 'undefined') soundEngine.unlock();
      this.primeDesktopAudio();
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

  attachScrubber(el) {
    const applyX = (clientX, broadcastNow) => {
      const rect = el.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const track = this.playlist[this.currentTrackIndex];
      this.seekTo(ratio * track.durationSec, broadcastNow);
    };

    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.isScrubbing = true;
      el.setPointerCapture(e.pointerId);
      applyX(e.clientX, true);
    });

    el.addEventListener('pointermove', (e) => {
      if (!this.isScrubbing) return;
      const now = performance.now();
      const shouldSend = (now - this.lastSeekBroadcastTime) > 120;
      if (shouldSend) this.lastSeekBroadcastTime = now;
      applyX(e.clientX, shouldSend);
    });

    const stop = (e) => {
      if (!this.isScrubbing) return;
      this.isScrubbing = false;
      if (e && el.hasPointerCapture(e.pointerId)) {
        el.releasePointerCapture(e.pointerId);
      }
      this.broadcastState({ type: 'SEEK', elapsedSec: this.elapsedSec });
    };
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointercancel', stop);
  }

  applyViewMode(mode) {
    this.role = mode;
    if (mode === 'phone') {
      this.phoneView.classList.remove('ed3-hidden');
    } else {
      this.phoneView.classList.add('ed3-hidden');
    }
    this.syncLocalAudioPlayback();
  }

  setExpanded(expanded) {
    this.isExpanded = expanded;
    this.syncPhonePlayerUI();
  }

  setAudioTarget(target, broadcast = true) {
    const normalized = target === 'laptop' ? 'laptop' : 'phone';
    if (normalized === this.audioTarget) return;

    const currentExactTime = this.getAccurateCurrentTime();
    this.elapsedSec = currentExactTime;
    this.pendingSeekSec = currentExactTime;
    this.audioTarget = normalized;
    this.lastTargetSwitchAt = performance.now();

    if (broadcast) {
      this.broadcastState({
        type: 'SET_AUDIO_TARGET',
        audioTarget: this.audioTarget,
        trackIndex: this.currentTrackIndex,
        elapsedSec: currentExactTime,
        isPlaying: this.isPlaying
      });
    }

    this.syncLocalAudioPlayback();
    this.syncPhonePlayerUI();
  }

  applyPendingSeekIfReady() {
    if (this.pendingSeekSec === null) return;
    if (this.audioEl.readyState >= 1 && this.audioEl.duration && !Number.isNaN(this.audioEl.duration)) {
      const clamped = Math.max(0, Math.min(Math.max(0, this.audioEl.duration - 0.1), this.pendingSeekSec));
      this.pendingSeekSec = null;
      if (Math.abs(this.audioEl.currentTime - clamped) > 0.35) {
        try {
          this.audioEl.currentTime = clamped;
        } catch (e) {}
      }
    }
  }

  setupAudioHandlers() {
    this.audioEl.addEventListener('error', () => {
      if (!this.audioEl.src || this.isPrimingAudio) return;
      this.useSynthFallback = true;
      if (this.isPlaying && this.shouldPlayAudioHere()) {
        this.startSynthLoop();
      }
    });

    this.audioEl.addEventListener('loadedmetadata', () => {
      if (this.audioElTrackIndex !== this.currentTrackIndex) return;
      if (this.audioEl.duration && !Number.isNaN(this.audioEl.duration)) {
        const track = this.playlist[this.currentTrackIndex];
        track.durationSec = Math.round(this.audioEl.duration);
        track.durationLabel = this.formatTime(track.durationSec);
        if (this.pendingSeekSec !== null) {
          this.applyPendingSeekIfReady();
        } else if (this.isPlaying && this.shouldPlayAudioHere() && this.elapsedSec > 1 && Math.abs(this.audioEl.currentTime - this.elapsedSec) > 0.8) {
          try {
            this.audioEl.currentTime = Math.min(this.elapsedSec, Math.max(0, this.audioEl.duration - 0.1));
          } catch (e) {}
        }
        this.updateScrubberUI();
      }
    });

    this.audioEl.addEventListener('canplay', () => {
      if (this.audioElTrackIndex !== this.currentTrackIndex) return;
      this.useSynthFallback = false;
      this.stopSynthLoop();
      if (this.pendingSeekSec !== null) {
        this.applyPendingSeekIfReady();
      }
      if (!this.isPrimingAudio && this.isPlaying && this.shouldPlayAudioHere() && this.audioEl.paused) {
        this.syncLocalAudioPlayback();
      }
    });

    this.audioEl.addEventListener('ended', () => {
      if (!this.shouldPlayAudioHere()) return;
      this.nextSong(true);
    });

    this.progressTimer = setInterval(() => {
      if (!this.isPlaying || this.isScrubbing) return;
      const track = this.playlist[this.currentTrackIndex];

      if (this.shouldPlayAudioHere()) {
        if (!this.useSynthFallback && this.audioEl.duration && !Number.isNaN(this.audioEl.duration) && !this.audioEl.paused) {
          this.elapsedSec = this.audioEl.currentTime;
        } else if (this.useSynthFallback) {
          this.elapsedSec += 0.25;
          if (this.elapsedSec >= track.durationSec) {
            this.nextSong(true);
            return;
          }
        }

        const now = performance.now();
        if (this.isConnected && now - this.lastHeartbeatTime > 500) {
          this.lastHeartbeatTime = now;
          this.broadcastState({
            type: 'SYNC_TIME',
            trackIndex: this.currentTrackIndex,
            elapsedSec: this.elapsedSec,
            audioTarget: this.audioTarget
          });
        }
      } else {
        this.elapsedSec = Math.min(track.durationSec, this.elapsedSec + 0.25);
      }

      this.updateScrubberUI();
    }, 250);
  }

  syncLocalAudioPlayback() {
    if (this.isPlaying && this.shouldPlayAudioHere()) {
      this.isPrimingAudio = false;
      this.audioEl.muted = false;
      if (!this.useSynthFallback) {
        if (this.pendingSeekSec === null && this.audioEl.readyState >= 1 && this.audioEl.duration && !Number.isNaN(this.audioEl.duration)) {
          if (Math.abs(this.audioEl.currentTime - this.elapsedSec) > 0.5) {
            try {
              this.audioEl.currentTime = Math.max(0, Math.min(Math.max(0, this.audioEl.duration - 0.1), this.elapsedSec));
            } catch (e) {}
          }
        } else {
          this.applyPendingSeekIfReady();
        }

        const playPromise = this.audioEl.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise.then(() => {
            this.hasPrimedAudio = true;
            this.setUnlockBannerVisible(false);
            if (!this.isPlaying || !this.shouldPlayAudioHere()) {
              this.audioEl.pause();
            }
          }).catch((err) => {
            if (!err) return;
            if (err.name === 'NotAllowedError') {
              if (this.role === 'desktop') {
                this.setUnlockBannerVisible(true);
              }
            } else if (err.name !== 'AbortError') {
              this.useSynthFallback = true;
              this.startSynthLoop();
            }
          });
        }
      } else {
        this.startSynthLoop();
      }
    } else {
      this.setUnlockBannerVisible(false);
      this.audioEl.pause();
      this.stopSynthLoop();
    }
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
      if (!this.isPlaying || !this.useSynthFallback || !this.shouldPlayAudioHere()) return;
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

  loadTrack(index, autoPlay = true, broadcast = true, startAtSec = 0) {
    this.currentTrackIndex = (index + this.playlist.length) % this.playlist.length;

    clearTimeout(this.wheelSnapTimeout);
    this.isDraggingCarousel = false;
    this.wheelDeltaAccum = 0;
    this.carouselPos = 0;
    this.carouselTargetPos = 0;
    this.lastDetentIndex = 0;
    this.elapsedSec = Math.max(0, startAtSec);
    this.pendingSeekSec = this.elapsedSec > 0 ? this.elapsedSec : null;

    const track = this.playlist[this.currentTrackIndex];
    this.stopSynthLoop();

    if (this.currentLoadedAudioSrc !== track.audioSrc) {
      this.useSynthFallback = false;
      this.currentLoadedAudioSrc = track.audioSrc;
      this.audioElTrackIndex = this.currentTrackIndex;
      this.audioEl.src = track.audioSrc;
      this.audioEl.load();
    } else if (this.audioEl.readyState >= 1 && this.audioEl.duration && !Number.isNaN(this.audioEl.duration)) {
      try {
        this.audioEl.currentTime = Math.min(this.elapsedSec, Math.max(0, this.audioEl.duration - 0.1));
      } catch (e) {}
      this.pendingSeekSec = null;
    }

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

    if (autoPlay) {
      this.isPlaying = true;
    }
    this.syncLocalAudioPlayback();
    this.syncPhonePlayerUI();
    this.updateTracklistActiveStates();

    if (broadcast) {
      this.broadcastState({
        type: 'SELECT_TRACK',
        trackIndex: this.currentTrackIndex,
        elapsedSec: this.elapsedSec,
        isPlaying: this.isPlaying,
        audioTarget: this.audioTarget
      });
    }
  }

  selectSongFromPhone(idx) {
    if (idx === this.currentTrackIndex && this.hasSelectedSong) {
      this.togglePlay(true);
      return;
    }
    this.hasSelectedSong = true;
    this.loadTrack(idx, true, true, 0);
  }

  prevSong(broadcast = true) {
    this.hasSelectedSong = true;
    this.loadTrack(this.currentTrackIndex - 1, true, broadcast, 0);
  }

  nextSong(broadcast = true) {
    this.hasSelectedSong = true;
    if (this.isShuffle) {
      let next = Math.floor(Math.random() * this.playlist.length);
      if (next === this.currentTrackIndex && this.playlist.length > 1) {
        next = (next + 1) % this.playlist.length;
      }
      this.loadTrack(next, true, broadcast, 0);
    } else {
      this.loadTrack(this.currentTrackIndex + 1, true, broadcast, 0);
    }
  }

  setPlaying(shouldPlay, broadcast = true) {
    this.isPlaying = shouldPlay;
    if (!shouldPlay) {
      this.elapsedSec = this.getAccurateCurrentTime();
    }
    this.syncLocalAudioPlayback();
    this.syncPhonePlayerUI();

    if (broadcast) {
      this.broadcastState({
        type: 'SET_PLAYING',
        isPlaying: this.isPlaying,
        elapsedSec: this.elapsedSec
      });
    }
  }

  togglePlay(broadcast = true) {
    this.setPlaying(!this.isPlaying, broadcast);
  }

  seekTo(seconds, broadcast = true) {
    const track = this.playlist[this.currentTrackIndex];
    this.elapsedSec = Math.max(0, Math.min(track.durationSec, seconds));
    if (this.shouldPlayAudioHere() && !this.useSynthFallback && this.audioEl.readyState >= 1 && this.audioEl.duration && !Number.isNaN(this.audioEl.duration)) {
      try {
        this.audioEl.currentTime = Math.min(this.elapsedSec, Math.max(0, this.audioEl.duration - 0.1));
      } catch (e) {}
    } else {
      this.pendingSeekSec = this.elapsedSec;
    }
    this.updateScrubberUI();

    if (broadcast) {
      this.broadcastState({
        type: 'SEEK',
        elapsedSec: this.elapsedSec
      });
    }
  }

  syncPhonePlayerUI() {
    const track = this.playlist[this.currentTrackIndex];
    const num = String(track.number).padStart(2, '0');
    const isLaptop = this.audioTarget === 'laptop';

    this.miniBar.classList.toggle('visible', this.hasSelectedSong && !this.isExpanded);
    this.expandedSheet.classList.toggle('open', this.hasSelectedSong && this.isExpanded);

    this.phoneView.classList.toggle('has-mini', this.hasSelectedSong && !this.isExpanded);
    this.phoneView.classList.toggle('has-expanded', this.hasSelectedSong && this.isExpanded);

    this.shuffleBtn.classList.toggle('active', this.isShuffle);

    document.querySelectorAll('[data-device-slider]').forEach((sliderEl) => {
      sliderEl.classList.toggle('is-laptop', isLaptop);
      sliderEl.querySelectorAll('.device-slot-btn').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.device === this.audioTarget);
      });
    });

    if (this.miniCover.dataset.cover !== track.cover) {
      this.miniCover.dataset.cover = track.cover;
      this.miniCover.innerHTML = '';
      const img = document.createElement('img');
      img.src = track.cover;
      img.alt = track.title;
      img.onerror = () => {
        img.onerror = () => {
          img.onerror = null;
          this.miniCover.textContent = num;
        };
        img.src = track.photos[0];
      };
      this.miniCover.appendChild(img);
    }
    this.miniSongTitle.textContent = track.title.toUpperCase();
    this.miniSongArtist.textContent = track.artist.toUpperCase();

    if (this.sheetCoverImg.dataset.cover !== track.cover) {
      this.sheetCoverImg.dataset.cover = track.cover;
      this.sheetCoverImg.style.display = 'block';
      this.sheetCoverText.style.display = 'none';
      this.sheetCoverImg.onerror = () => {
        this.sheetCoverImg.onerror = () => {
          this.sheetCoverImg.onerror = null;
          this.sheetCoverImg.style.display = 'none';
          this.sheetCoverText.style.display = 'block';
          this.sheetCoverText.textContent = `COVER ${num}\n${track.title.toUpperCase()}`;
        };
        this.sheetCoverImg.src = track.photos[0];
      };
      this.sheetCoverImg.src = track.cover;
    }
    this.sheetSongTitle.textContent = track.title.toUpperCase();
    this.sheetSongArtist.textContent = track.artist.toUpperCase();

    const pauseSvg = '<rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect>';
    const playSvg = '<polygon points="6,4 20,12 6,20"></polygon>';
    const iconSvg = this.isPlaying ? pauseSvg : playSvg;

    this.mpPlayIcon.innerHTML = iconSvg;
    this.bigPlayIcon.innerHTML = iconSvg;
    this.miniPlayIcon.innerHTML = iconSvg;
    this.sheetPlayIcon.innerHTML = iconSvg;

    this.updateScrubberUI();
  }

  formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${Math.floor(s / 60)}:${s % 60 < 10 ? '0' : ''}${s % 60}`;
  }

  updateScrubberUI() {
    const track = this.playlist[this.currentTrackIndex];
    const ratio = track.durationSec > 0 ? Math.min(1, this.elapsedSec / track.durationSec) : 0;
    const pct = `${(ratio * 100).toFixed(2)}%`;
    const elapsedStr = this.formatTime(this.elapsedSec);

    this.miniScrubberFill.style.width = pct;
    this.miniScrubberThumb.style.left = pct;
    this.miniElapsed.textContent = elapsedStr;
    this.miniDuration.textContent = track.durationLabel;

    this.sheetScrubberFill.style.width = pct;
    this.sheetScrubberThumb.style.left = pct;
    this.sheetElapsed.textContent = elapsedStr;
    this.sheetDuration.textContent = track.durationLabel;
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

  renderPhoneTracklist() {
    let items = this.playlist.map((track, idx) => ({ track, idx }));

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

    this.tracklistEl.innerHTML = '';
    this.trackRowNodes.clear();

    items.forEach(({ track, idx }) => {
      const row = document.createElement('div');
      row.className = 'track-row';

      const thumb = document.createElement('div');
      thumb.className = 'track-thumb';
      const img = document.createElement('img');
      img.src = track.cover;
      img.alt = track.title;
      img.onerror = () => {
        img.onerror = () => {
          img.onerror = null;
          thumb.textContent = String(track.number).padStart(2, '0');
        };
        img.src = track.photos[0];
      };
      thumb.appendChild(img);

      const pill = document.createElement('div');
      pill.className = 'track-pill';
      pill.innerHTML = `
        <span class="track-title">${this.escapeHtml(track.title)}</span>
        <span class="track-artist">${this.escapeHtml(track.artist)}</span>
      `;

      row.appendChild(thumb);
      row.appendChild(pill);
      row.addEventListener('click', () => {
        if (typeof soundEngine !== 'undefined') soundEngine.unlock();
        this.selectSongFromPhone(idx);
      });

      this.tracklistEl.appendChild(row);
      this.trackRowNodes.set(idx, row);
    });

    this.updateTracklistActiveStates();
  }

  updateTracklistActiveStates() {
    this.trackRowNodes.forEach((row, idx) => {
      row.classList.toggle('is-current', this.hasSelectedSong && idx === this.currentTrackIndex);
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
          if (this.activePeerConn && this.activePeerConn !== conn) {
            try { this.activePeerConn.close(); } catch (e) {}
          }
          this.activePeerConn = conn;
          const sendInitial = () => {
            this.setConnectionStatus(true);
            conn.send({
              type: 'SYNC_STATE',
              msgId: `desktop_init_${Date.now()}_${++this.msgCounter}`,
              senderRole: this.role,
              trackIndex: this.currentTrackIndex,
              isPlaying: this.isPlaying,
              elapsedSec: this.getAccurateCurrentTime(),
              audioTarget: this.audioTarget,
              isShuffle: this.isShuffle,
              hasSelectedSong: this.hasSelectedSong
            });
          };

          if (conn.open) {
            sendInitial();
          } else {
            conn.on('open', sendInitial);
          }

          conn.on('data', (data) => this.handleIncomingMessage(data));
          conn.on('close', () => {
            if (this.activePeerConn === conn) {
              this.setConnectionStatus(false);
            }
          });
        });
        this.peer.on('error', () => {});
      } else {
        this.connectPhonePeer(hostPeerId);
      }
    });
  }

  connectPhonePeer(hostPeerId) {
    if (typeof window.Peer === 'undefined') return;
    if (this.peer && !this.peer.destroyed) {
      try { this.peer.destroy(); } catch (e) {}
    }
    this.peer = new window.Peer();
    this.peer.on('open', () => {
      const conn = this.peer.connect(hostPeerId, { reliable: true });
      conn.on('open', () => {
        this.activePeerConn = conn;
        this.setConnectionStatus(true);
      });
      conn.on('data', (data) => this.handleIncomingMessage(data));
      conn.on('close', () => {
        if (this.activePeerConn === conn) {
          this.setConnectionStatus(false);
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = setTimeout(() => {
            if (this.role === 'phone' && !this.isConnected) {
              this.connectPhonePeer(hostPeerId);
            }
          }, 2500);
        }
      });
    });
    this.peer.on('error', () => {});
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
    this.syncLocalAudioPlayback();
  }

  broadcastState(payload) {
    const packet = {
      ...payload,
      msgId: `${this.role}_${Date.now()}_${++this.msgCounter}`,
      senderRole: this.role,
      sentAt: Date.now()
    };
    if (this.bc) {
      this.bc.postMessage(packet);
    }
    if (this.activePeerConn && this.activePeerConn.open) {
      this.activePeerConn.send(packet);
    }
  }

  handleIncomingMessage(msg) {
    if (!msg || !msg.type) return;
    if (msg.senderRole && msg.senderRole === this.role) return;

    if (msg.msgId) {
      if (this.seenMsgIds.has(msg.msgId)) return;
      this.seenMsgIds.add(msg.msgId);
      if (this.seenMsgIds.size > 100) {
        const oldest = this.seenMsgIds.values().next().value;
        this.seenMsgIds.delete(oldest);
      }
    }

    if (!this.isConnected) {
      this.isConnected = true;
      this.connDotDesktop.classList.add('is-connected');
      this.connDotPhone.classList.add('is-connected');
    }

    if (msg.type === 'SELECT_TRACK') {
      if (msg.audioTarget) this.audioTarget = msg.audioTarget;
      this.hasSelectedSong = true;
      this.lastTargetSwitchAt = performance.now();
      this.loadTrack(msg.trackIndex, Boolean(msg.isPlaying), false, Number(msg.elapsedSec) || 0);
    } else if (msg.type === 'SET_PLAYING') {
      if (typeof msg.elapsedSec === 'number') {
        this.elapsedSec = msg.elapsedSec;
        this.pendingSeekSec = msg.elapsedSec;
      }
      this.setPlaying(Boolean(msg.isPlaying), false);
    } else if (msg.type === 'SEEK') {
      this.seekTo(Number(msg.elapsedSec) || 0, false);
    } else if (msg.type === 'SYNC_TIME') {
      if (performance.now() - this.lastTargetSwitchAt < 1500) return;
      if (msg.audioTarget && msg.audioTarget !== this.audioTarget) return;
      if (typeof msg.trackIndex === 'number' && msg.trackIndex !== this.currentTrackIndex) return;
      if (!this.shouldPlayAudioHere() && !this.isScrubbing) {
        const track = this.playlist[this.currentTrackIndex];
        this.elapsedSec = Math.max(0, Math.min(track.durationSec, Number(msg.elapsedSec) || 0));
        this.updateScrubberUI();
      }
    } else if (msg.type === 'SET_AUDIO_TARGET') {
      const nextTarget = msg.audioTarget === 'laptop' ? 'laptop' : 'phone';
      this.audioTarget = nextTarget;
      this.lastTargetSwitchAt = performance.now();

      if (typeof msg.elapsedSec === 'number') {
        this.elapsedSec = msg.elapsedSec;
        this.pendingSeekSec = msg.elapsedSec;
      }
      if (typeof msg.isPlaying === 'boolean') {
        this.isPlaying = msg.isPlaying;
      }

      if (typeof msg.trackIndex === 'number' && msg.trackIndex !== this.currentTrackIndex) {
        this.hasSelectedSong = true;
        this.loadTrack(msg.trackIndex, this.isPlaying, false, this.elapsedSec);
      } else {
        this.syncLocalAudioPlayback();
        this.syncPhonePlayerUI();
      }
    } else if (msg.type === 'SET_SHUFFLE') {
      this.isShuffle = Boolean(msg.isShuffle);
      this.shuffleBtn.classList.toggle('active', this.isShuffle);
    } else if (msg.type === 'SYNC_STATE') {
      if (msg.audioTarget) this.audioTarget = msg.audioTarget;
      if (typeof msg.isShuffle === 'boolean') this.isShuffle = msg.isShuffle;
      this.hasSelectedSong = Boolean(msg.hasSelectedSong || msg.isPlaying || msg.elapsedSec > 0 || msg.trackIndex > 0);
      const nextTrack = msg.trackIndex || 0;
      const nextTime = Number(msg.elapsedSec) || 0;
      const nextPlay = Boolean(msg.isPlaying);
      if (nextTrack !== this.currentTrackIndex || !this.currentLoadedAudioSrc) {
        this.loadTrack(nextTrack, nextPlay, false, nextTime);
      } else {
        this.elapsedSec = nextTime;
        this.pendingSeekSec = nextTime;
        this.isPlaying = nextPlay;
        this.syncLocalAudioPlayback();
        this.syncPhonePlayerUI();
      }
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

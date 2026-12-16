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
    this.reconnectTimer = null;

    // Web Audio API speler voor de laptop (voorkomt remote autoplay-blokkades)
    this.desktopAudioCtx = null;
    this.desktopGain = null;
    this.desktopSourceNode = null;
    this.desktopBuffers = new Map();
    this.desktopBufferPromises = new Map();
    this.desktopBufferFailed = new Set();
    this.desktopPlayStartCtxTime = 0;
    this.desktopPlayStartOffset = 0;
    this.desktopPlayRequestId = 0;

    // Carrousel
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
    this.role = params.get('role') || (window.innerWidth <= 768 ? 'phone' : 'desktop');
    this.roomId = params.get('room') || this.generateRoomId();
    this.isConnected = false;

    // HTML5 Audio voor gsm (en fallback voor laptop)
    this.audioEl = new Audio();
    this.audioEl.preload = 'auto';
    this.audioEl.setAttribute('playsinline', '');
    this.useSynthFallback = false;
    this.audioCtx = null;
    this.synthInterval = null;
    this.masterGain = null;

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
    return Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  }

  encodePath(rawPath) {
    if (typeof encodeMediaPath === 'function') return encodeMediaPath(rawPath);
    return `../${rawPath.split('/').map(encodeURIComponent).join('/')}`;
  }

  /* Vierkante kaartfoto: probeert automatisch veelvoorkomende extensies/mappen */
  loadGhentMapImage() {
    if (!this.ghentMapCard) return;
    const n = (GHENT_MAP_IMAGE_NAME || 'gent-kaart.jpg').trim();
    const stem = n.replace(/\.[^.]+$/, '');
    const exts = ['.jpg', '.jpeg', '.png', '.JPG', '.JPEG', '.PNG', '.webp'];
    const raw = [`covers/${n}`, n, `editie-3/${n}`, `fotos/${n}`];
    exts.forEach((e) => {
      raw.push(`covers/${stem}${e}`, `covers/${n}${e}`);
    });
    ['Gent-kaart', 'gent-map', 'gent'].forEach((alt) => {
      exts.slice(0, 3).forEach((e) => raw.push(`covers/${alt}${e}`));
    });
    const candidates = [...new Set(raw.filter(Boolean))];
    let i = 0;

    const tryNext = () => {
      if (i >= candidates.length) {
        console.warn('[Editie 3] Kaartfoto niet gevonden. Zet het bestand in covers/gent-kaart.jpg');
        return;
      }
      const src = `${this.encodePath(candidates[i++])}?v=${Date.now()}`;
      const img = new Image();
      img.onload = () => {
        this.ghentMapCard.innerHTML = `<img src="${src}" alt="Walk in Gent">`;
      };
      img.onerror = tryNext;
      img.src = src;
    };
    tryNext();
  }

  /* Zichtbare knop rechtsboven op laptop als browser audio toch nog blokkeert */
  ensureUnlockBanner() {
    const cluster = document.querySelector('.ed3-top-right-cluster');
    if (!cluster) return;
    let btn = document.getElementById('ed3AudioUnlockBtn');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'ed3AudioUnlockBtn';
      btn.className = 'ed3-audio-unlock-btn ed3-hidden';
      btn.textContent = 'KLIK VOOR AUDIO OP LAPTOP';
      btn.style.cssText = "background:#fff;color:#000;border:none;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:10px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;padding:7px 11px;border-radius:3px;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,0.6);";
      cluster.appendChild(btn);
    }
    this.audioUnlockBtn = btn;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (typeof soundEngine !== 'undefined') soundEngine.unlock();
      this.unlockDesktopAudio();
      this.setUnlockBannerVisible(false);
      this.syncLocalAudioPlayback();
    });
  }

  setUnlockBannerVisible(visible) {
    if (!this.audioUnlockBtn) return;
    this.audioUnlockBtn.classList.toggle('ed3-hidden', !(visible && this.role === 'desktop'));
  }

  ensureDesktopAudioContext() {
    if (!this.desktopAudioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.desktopAudioCtx = new AudioCtx();
      this.desktopGain = this.desktopAudioCtx.createGain();
      this.desktopGain.gain.setValueAtTime(1.0, this.desktopAudioCtx.currentTime);
      this.desktopGain.connect(this.desktopAudioCtx.destination);
    }
    return this.desktopAudioCtx;
  }

  unlockDesktopAudio() {
    if (this.role !== 'desktop') return;
    const ctx = this.ensureDesktopAudioContext();
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().then(() => {
          this.setUnlockBannerVisible(false);
          if (this.isPlaying && this.shouldPlayAudioHere() && !this.desktopSourceNode && this.audioEl.paused) {
            this.syncLocalAudioPlayback();
          }
        }).catch(() => {});
      }
      if (ctx.state === 'running') {
        try {
          const s = ctx.createBufferSource();
          s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
          s.connect(ctx.destination);
          s.start(0);
        } catch (e) {}
        this.setUnlockBannerVisible(false);
      }
    }
    this.prefetchDesktopBuffer(this.currentTrackIndex).catch(() => {});
  }

  decodeAudioBufferSafe(ctx, arrayBuffer) {
    return new Promise((resolve, reject) => {
      let done = false;
      const ok = (b) => { if (!done) { done = true; resolve(b); } };
      const fail = (err) => { if (!done) { done = true; reject(err); } };
      try {
        const res = ctx.decodeAudioData(arrayBuffer, ok, fail);
        if (res && typeof res.then === 'function') res.then(ok, fail);
      } catch (err) {
        fail(err);
      }
    });
  }

  prefetchDesktopBuffer(trackIndex) {
    if (this.role !== 'desktop') return Promise.resolve(null);
    if (this.desktopBuffers.has(trackIndex)) return Promise.resolve(this.desktopBuffers.get(trackIndex));
    if (this.desktopBufferFailed.has(trackIndex)) return Promise.reject(new Error('failed'));
    if (this.desktopBufferPromises.has(trackIndex)) return this.desktopBufferPromises.get(trackIndex);

    const ctx = this.ensureDesktopAudioContext();
    const track = this.playlist[trackIndex];
    if (!ctx || !track) return Promise.reject(new Error('missing'));

    const p = fetch(track.audioSrc)
      .then((res) => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.arrayBuffer(); })
      .then((arr) => this.decodeAudioBufferSafe(ctx, arr))
      .then((decoded) => {
        this.desktopBuffers.set(trackIndex, decoded);
        this.desktopBufferPromises.delete(trackIndex);
        track.durationSec = Math.round(decoded.duration);
        track.durationLabel = this.formatTime(track.durationSec);
        if (trackIndex === this.currentTrackIndex) this.updateScrubberUI();
        return decoded;
      })
      .catch((err) => {
        this.desktopBufferPromises.delete(trackIndex);
        this.desktopBufferFailed.add(trackIndex);
        throw err;
      });
    this.desktopBufferPromises.set(trackIndex, p);
    return p;
  }

  stopDesktopBuffer() {
    this.desktopPlayRequestId++;
    if (this.desktopSourceNode) {
      const node = this.desktopSourceNode;
      this.desktopSourceNode = null;
      node.onended = null;
      try { node.stop(); } catch (e) {}
      try { node.disconnect(); } catch (e) {}
    }
  }

  startDesktopBufferPlayback(trackIndex, startOffsetSec) {
    const ctx = this.ensureDesktopAudioContext();
    if (!ctx) { this.playHtmlAudioFallback(); return; }

    const reqId = ++this.desktopPlayRequestId;
    const requestedAt = performance.now();
    const baseOffset = Math.max(0, Number(startOffsetSec) || 0);

    const launch = (buffer) => {
      if (reqId !== this.desktopPlayRequestId || !this.isPlaying || !this.shouldPlayAudioHere() || this.currentTrackIndex !== trackIndex) return;
      const waitedSec = (performance.now() - requestedAt) / 1000;
      const offset = Math.max(0, Math.min(Math.max(0, buffer.duration - 0.1), baseOffset + (waitedSec > 0.15 ? waitedSec : 0)));

      if (this.desktopSourceNode) {
        const old = this.desktopSourceNode;
        this.desktopSourceNode = null;
        old.onended = null;
        try { old.stop(); } catch (e) {}
        try { old.disconnect(); } catch (e) {}
      }
      this.audioEl.pause();
      this.stopSynthLoop();

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(this.desktopGain);
      src.onended = () => {
        if (this.desktopSourceNode !== src) return;
        this.desktopSourceNode = null;
        if (this.isPlaying && this.shouldPlayAudioHere()) this.nextSong(true);
      };
      this.desktopSourceNode = src;
      this.desktopPlayStartCtxTime = ctx.currentTime;
      this.desktopPlayStartOffset = offset;
      this.elapsedSec = offset;
      src.start(0, offset);
      this.setUnlockBannerVisible(false);
    };

    const go = () => {
      const p = this.desktopBuffers.has(trackIndex)
        ? Promise.resolve(this.desktopBuffers.get(trackIndex))
        : this.prefetchDesktopBuffer(trackIndex);
      p.then(launch).catch(() => {
        if (reqId === this.desktopPlayRequestId && this.isPlaying && this.shouldPlayAudioHere()) {
          this.playHtmlAudioFallback();
        }
      });
    };

    if (ctx.state === 'running') {
      go();
    } else {
      ctx.resume().then(() => {
        if (reqId !== this.desktopPlayRequestId) return;
        if (ctx.state === 'running') go();
        else this.setUnlockBannerVisible(true);
      }).catch(() => {
        if (reqId === this.desktopPlayRequestId) this.setUnlockBannerVisible(true);
      });
      setTimeout(() => {
        if (reqId === this.desktopPlayRequestId && this.isPlaying && this.shouldPlayAudioHere() && ctx.state !== 'running') {
          this.setUnlockBannerVisible(true);
        }
      }, 350);
    }
  }

  shouldPlayAudioHere() {
    return !this.isConnected || this.role === this.audioTarget;
  }

  getAccurateCurrentTime() {
    if (this.shouldPlayAudioHere()) {
      if (this.role === 'desktop' && this.desktopSourceNode && this.desktopAudioCtx && this.desktopAudioCtx.state === 'running') {
        const track = this.playlist[this.currentTrackIndex];
        return Math.min(track.durationSec, Math.max(0, this.desktopPlayStartOffset + (this.desktopAudioCtx.currentTime - this.desktopPlayStartCtxTime)));
      }
      if (!this.useSynthFallback && this.audioEl.duration && !Number.isNaN(this.audioEl.duration) && !this.audioEl.paused) {
        return this.audioEl.currentTime;
      }
    }
    return this.elapsedSec;
  }

  cacheDOM() {
    const id = (k) => document.getElementById(k);
    this.desktopView = id('ed3DesktopView');
    this.phoneView = id('ed3PhoneView');
    this.mpPlayBtn = id('ed3MpPlayBtn');
    this.mpPlayIcon = id('ed3MpPlayIcon');
    this.mpCoverImg = id('ed3MpCoverImg');
    this.mpMarqueeTrack = id('ed3MpMarqueeTrack');
    this.connDotDesktop = id('ed3ConnDotDesktop');
    this.carouselStage = id('ed3CarouselStage');
    this.carouselTrack = id('ed3CarouselTrack');
    this.openQrBtn = id('ed3OpenQrBtn');
    this.closeQrBtn = id('ed3CloseQrBtn');
    this.qrModalBackdrop = id('ed3QrModalBackdrop');
    this.qrSvgContainer = id('ed3QrSvgContainer');
    this.qrRoomLabel = id('ed3QrRoomLabel');
    this.qrUrlInput = id('ed3QrUrlInput');
    this.qrHint = id('ed3QrHint');
    this.switchToPhoneBtn = id('ed3SwitchToPhoneBtn');
    this.switchToDesktopBtn = id('ed3SwitchToDesktopBtn');
    this.connDotPhone = id('ed3ConnDotPhone');
    this.ghentMapCard = id('ghentMapCard');
    this.searchInput = id('searchInput');
    this.sortBtn = id('sortBtn');
    this.shuffleBtn = id('shuffleBtn');
    this.bigPlayBtn = id('bigPlayBtn');
    this.bigPlayIcon = id('bigPlayIcon');
    this.tracklistEl = id('tracklist');
    this.miniBar = id('bottomMiniBar');
    this.miniOpenSheetArea = id('miniOpenSheetArea');
    this.miniCover = id('miniCover');
    this.miniSongTitle = id('miniSongTitle');
    this.miniSongArtist = id('miniSongArtist');
    this.miniPlayBtn = id('miniPlayBtn');
    this.miniPlayIcon = id('miniPlayIcon');
    this.miniScrubber = id('miniScrubber');
    this.miniScrubberFill = id('miniScrubberFill');
    this.miniScrubberThumb = id('miniScrubberThumb');
    this.miniElapsed = id('miniElapsed');
    this.miniDuration = id('miniDuration');
    this.expandedSheet = id('expandedSheet');
    this.sheetCoverBox = id('sheetCoverBox');
    this.sheetCoverImg = id('sheetCoverImg');
    this.sheetCoverText = id('sheetCoverText');
    this.sheetCollapseBtn = id('sheetCollapseBtn');
    this.sheetSongTitle = id('sheetSongTitle');
    this.sheetSongArtist = id('sheetSongArtist');
    this.prevTrackBtn = id('prevTrackBtn');
    this.nextTrackBtn = id('nextTrackBtn');
    this.sheetPlayBtn = id('sheetPlayBtn');
    this.sheetPlayIcon = id('sheetPlayIcon');
    this.sheetScrubber = id('sheetScrubber');
    this.sheetScrubberFill = id('sheetScrubberFill');
    this.sheetScrubberThumb = id('sheetScrubberThumb');
    this.sheetElapsed = id('sheetElapsed');
    this.sheetDuration = id('sheetDuration');
  }

  bindEvents() {
    document.addEventListener('pointerdown', () => {
      if (this.role === 'desktop') this.unlockDesktopAudio();
    }, { passive: true });

    this.mpPlayBtn.addEventListener('click', () => {
      if (typeof soundEngine !== 'undefined') soundEngine.unlock();
      this.unlockDesktopAudio();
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
        this.broadcastState({ type: 'SELECT_TRACK', trackIndex: this.currentTrackIndex, elapsedSec: this.elapsedSec, isPlaying: true, audioTarget: this.audioTarget });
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
      sliderEl.style.touchAction = 'none';
      sliderEl.style.userSelect = 'none';
      sliderEl.style.webkitUserSelect = 'none';
      let downX = 0;
      let isSliding = false;

      sliderEl.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        isSliding = true;
        downX = e.clientX;
        try { sliderEl.setPointerCapture(e.pointerId); } catch (err) {}
      });

      sliderEl.addEventListener('pointerup', (e) => {
        if (!isSliding) return;
        isSliding = false;
        e.stopPropagation();
        e.preventDefault();
        try { if (sliderEl.hasPointerCapture(e.pointerId)) sliderEl.releasePointerCapture(e.pointerId); } catch (err) {}
        if (typeof soundEngine !== 'undefined') soundEngine.unlock();
        this.lastSliderHandledAt = performance.now();
        const dx = e.clientX - downX;
        const rect = sliderEl.getBoundingClientRect();
        const target = Math.abs(dx) > 10 ? (dx > 0 ? 'laptop' : 'phone') : ((e.clientX - rect.left) > rect.width * 0.5 ? 'laptop' : 'phone');
        this.setAudioTarget(target, true);
      });

      sliderEl.addEventListener('pointercancel', (e) => {
        isSliding = false;
        try { if (sliderEl.hasPointerCapture(e.pointerId)) sliderEl.releasePointerCapture(e.pointerId); } catch (err) {}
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
      this.sortBtn.textContent = ['SORT', 'A–Z', 'DUUR'][this.sortMode];
      this.renderPhoneTracklist();
    });

    this.attachScrubber(this.miniScrubber);
    this.attachScrubber(this.sheetScrubber);

    const getSpacing = () => Math.min(window.innerWidth * 0.298, 442);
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
      const sp = getSpacing();
      this.dragDistance = Math.abs(e.clientX - this.dragStartX);
      this.carouselPos = this.dragStartPos - (e.clientX - this.dragStartX) / sp;
      this.carouselTargetPos = this.carouselPos;
      this.dragVelocity = -((e.clientX - this.lastDragX) / sp) / (dt / 16.67);
      this.lastDragX = e.clientX;
      this.lastDragTime = now;
    });
    const endDrag = (e) => {
      if (!this.isDraggingCarousel) return;
      this.isDraggingCarousel = false;
      try { if (e && this.carouselStage.hasPointerCapture(e.pointerId)) this.carouselStage.releasePointerCapture(e.pointerId); } catch (err) {}
      if (this.dragDistance < 8 && e && typeof e.clientX === 'number') {
        const vw = window.innerWidth;
        if (e.clientX < vw * 0.34) { this.carouselTargetPos = Math.round(this.carouselPos) - 1; return; }
        if (e.clientX > vw * 0.66) { this.carouselTargetPos = Math.round(this.carouselPos) + 1; return; }
      }
      const d = this.carouselPos - this.dragStartPos;
      let proj = this.carouselPos + Math.max(-1.2, Math.min(1.2, this.dragVelocity * 3.8));
      if (Math.abs(d) > 0.14 && Math.round(proj) === Math.round(this.dragStartPos)) proj = this.dragStartPos + Math.sign(d);
      this.carouselTargetPos = Math.round(proj);
    };
    this.carouselStage.addEventListener('pointerup', endDrag);
    this.carouselStage.addEventListener('pointercancel', endDrag);
    this.carouselStage.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (typeof soundEngine !== 'undefined') soundEngine.unlock();
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      this.carouselTargetPos += delta / (getSpacing() * 1.15);
      this.wheelDeltaAccum += delta;
      clearTimeout(this.wheelSnapTimeout);
      this.wheelSnapTimeout = setTimeout(() => {
        const base = Math.round(this.carouselPos);
        this.carouselTargetPos = (Math.abs(this.wheelDeltaAccum) > 22 && Math.round(this.carouselTargetPos) === base)
          ? base + Math.sign(this.wheelDeltaAccum) : Math.round(this.carouselTargetPos);
        this.wheelDeltaAccum = 0;
      }, 130);
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      if (document.activeElement === this.searchInput || document.activeElement === this.qrUrlInput) return;
      if (e.key === 'ArrowLeft') this.carouselTargetPos = Math.round(this.carouselTargetPos) - 1;
      if (e.key === 'ArrowRight') this.carouselTargetPos = Math.round(this.carouselTargetPos) + 1;
      if (e.key === ' ') { e.preventDefault(); this.togglePlay(true); }
    });

    this.switchToPhoneBtn.addEventListener('click', () => this.applyViewMode('phone'));
    this.switchToDesktopBtn.addEventListener('click', () => this.applyViewMode('desktop'));
    this.openQrBtn.addEventListener('click', () => {
      if (typeof soundEngine !== 'undefined') soundEngine.unlock();
      this.unlockDesktopAudio();
      this.updateQrModalContent();
      this.qrModalBackdrop.classList.remove('ed3-hidden');
    });
    this.closeQrBtn.addEventListener('click', () => this.qrModalBackdrop.classList.add('ed3-hidden'));
    this.qrModalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.qrModalBackdrop) this.qrModalBackdrop.classList.add('ed3-hidden');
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
    const applyX = (cx, send) => {
      const r = el.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (cx - r.left) / r.width));
      this.seekTo(ratio * this.playlist[this.currentTrackIndex].durationSec, send);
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
      const send = (now - this.lastSeekBroadcastTime) > 120;
      if (send) this.lastSeekBroadcastTime = now;
      applyX(e.clientX, send);
    });
    const stop = (e) => {
      if (!this.isScrubbing) return;
      this.isScrubbing = false;
      try { if (e && el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId); } catch (err) {}
      this.broadcastState({ type: 'SEEK', elapsedSec: this.elapsedSec });
    };
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointercancel', stop);
  }

  applyViewMode(mode) {
    this.role = mode;
    if (mode === 'phone') {
      this.phoneView.classList.remove('ed3-hidden');
      this.stopDesktopBuffer();
      this.setUnlockBannerVisible(false);
    } else {
      this.phoneView.classList.add('ed3-hidden');
      this.prefetchDesktopBuffer(this.currentTrackIndex).catch(() => {});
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
    const t = this.getAccurateCurrentTime();
    this.elapsedSec = t;
    this.pendingSeekSec = t;
    this.audioTarget = normalized;
    this.lastTargetSwitchAt = performance.now();

    if (broadcast) {
      this.broadcastState({
        type: 'SET_AUDIO_TARGET',
        audioTarget: this.audioTarget,
        trackIndex: this.currentTrackIndex,
        elapsedSec: t,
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
        try { this.audioEl.currentTime = clamped; } catch (e) {}
      }
    }
  }

  setupAudioHandlers() {
    this.audioEl.addEventListener('error', () => {
      if (!this.audioEl.src) return;
      if (this.role === 'desktop' && !this.desktopBufferFailed.has(this.currentTrackIndex)) return;
      this.useSynthFallback = true;
      if (this.isPlaying && this.shouldPlayAudioHere()) this.startSynthLoop();
    });
    this.audioEl.addEventListener('loadedmetadata', () => {
      if (this.audioElTrackIndex !== this.currentTrackIndex || !this.audioEl.duration || Number.isNaN(this.audioEl.duration)) return;
      const track = this.playlist[this.currentTrackIndex];
      track.durationSec = Math.round(this.audioEl.duration);
      track.durationLabel = this.formatTime(track.durationSec);
      if (this.role !== 'desktop') {
        if (this.pendingSeekSec !== null) this.applyPendingSeekIfReady();
        else if (this.isPlaying && this.shouldPlayAudioHere() && this.elapsedSec > 1 && Math.abs(this.audioEl.currentTime - this.elapsedSec) > 0.8) {
          try { this.audioEl.currentTime = Math.min(this.elapsedSec, Math.max(0, this.audioEl.duration - 0.1)); } catch (e) {}
        }
      }
      this.updateScrubberUI();
    });
    this.audioEl.addEventListener('canplay', () => {
      if (this.audioElTrackIndex !== this.currentTrackIndex) return;
      this.useSynthFallback = false;
      this.stopSynthLoop();
      if (this.pendingSeekSec !== null && this.role !== 'desktop') this.applyPendingSeekIfReady();
    });
    this.audioEl.addEventListener('ended', () => {
      if (!this.shouldPlayAudioHere() || (this.role === 'desktop' && this.desktopSourceNode)) return;
      this.nextSong(true);
    });

    setInterval(() => {
      if (!this.isPlaying || this.isScrubbing) return;
      const track = this.playlist[this.currentTrackIndex];
      if (this.shouldPlayAudioHere()) {
        if (this.role === 'desktop' && this.desktopSourceNode && this.desktopAudioCtx && this.desktopAudioCtx.state === 'running') {
          this.elapsedSec = Math.min(track.durationSec, Math.max(0, this.desktopPlayStartOffset + (this.desktopAudioCtx.currentTime - this.desktopPlayStartCtxTime)));
        } else if (!this.useSynthFallback && this.audioEl.duration && !Number.isNaN(this.audioEl.duration) && !this.audioEl.paused) {
          this.elapsedSec = this.audioEl.currentTime;
        } else if (this.useSynthFallback) {
          this.elapsedSec += 0.25;
          if (this.elapsedSec >= track.durationSec) { this.nextSong(true); return; }
        }
        const now = performance.now();
        if (this.isConnected && now - this.lastHeartbeatTime > 500) {
          this.lastHeartbeatTime = now;
          this.broadcastState({ type: 'SYNC_TIME', trackIndex: this.currentTrackIndex, elapsedSec: this.elapsedSec, audioTarget: this.audioTarget });
        }
      } else {
        this.elapsedSec = Math.min(track.durationSec, this.elapsedSec + 0.25);
      }
      this.updateScrubberUI();
    }, 250);
  }

  playHtmlAudioFallback() {
    this.audioEl.muted = false;
    if (this.useSynthFallback) { this.startSynthLoop(); return; }
    if (this.pendingSeekSec === null && this.audioEl.readyState >= 1 && this.audioEl.duration && !Number.isNaN(this.audioEl.duration)) {
      if (Math.abs(this.audioEl.currentTime - this.elapsedSec) > 0.5) {
        try { this.audioEl.currentTime = Math.max(0, Math.min(Math.max(0, this.audioEl.duration - 0.1), this.elapsedSec)); } catch (e) {}
      }
    } else {
      this.applyPendingSeekIfReady();
    }
    const p = this.audioEl.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        this.setUnlockBannerVisible(false);
        if (!this.isPlaying || !this.shouldPlayAudioHere()) this.audioEl.pause();
      }).catch((err) => {
        if (!err) return;
        if (err.name === 'NotAllowedError') { if (this.role === 'desktop') this.setUnlockBannerVisible(true); }
        else if (err.name !== 'AbortError') { this.useSynthFallback = true; this.startSynthLoop(); }
      });
    }
  }

  syncLocalAudioPlayback() {
    if (this.isPlaying && this.shouldPlayAudioHere()) {
      if (this.role === 'desktop') this.startDesktopBufferPlayback(this.currentTrackIndex, this.elapsedSec);
      else { this.stopDesktopBuffer(); this.playHtmlAudioFallback(); }
    } else {
      this.setUnlockBannerVisible(false);
      this.stopDesktopBuffer();
      this.audioEl.pause();
      this.stopSynthLoop();
    }
  }

  ensureAudioContext() {
    if (!this.audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.audioCtx = new AC();
      const comp = this.audioCtx.createDynamicsCompressor();
      this.masterGain = this.audioCtx.createGain();
      this.masterGain.gain.value = 0.14;
      comp.connect(this.masterGain);
      this.masterGain.connect(this.audioCtx.destination);
      this.compressorNode = comp;
    }
    if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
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
    const pulse = () => {
      if (!this.isPlaying || !this.useSynthFallback || !this.shouldPlayAudioHere()) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = step % 4 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(track.baseFreq * ratios[step % 4], now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.24, now + 0.05);
      env.gain.exponentialRampToValueAtTime(0.0001, now + (beatMs / 1000) * 0.9);
      osc.connect(env);
      env.connect(this.compressorNode);
      osc.start(now);
      osc.stop(now + beatMs / 1000);
      step++;
    };
    pulse();
    this.synthInterval = setInterval(pulse, beatMs);
  }

  stopSynthLoop() {
    if (this.synthInterval) { clearInterval(this.synthInterval); this.synthInterval = null; }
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
    this.stopDesktopBuffer();
    this.stopSynthLoop();

    if (this.currentLoadedAudioSrc !== track.audioSrc) {
      this.useSynthFallback = false;
      this.currentLoadedAudioSrc = track.audioSrc;
      this.audioElTrackIndex = this.currentTrackIndex;
      this.audioEl.src = track.audioSrc;
      this.audioEl.load();
    } else if (this.audioEl.readyState >= 1 && this.audioEl.duration && !Number.isNaN(this.audioEl.duration)) {
      try { this.audioEl.currentTime = Math.min(this.elapsedSec, Math.max(0, this.audioEl.duration - 0.1)); } catch (e) {}
      this.pendingSeekSec = null;
    }

    if (this.role === 'desktop') this.prefetchDesktopBuffer(this.currentTrackIndex).catch(() => {});

    this.mpCoverImg.onerror = () => { this.mpCoverImg.onerror = null; this.mpCoverImg.src = track.photos[0]; };
    this.mpCoverImg.src = track.cover;
    const snip = `<span class="ed3-mp-marquee-item">${this.escapeHtml(track.title)}<span class="ed3-mp-marquee-artist">— ${this.escapeHtml(track.artist)}</span></span>`;
    this.mpMarqueeTrack.innerHTML = snip + snip;

    this.renderCarousel();
    if (autoPlay) this.isPlaying = true;
    this.syncLocalAudioPlayback();
    this.syncPhonePlayerUI();
    this.updateTracklistActiveStates();

    if (broadcast) {
      this.broadcastState({ type: 'SELECT_TRACK', trackIndex: this.currentTrackIndex, elapsedSec: this.elapsedSec, isPlaying: this.isPlaying, audioTarget: this.audioTarget });
    }
  }

  selectSongFromPhone(idx) {
    if (idx === this.currentTrackIndex && this.hasSelectedSong) { this.togglePlay(true); return; }
    this.hasSelectedSong = true;
    this.loadTrack(idx, true, true, 0);
  }

  prevSong(broadcast = true) { this.hasSelectedSong = true; this.loadTrack(this.currentTrackIndex - 1, true, broadcast, 0); }

  nextSong(broadcast = true) {
    this.hasSelectedSong = true;
    if (this.isShuffle) {
      let n = Math.floor(Math.random() * this.playlist.length);
      if (n === this.currentTrackIndex && this.playlist.length > 1) n = (n + 1) % this.playlist.length;
      this.loadTrack(n, true, broadcast, 0);
    } else {
      this.loadTrack(this.currentTrackIndex + 1, true, broadcast, 0);
    }
  }

  setPlaying(shouldPlay, broadcast = true) {
    if (!shouldPlay) this.elapsedSec = this.getAccurateCurrentTime();
    this.isPlaying = shouldPlay;
    this.syncLocalAudioPlayback();
    this.syncPhonePlayerUI();
    if (broadcast) this.broadcastState({ type: 'SET_PLAYING', isPlaying: this.isPlaying, elapsedSec: this.elapsedSec });
  }

  togglePlay(broadcast = true) { this.setPlaying(!this.isPlaying, broadcast); }

  seekTo(seconds, broadcast = true) {
    const track = this.playlist[this.currentTrackIndex];
    this.elapsedSec = Math.max(0, Math.min(track.durationSec, seconds));
    if (this.shouldPlayAudioHere()) {
      if (this.role === 'desktop' && this.isPlaying) this.startDesktopBufferPlayback(this.currentTrackIndex, this.elapsedSec);
      else if (!this.useSynthFallback && this.audioEl.readyState >= 1 && this.audioEl.duration && !Number.isNaN(this.audioEl.duration)) {
        try { this.audioEl.currentTime = Math.min(this.elapsedSec, Math.max(0, this.audioEl.duration - 0.1)); } catch (e) {}
      } else this.pendingSeekSec = this.elapsedSec;
    } else {
      this.pendingSeekSec = this.elapsedSec;
    }
    this.updateScrubberUI();
    if (broadcast) this.broadcastState({ type: 'SEEK', elapsedSec: this.elapsedSec });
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

    document.querySelectorAll('[data-device-slider]').forEach((el) => {
      el.classList.toggle('is-laptop', isLaptop);
      el.querySelectorAll('.device-slot-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.device === this.audioTarget));
    });

    if (this.miniCover.dataset.cover !== track.cover) {
      this.miniCover.dataset.cover = track.cover;
      this.miniCover.innerHTML = '';
      const img = document.createElement('img');
      img.src = track.cover;
      img.alt = track.title;
      img.onerror = () => { img.onerror = () => { img.onerror = null; this.miniCover.textContent = num; }; img.src = track.photos[0]; };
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

    const icon = this.isPlaying
      ? '<rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect>'
      : '<polygon points="6,4 20,12 6,20"></polygon>';
    this.mpPlayIcon.innerHTML = icon;
    this.bigPlayIcon.innerHTML = icon;
    this.miniPlayIcon.innerHTML = icon;
    this.sheetPlayIcon.innerHTML = icon;
    this.updateScrubberUI();
  }

  formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${Math.floor(s / 60)}:${s % 60 < 10 ? '0' : ''}${s % 60}`;
  }

  updateScrubberUI() {
    const track = this.playlist[this.currentTrackIndex];
    const pct = `${((track.durationSec > 0 ? Math.min(1, this.elapsedSec / track.durationSec) : 0) * 100).toFixed(2)}%`;
    const eStr = this.formatTime(this.elapsedSec);
    this.miniScrubberFill.style.width = pct;
    this.miniScrubberThumb.style.left = pct;
    this.miniElapsed.textContent = eStr;
    this.miniDuration.textContent = track.durationLabel;
    this.sheetScrubberFill.style.width = pct;
    this.sheetScrubberThumb.style.left = pct;
    this.sheetElapsed.textContent = eStr;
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
        const fb = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#181818"/><text x="300" y="400" fill="#fff" font-family="Helvetica,sans-serif" font-size="20" text-anchor="middle">#${track.number} · FOTO 0${idx + 1}</text></svg>`);
        img.src = `data:image/svg+xml;utf8,${fb}`;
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
        this.carouselPos = Math.abs(diff) > 0.0005 ? this.carouselPos + diff * 0.16 : this.carouselTargetPos;
      }
      const detent = Math.round(this.carouselPos);
      if (detent !== this.lastDetentIndex) {
        this.lastDetentIndex = detent;
        if (typeof soundEngine !== 'undefined') soundEngine.playCarouselClick();
      }
      this.layoutCarouselSlides();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  layoutCarouselSlides() {
    const total = this.slideNodes.length;
    if (!total) return;
    const vw = window.innerWidth, vh = window.innerHeight;
    const cW = Math.min(vw * 0.295, 440), cH = Math.min(vh * 0.74, 660);
    const sW = Math.min(vw * 0.265, 395), sH = Math.min(vh * 0.665, 590);
    const sp = Math.min(vw * 0.298, 442);

    for (let i = 0; i < total; i++) {
      const slide = this.slideNodes[i];
      let off = (i - this.carouselPos) % total;
      if (off > total / 2) off -= total;
      if (off < -total / 2) off += total;
      const abs = Math.abs(off);
      if (abs > 2.6) { slide.style.opacity = '0'; slide.style.zIndex = '1'; continue; }
      const t = Math.min(1, abs), sm = t * t * (3 - 2 * t);
      const op = abs <= 1 ? 1 - 0.14 * abs : Math.max(0, 0.86 - 0.48 * (abs - 1));
      slide.style.width = `${(cW + (sW - cW) * sm).toFixed(1)}px`;
      slide.style.height = `${(cH + (sH - cH) * sm).toFixed(1)}px`;
      slide.style.transform = `translate3d(calc(-50% + ${(off * sp).toFixed(1)}px), -50%, 0)`;
      slide.style.opacity = op.toFixed(3);
      slide.style.zIndex = String(Math.round(10 - abs * 2));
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
    if (this.sortMode === 1) items.sort((a, b) => a.track.title.localeCompare(b.track.title));
    else if (this.sortMode === 2) items.sort((a, b) => a.track.durationSec - b.track.durationSec);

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
      img.onerror = () => { img.onerror = () => { img.onerror = null; thumb.textContent = String(track.number).padStart(2, '0'); }; img.src = track.photos[0]; };
      thumb.appendChild(img);
      const pill = document.createElement('div');
      pill.className = 'track-pill';
      pill.innerHTML = `<span class="track-title">${this.escapeHtml(track.title)}</span><span class="track-artist">${this.escapeHtml(track.artist)}</span>`;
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
      this.bc.onmessage = (e) => this.handleIncomingMessage(e.data);
    }
    this.loadPeerScript(() => {
      if (typeof window.Peer === 'undefined') return;
      const hostPeerId = `twtns-ed3-host-${this.roomId}`;
      if (this.role === 'desktop') {
        this.peer = new window.Peer(hostPeerId);
        this.peer.on('connection', (conn) => {
          if (this.activePeerConn && this.activePeerConn !== conn) try { this.activePeerConn.close(); } catch (e) {}
          this.activePeerConn = conn;
          const sendInit = () => {
            this.setConnectionStatus(true);
            conn.send({
              type: 'SYNC_STATE', msgId: `desktop_init_${Date.now()}_${++this.msgCounter}`, senderRole: this.role,
              trackIndex: this.currentTrackIndex, isPlaying: this.isPlaying, elapsedSec: this.getAccurateCurrentTime(),
              audioTarget: this.audioTarget, isShuffle: this.isShuffle, hasSelectedSong: this.hasSelectedSong
            });
          };
          if (conn.open) sendInit(); else conn.on('open', sendInit);
          conn.on('data', (d) => this.handleIncomingMessage(d));
          conn.on('close', () => { if (this.activePeerConn === conn) this.setConnectionStatus(false); });
        });
        this.peer.on('error', () => {});
      } else {
        this.connectPhonePeer(hostPeerId);
      }
    });
  }

  connectPhonePeer(hostPeerId) {
    if (typeof window.Peer === 'undefined') return;
    if (this.peer && !this.peer.destroyed) try { this.peer.destroy(); } catch (e) {}
    this.peer = new window.Peer();
    this.peer.on('open', () => {
      const conn = this.peer.connect(hostPeerId, { reliable: true });
      conn.on('open', () => { this.activePeerConn = conn; this.setConnectionStatus(true); });
      conn.on('data', (d) => this.handleIncomingMessage(d));
      conn.on('close', () => {
        if (this.activePeerConn === conn) {
          this.setConnectionStatus(false);
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = setTimeout(() => { if (this.role === 'phone' && !this.isConnected) this.connectPhonePeer(hostPeerId); }, 2500);
        }
      });
    });
    this.peer.on('error', () => {});
  }

  loadPeerScript(cb) {
    if (typeof window.Peer !== 'undefined') { cb(); return; }
    const s = document.createElement('script');
    s.src = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
    s.async = true;
    s.onload = cb;
    s.onerror = () => {};
    document.head.appendChild(s);
  }

  setConnectionStatus(connected) {
    this.isConnected = connected;
    this.connDotDesktop.classList.toggle('is-connected', connected);
    this.connDotPhone.classList.toggle('is-connected', connected);
    this.syncLocalAudioPlayback();
  }

  broadcastState(payload) {
    const packet = { ...payload, msgId: `${this.role}_${Date.now()}_${++this.msgCounter}`, senderRole: this.role, sentAt: Date.now() };
    if (this.bc) this.bc.postMessage(packet);
    if (this.activePeerConn && this.activePeerConn.open) this.activePeerConn.send(packet);
  }

  handleIncomingMessage(msg) {
    if (!msg || !msg.type || (msg.senderRole && msg.senderRole === this.role)) return;
    if (msg.msgId) {
      if (this.seenMsgIds.has(msg.msgId)) return;
      this.seenMsgIds.add(msg.msgId);
      if (this.seenMsgIds.size > 100) this.seenMsgIds.delete(this.seenMsgIds.values().next().value);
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
      if (typeof msg.elapsedSec === 'number') { this.elapsedSec = msg.elapsedSec; this.pendingSeekSec = msg.elapsedSec; }
      this.setPlaying(Boolean(msg.isPlaying), false);
    } else if (msg.type === 'SEEK') {
      this.seekTo(Number(msg.elapsedSec) || 0, false);
    } else if (msg.type === 'SYNC_TIME') {
      if (performance.now() - this.lastTargetSwitchAt < 1500) return;
      if (msg.audioTarget && msg.audioTarget !== this.audioTarget) return;
      if (typeof msg.trackIndex === 'number' && msg.trackIndex !== this.currentTrackIndex) return;
      if (!this.shouldPlayAudioHere() && !this.isScrubbing) {
        this.elapsedSec = Math.max(0, Math.min(this.playlist[this.currentTrackIndex].durationSec, Number(msg.elapsedSec) || 0));
        this.updateScrubberUI();
      }
    } else if (msg.type === 'SET_AUDIO_TARGET') {
      this.audioTarget = msg.audioTarget === 'laptop' ? 'laptop' : 'phone';
      this.lastTargetSwitchAt = performance.now();
      if (typeof msg.elapsedSec === 'number') { this.elapsedSec = msg.elapsedSec; this.pendingSeekSec = msg.elapsedSec; }
      if (typeof msg.isPlaying === 'boolean') this.isPlaying = msg.isPlaying;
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
      const nextIdx = msg.trackIndex || 0, nextT = Number(msg.elapsedSec) || 0, nextPlay = Boolean(msg.isPlaying);
      if (nextIdx !== this.currentTrackIndex || !this.currentLoadedAudioSrc) this.loadTrack(nextIdx, nextPlay, false, nextT);
      else { this.elapsedSec = nextT; this.pendingSeekSec = nextT; this.isPlaying = nextPlay; this.syncLocalAudioPlayback(); this.syncPhonePlayerUI(); }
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
      this.qrHint.textContent = 'LET OP: file:// werkt niet op je gsm. Gebruik je live GitHub Pages URL.';
    } else if (urlStr.includes('127.0.0.1') || urlStr.includes('localhost')) {
      this.qrHint.classList.add('is-warning');
      this.qrHint.textContent = 'LET OP: 127.0.0.1 / localhost werkt niet op je gsm. Vervang door je wifi-IP of live GitHub Pages URL.';
    } else {
      this.qrHint.classList.remove('is-warning');
      this.qrHint.textContent = 'Scan deze QR-code met de camera van je gsm: hij opent meteen de Phone View en koppelt live.';
    }
  }

  updateQrModalContent() {
    const url = this.buildPhoneConnectUrl();
    this.qrRoomLabel.textContent = `SESSIE CODE: ${this.roomId}`;
    this.qrUrlInput.value = url;
    this.qrSvgContainer.innerHTML = PureQRGenerator.generateSVG(url);
    this.updateQrHintForUrl(url);
  }

  escapeHtml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.editionThreeApp = new EditionThreeController(EDITION3_PLAYLIST);
});

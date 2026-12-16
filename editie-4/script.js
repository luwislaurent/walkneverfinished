/* ==========================================================================
   EDITIE-4/SCRIPT.JS — Editie 4: De Handeling (WebGL eenpuntsperspectief-gang)
   ========================================================================== */
class PerspectiveCorridor {
  constructor() {
    this.stageView = document.getElementById('stage3-canvas');
    this.canvas = document.getElementById('corridor-canvas');
    this.gl = this.canvas.getContext('webgl', { antialias: true, alpha: false });
    this.localNotice = document.getElementById('corridor-local-notice');

    this.backdrop = document.getElementById('corridor-backdrop');
    this.focusContainer = document.getElementById('corridor-focus');
    this.imageBox = document.getElementById('corridor-image-box');
    this.indexEl = document.getElementById('corridor-index');
    this.noteEl = document.getElementById('corridor-note');
    this.isDetailOpen = false;
    this.lastOpenedWallOrigin = null;

    this.bayPitch = 0.92;
    this.outerMarginRatio = 0.032;

    this.walkPos = 0;
    this.targetWalkPos = 0;

    this.lastTickTime = performance.now();
    this.inputPxAccumulator = 0;
    this.smoothedScrollPxPerSec = 0;
    this.currentStepFreq = 0.85;
    this.stepPhase = 0;
    this.isLeftStep = true;
    this.wasMoving = false;
    this.lastStepPlayedTime = 0;

    this.isDragging = false;
    this.dragStartY = 0;
    this.dragStartWalk = 0;
    this.lastDragY = 0;
    this.dragDistance = 0;

    this.textures = [];

    if (this.gl) {
      this.initGL();
      this.loadTextures();
    }

    this.resize();
    this.bindEvents();
    this.tick(performance.now());
  }

  mod(n, m) {
    return ((n % m) + m) % m;
  }

  initGL() {
    const gl = this.gl;

    const vsSource = `
      attribute vec3 a_pos;
      attribute vec2 a_uv;
      varying vec2 v_uv;
      varying float v_z;
      void main() {
        v_uv = a_uv;
        v_z = a_pos.z;
        gl_Position = vec4(a_pos.x, a_pos.y, 0.0, a_pos.z);
      }
    `;

    const fsSource = `
      precision mediump float;
      uniform sampler2D u_tex;
      uniform float u_isLine;
      varying vec2 v_uv;
      varying float v_z;
      void main() {
        float depthRatio = clamp(1.0 / (v_z * 0.52), 0.0, 1.0);
        float fade = pow(depthRatio, 1.25);
        if (u_isLine > 0.5) {
          gl_FragColor = vec4(vec3(0.32 * fade), 1.0);
        } else {
          vec4 tex = texture2D(u_tex, v_uv);
          float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
          lum = clamp((lum - 0.5) * 1.12 + 0.5, 0.0, 1.0);
          gl_FragColor = vec4(vec3(lum * fade), 1.0);
        }
      }
    `;

    const compile = (type, src) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      return shader;
    };

    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSource));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSource));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    this.program = prog;
    this.aPosLoc = gl.getAttribLocation(prog, 'a_pos');
    this.aUvLoc = gl.getAttribLocation(prog, 'a_uv');
    this.uTexLoc = gl.getUniformLocation(prog, 'u_tex');
    this.uIsLineLoc = gl.getUniformLocation(prog, 'u_isLine');

    this.quadBuffer = gl.createBuffer();
    this.lineBuffer = gl.createBuffer();

    gl.enableVertexAttribArray(this.aPosLoc);
    gl.enableVertexAttribArray(this.aUvLoc);

    gl.clearColor(0.0, 0.0, 0.0, 1.0);
  }

  createPlaceholderTexture() {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0,
      gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([22, 22, 22, 255])
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return tex;
  }

  loadTextures() {
    const gl = this.gl;
    WALK_FRAMES.forEach((frame, idx) => {
      const placeholder = this.createPlaceholderTexture();
      this.textures[idx] = placeholder;
    });

    // Laad in kleine groepen van 6 foto's tegelijk zodat Safari & iPad het geheugen niet overbelasten
    let nextIdx = 0;
    const concurrency = 6;

    const loadNext = () => {
      if (nextIdx >= WALK_FRAMES.length) return;
      const idx = nextIdx++;
      const frame = WALK_FRAMES[idx];

      const img = new Image();
      img.onload = () => {
        try {
          const tex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

          const oldTex = this.textures[idx];
          this.textures[idx] = tex;
          if (oldTex) gl.deleteTexture(oldTex);
          this.draw();
        } catch (err) {
          if (this.localNotice && window.location.protocol === 'file:') {
            this.localNotice.hidden = false;
          }
        }
        loadNext();
      };
      img.onerror = () => {
        loadNext();
      };
      img.src = frame.src;
    };

    for (let i = 0; i < concurrency; i++) {
      loadNext();
    }
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    if (this.gl) {
      this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    }
    this.draw();
  }

  hitTestWall(clientX, clientY) {
    const wallX = 1.0 - 2.0 * this.outerMarginRatio;
    const ndcX = (clientX / this.width) * 2 - 1;
    const ndcY = 1 - (clientY / this.height) * 2;

    if (Math.abs(ndcX) < 0.04) return null;

    const side = ndcX < 0 ? 'left' : 'right';
    const zHit = wallX / Math.abs(ndcX);
    const yWorld = ndcY * zHit;

    if (Math.abs(yWorld) > 1.0) return null;
    if (zHit < 0.08 || zHit > 5.8) return null;

    const baseStep = Math.floor(this.walkPos / this.bayPitch);
    const offset = ((this.walkPos % this.bayPitch) + this.bayPitch) % this.bayPitch;
    const i = Math.floor((zHit - 1.0 + offset) / this.bayPitch);
    const bayIndex = baseStep + i;

    const dataIndex = side === 'left'
      ? this.mod(bayIndex * 2, WALK_FRAMES.length)
      : this.mod(bayIndex * 2 + 1, WALK_FRAMES.length);

    const zFront = 1.0 + i * this.bayPitch - offset;
    const zMid = Math.max(0.45, zFront + this.bayPitch * 0.5);
    const ndcXMid = (side === 'left' ? -wallX : wallX) / zMid;
    const screenXMid = (ndcXMid + 1) * 0.5 * this.width;
    const scaleApprox = Math.min(1.15, Math.max(0.28, 1.15 / zMid));

    return {
      side,
      dataIndex,
      screenXMid,
      scaleApprox
    };
  }

  openWallPhoto(hit) {
    const frame = WALK_FRAMES[hit.dataIndex];
    const total = String(WALK_FRAMES.length).padStart(2, '0');

    this.isDetailOpen = true;
    this.lastOpenedWallOrigin = hit;
    this.stageView.classList.remove('can-click-wall');

    this.indexEl.textContent = `${frame.id} / ${total}`;
    this.noteEl.textContent = frame.note;
    this.imageBox.innerHTML = `<img src="${frame.src}" alt="Wandeling ${frame.id}">`;

    const startOffsetX = (hit.screenXMid - this.width * 0.5) * 0.78;
    const startAngleY = hit.side === 'left' ? 68 : -68;
    const startScale = Math.max(0.32, Math.min(0.85, hit.scaleApprox * 0.85));

    this.imageBox.style.transition = 'none';
    this.imageBox.style.transform =
      `translate3d(${startOffsetX}px, 0, 0) perspective(1100px) rotateY(${startAngleY}deg) scale(${startScale})`;

    this.stageView.classList.add('corridor-detail-open');
    this.backdrop.classList.add('open');
    this.focusContainer.classList.add('open');

    void this.imageBox.offsetWidth;
    this.imageBox.style.transition = 'transform 0.46s cubic-bezier(0.16, 1, 0.3, 1)';
    this.imageBox.style.transform =
      'translate3d(0, 0, 0) perspective(1100px) rotateY(0deg) scale(1)';
  }

  closeWallPhoto() {
    if (!this.isDetailOpen) return;
    this.isDetailOpen = false;

    if (this.lastOpenedWallOrigin) {
      const hit = this.lastOpenedWallOrigin;
      const endOffsetX = (hit.screenXMid - this.width * 0.5) * 0.72;
      const endAngleY = hit.side === 'left' ? 64 : -64;
      const endScale = Math.max(0.32, Math.min(0.85, hit.scaleApprox * 0.85));

      this.imageBox.style.transition = 'transform 0.34s cubic-bezier(0.22, 1, 0.36, 1)';
      this.imageBox.style.transform =
        `translate3d(${endOffsetX}px, 0, 0) perspective(1100px) rotateY(${endAngleY}deg) scale(${endScale})`;
    }

    this.stageView.classList.remove('corridor-detail-open');
    this.backdrop.classList.remove('open');
    this.focusContainer.classList.remove('open');
  }

  drawWallQuad(wallX, zFront, zBack, uFront, uBack, texture) {
    const gl = this.gl;

    const vertices = new Float32Array([
      wallX,  1.0, zFront, uFront, 0.0,
      wallX, -1.0, zFront, uFront, 1.0,
      wallX,  1.0, zBack,  uBack,  0.0,
      wallX,  1.0, zBack,  uBack,  0.0,
      wallX, -1.0, zFront, uFront, 1.0,
      wallX, -1.0, zBack,  uBack,  1.0
    ]);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STREAM_DRAW);
    gl.vertexAttribPointer(this.aPosLoc, 3, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(this.aUvLoc, 2, gl.FLOAT, false, 20, 12);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(this.uTexLoc, 0);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  draw() {
    const gl = this.gl;
    if (!gl) return;

    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(this.uIsLineLoc, 0.0);

    const wallX = 1.0 - 2.0 * this.outerMarginRatio;

    const baseStep = Math.floor(this.walkPos / this.bayPitch);
    const offset = ((this.walkPos % this.bayPitch) + this.bayPitch) % this.bayPitch;
    const visibleBays = 26;

    for (let i = -1; i < visibleBays; i++) {
      const zFront = 1.0 + i * this.bayPitch - offset;
      const zBack = zFront + this.bayPitch;

      if (zBack <= 0.08) continue;

      const bayIndex = baseStep + i;
      const leftTex = this.textures[this.mod(bayIndex * 2, this.textures.length)];
      const rightTex = this.textures[this.mod(bayIndex * 2 + 1, this.textures.length)];

      if (leftTex) {
        this.drawWallQuad(-wallX, zFront, zBack, 0.0, 1.0, leftTex);
      }
      if (rightTex) {
        this.drawWallQuad(wallX, zFront, zBack, 1.0, 0.0, rightTex);
      }
    }

    gl.uniform1f(this.uIsLineLoc, 1.0);
    const zNear = 0.2;
    const zFar = 22.0;
    const lineVertices = new Float32Array([
      -wallX,  1.0, zNear, 0, 0,   -wallX,  1.0, zFar, 0, 0,
      -wallX, -1.0, zNear, 0, 0,   -wallX, -1.0, zFar, 0, 0,
       wallX,  1.0, zNear, 0, 0,    wallX,  1.0, zFar, 0, 0,
       wallX, -1.0, zNear, 0, 0,    wallX, -1.0, zFar, 0, 0
    ]);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, lineVertices, gl.STREAM_DRAW);
    gl.vertexAttribPointer(this.aPosLoc, 3, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(this.aUvLoc, 2, gl.FLOAT, false, 20, 12);
    gl.drawArrays(gl.LINES, 0, 8);
  }

  tick(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTickTime) / 1000));
    this.lastTickTime = now;

    const instantPxPerSec = this.inputPxAccumulator / dt;
    this.inputPxAccumulator = 0;

    const speedSmoothing = instantPxPerSec > this.smoothedScrollPxPerSec
      ? 1 - Math.exp(-dt * 5.2)
      : 1 - Math.exp(-dt * 3.8);
    this.smoothedScrollPxPerSec += (instantPxPerSec - this.smoothedScrollPxPerSec) * speedSmoothing;

    const diff = this.targetWalkPos - this.walkPos;
    const absDiff = Math.abs(diff);

    if (absDiff > 0.0001) {
      this.walkPos += diff * 0.14;
      this.draw();
    }

    if (!this.isDetailOpen) {
      const activeScrollSpeed = Math.max(0, this.smoothedScrollPxPerSec - 45);
      const paceNorm = Math.min(1, activeScrollSpeed / 3600);

      const slowFreq = 0.85;
      const runFreq  = 5.00;
      const targetFreq = slowFreq + (runFreq - slowFreq) * paceNorm;

      const freqSmoothing = 1 - Math.exp(-dt * 4.5);
      this.currentStepFreq += (targetFreq - this.currentStepFreq) * freqSmoothing;

      const minStepGapMs = 195;

      if (this.smoothedScrollPxPerSec > 55) {
        if (!this.wasMoving) {
          this.wasMoving = true;
          this.stepPhase = 0.72;
        }

        this.stepPhase += dt * this.currentStepFreq;
        if (this.stepPhase >= 1.0 && (now - this.lastStepPlayedTime) >= minStepGapMs) {
          this.stepPhase = this.stepPhase % 1.0;
          this.isLeftStep = !this.isLeftStep;
          soundEngine.playHallHeelStep(this.isLeftStep, paceNorm);
          this.lastStepPlayedTime = now;
        }
      } else {
        this.wasMoving = false;
        this.stepPhase = 0;
      }
    }
    requestAnimationFrame((nextNow) => this.tick(nextNow));
  }

  bindEvents() {
    window.addEventListener('resize', () => this.resize());

    window.addEventListener('wheel', (e) => {
      if (this.isDetailOpen) return;
      soundEngine.unlock();
      let rawDelta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (e.deltaMode === 1) rawDelta *= 16;
      else if (e.deltaMode === 2) rawDelta *= window.innerHeight;

      this.targetWalkPos += rawDelta * 0.0014;
      this.inputPxAccumulator += Math.abs(rawDelta);
    }, { passive: true });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.isDetailOpen) return;
      soundEngine.unlock();
      this.isDragging = true;
      this.dragStartY = e.clientY;
      this.lastDragY = e.clientY;
      this.dragStartWalk = this.targetWalkPos;
      this.dragDistance = 0;
    });

    window.addEventListener('pointermove', (e) => {
      if (this.isDragging) {
        const dy = e.clientY - this.dragStartY;
        const frameDy = Math.abs(e.clientY - this.lastDragY);
        this.dragDistance = Math.hypot(e.movementX || 0, dy);
        this.lastDragY = e.clientY;
        this.targetWalkPos = this.dragStartWalk + dy * 0.0032;
        this.inputPxAccumulator += frameDy * 2.2;
      } else if (!this.isDetailOpen) {
        const hit = this.hitTestWall(e.clientX, e.clientY);
        this.stageView.classList.toggle('can-click-wall', Boolean(hit));
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (!this.isDragging) return;
      this.isDragging = false;

      if (this.isDetailOpen) return;

      if (this.dragDistance < 6) {
        const hit = this.hitTestWall(e.clientX, e.clientY);
        if (hit) {
          soundEngine.playCarouselClick();
          this.openWallPhoto(hit);
        }
      }
    });

    this.backdrop.addEventListener('click', () => {
      this.closeWallPhoto();
    });

    this.imageBox.addEventListener('click', () => {
      this.closeWallPhoto();
    });

    window.addEventListener('keydown', (e) => {
      soundEngine.unlock();
      if (e.key === 'Escape' && this.isDetailOpen) {
        this.closeWallPhoto();
        return;
      }
      if (this.isDetailOpen) return;
      if (e.key === 'ArrowUp') {
        this.targetWalkPos += 0.35;
        this.inputPxAccumulator += 260;
      } else if (e.key === 'ArrowDown') {
        this.targetWalkPos -= 0.35;
        this.inputPxAccumulator += 260;
      }
    });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new PerspectiveCorridor();
});

/* ==========================================================================
   EDITIE-3/QR-GENERATOR.JS — ISO-conforme Pure-JS QR-code generator
   ========================================================================== */
class PureQRGenerator {
  static generateSVG(text) {
    const bytes = new TextEncoder().encode(text);
    const version = this.selectVersion(bytes.length);
    const size = version * 4 + 17;
    const dataCodewords = this.encodeData(bytes, version);
    const interleavedCodewords = this.buildInterleavedCodewords(dataCodewords, version);

    const matrix = Array.from({ length: size }, () => Array(size).fill(null));
    const reserved = Array.from({ length: size }, () => Array(size).fill(false));

    this.placeFinder(matrix, reserved, 0, 0);
    this.placeFinder(matrix, reserved, size - 7, 0);
    this.placeFinder(matrix, reserved, 0, size - 7);
    this.placeTiming(matrix, reserved, size);
    this.placeAllAlignments(matrix, reserved, version, size);
    this.reserveFormatAreas(matrix, reserved, size);
    if (version >= 7) {
      this.placeVersionInfo(matrix, reserved, version, size);
    }
    this.placeDataBits(matrix, reserved, size, interleavedCodewords);
    this.applyMask0(matrix, reserved, size);
    this.writeFormatInfo(matrix, size);

    const quiet = 4;
    let rects = '';
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (matrix[r][c] === 1) {
          rects += `<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" fill="#000000"/>`;
        }
      }
    }
    const total = size + quiet * 2;
    return `<svg viewBox="0 0 ${total} ${total}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/>${rects}</svg>`;
  }

  static selectVersion(len) {
    const caps = [0, 17, 32, 53, 78, 106, 134, 154, 192, 230, 271];
    for (let v = 1; v < caps.length; v++) {
      if (len <= caps[v]) return v;
    }
    return 10;
  }

  static getBlockSpecs(version) {
    const specs = {
      1:  [[1, 19, 7]],
      2:  [[1, 34, 10]],
      3:  [[1, 55, 15]],
      4:  [[1, 80, 20]],
      5:  [[1, 108, 26]],
      6:  [[2, 68, 18]],
      7:  [[2, 78, 20]],
      8:  [[2, 97, 24]],
      9:  [[2, 116, 30]],
      10: [[2, 68, 18], [2, 69, 18]]
    };
    return specs[version];
  }

  static getTotalDataCodewords(version) {
    return this.getBlockSpecs(version).reduce((sum, [count, dataLen]) => sum + count * dataLen, 0);
  }

  static encodeData(bytes, version) {
    const totalData = this.getTotalDataCodewords(version);
    const charCountBits = version >= 10 ? 16 : 8;
    const headerBytes = version >= 10 ? 3 : 2;
    const maxLen = totalData - headerBytes;
    const clipped = bytes.slice(0, maxLen);

    const bits = [];
    const pushBits = (val, count) => {
      for (let i = count - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };

    pushBits(0b0100, 4);
    pushBits(clipped.length, charCountBits);
    for (const b of clipped) pushBits(b, 8);
    pushBits(0, Math.min(4, totalData * 8 - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);

    const codewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      codewords.push(byte);
    }

    const pads = [0xec, 0x11];
    let p = 0;
    while (codewords.length < totalData) {
      codewords.push(pads[p % 2]);
      p++;
    }
    return codewords;
  }

  static buildInterleavedCodewords(dataCodewords, version) {
    const specs = this.getBlockSpecs(version);
    const dataBlocks = [];
    const eccBlocks = [];
    let cursor = 0;

    for (const [count, dataLen, eccLen] of specs) {
      for (let b = 0; b < count; b++) {
        const slice = dataCodewords.slice(cursor, cursor + dataLen);
        cursor += dataLen;
        dataBlocks.push(slice);
        eccBlocks.push(this.computeReedSolomon(slice, eccLen));
      }
    }

    const result = [];
    const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
    for (let i = 0; i < maxDataLen; i++) {
      for (const block of dataBlocks) {
        if (i < block.length) result.push(block[i]);
      }
    }

    const maxEccLen = Math.max(...eccBlocks.map((b) => b.length));
    for (let i = 0; i < maxEccLen; i++) {
      for (const block of eccBlocks) {
        if (i < block.length) result.push(block[i]);
      }
    }

    return result;
  }

  static computeReedSolomon(data, eccLen) {
    const gfMul = (a, b) => {
      if (a === 0 || b === 0) return 0;
      let res = 0;
      for (let i = 0; i < 8; i++) {
        if (b & 1) res ^= a;
        const hi = a & 0x80;
        a = (a << 1) & 0xff;
        if (hi) a ^= 0x1d;
        b >>= 1;
      }
      return res;
    };

    let gen = [1];
    let alpha = 1;
    for (let i = 0; i < eccLen; i++) {
      const next = new Array(gen.length + 1).fill(0);
      for (let j = 0; j < gen.length; j++) {
        next[j] ^= gen[j];
        next[j + 1] ^= gfMul(gen[j], alpha);
      }
      gen = next;
      alpha = gfMul(alpha, 2);
    }

    const rem = new Array(eccLen).fill(0);
    for (const byte of data) {
      const factor = byte ^ rem[0];
      rem.shift();
      rem.push(0);
      for (let j = 0; j < eccLen; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
    return rem;
  }

  static placeFinder(matrix, reserved, row, col) {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = row + r;
        const cc = col + c;
        if (rr < 0 || cc < 0 || rr >= matrix.length || cc >= matrix.length) continue;
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const onBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        matrix[rr][cc] = inOuter && (onBorder || inCore) ? 1 : 0;
        reserved[rr][cc] = true;
      }
    }
  }

  static placeAllAlignments(matrix, reserved, version, size) {
    const centersTable = {
      1:  [],
      2:  [6, 18],
      3:  [6, 22],
      4:  [6, 26],
      5:  [6, 30],
      6:  [6, 34],
      7:  [6, 22, 38],
      8:  [6, 24, 42],
      9:  [6, 26, 46],
      10: [6, 28, 50]
    };
    const centers = centersTable[version] || [];
    for (const r of centers) {
      for (const c of centers) {
        if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) {
          continue;
        }
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const onBorder = Math.abs(dr) === 2 || Math.abs(dc) === 2;
            const isCenter = dr === 0 && dc === 0;
            matrix[r + dr][c + dc] = onBorder || isCenter ? 1 : 0;
            reserved[r + dr][c + dc] = true;
          }
        }
      }
    }
  }

  static placeTiming(matrix, reserved, size) {
    for (let i = 8; i < size - 8; i++) {
      const bit = i % 2 === 0 ? 1 : 0;
      if (!reserved[6][i]) {
        matrix[6][i] = bit;
        reserved[6][i] = true;
      }
      if (!reserved[i][6]) {
        matrix[i][6] = bit;
        reserved[i][6] = true;
      }
    }
  }

  static reserveFormatAreas(matrix, reserved, size) {
    for (let i = 0; i <= 8; i++) {
      if (!reserved[8][i]) reserved[8][i] = true;
      if (!reserved[i][8]) reserved[i][8] = true;
    }
    for (let i = 0; i < 8; i++) {
      reserved[8][size - 1 - i] = true;
      reserved[size - 1 - i][8] = true;
    }
    matrix[size - 8][8] = 1;
    reserved[size - 8][8] = true;
  }

  static placeVersionInfo(matrix, reserved, version, size) {
    const versionBits = {
      7:  0x07c94,
      8:  0x085bc,
      9:  0x09a99,
      10: 0x0a4d3
    }[version];
    if (!versionBits) return;

    for (let i = 0; i < 18; i++) {
      const bit = (versionBits >> i) & 1;
      const r1 = size - 11 + (i % 3);
      const c1 = Math.floor(i / 3);
      matrix[r1][c1] = bit;
      reserved[r1][c1] = true;

      const r2 = Math.floor(i / 3);
      const c2 = size - 11 + (i % 3);
      matrix[r2][c2] = bit;
      reserved[r2][c2] = true;
    }
  }

  static placeDataBits(matrix, reserved, size, codewords) {
    const bits = [];
    for (const cw of codewords) {
      for (let b = 7; b >= 0; b--) bits.push((cw >> b) & 1);
    }
    let bitIdx = 0;
    let upward = true;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = right - dx;
          if (!reserved[r][c]) {
            matrix[r][c] = bitIdx < bits.length ? bits[bitIdx++] : 0;
          }
        }
      }
      upward = !upward;
    }
  }

  static applyMask0(matrix, reserved, size) {
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!reserved[r][c] && (r + c) % 2 === 0) {
          matrix[r][c] ^= 1;
        }
      }
    }
  }

  static writeFormatInfo(matrix, size) {
    const fmt = 0b111011111000100;
    const coords1 = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
    ];
    const coords2 = [
      [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8],
      [size - 5, 8], [size - 6, 8], [size - 7, 8],
      [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5],
      [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1]
    ];
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >> (14 - i)) & 1;
      matrix[coords1[i][0]][coords1[i][1]] = bit;
      matrix[coords2[i][0]][coords2[i][1]] = bit;
    }
  }
}

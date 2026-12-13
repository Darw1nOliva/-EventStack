/**
 * Generador de Códigos QR (ISO/IEC 18004, Modo Byte, Nivel de Corrección M, Versiones 1-6)
 * 100% local en el navegador: sin dependencias externas ni peticiones a terceros (cumple CSP).
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function buildRsGeneratorPoly(ecLength) {
  let poly = [1];
  for (let i = 0; i < ecLength; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function computeRsRemainder(dataBytes, ecLength) {
  const gen = buildRsGeneratorPoly(ecLength);
  const rem = new Array(ecLength).fill(0);
  for (let i = 0; i < dataBytes.length; i++) {
    const factor = dataBytes[i] ^ rem[0];
    rem.shift();
    rem.push(0);
    if (factor !== 0) {
      for (let j = 0; j < ecLength; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

// Especificaciones ISO/IEC 18004 para Nivel de Corrección M (Versiones 1 a 6)
const QR_VERSIONS_M = [
  { version: 1, totalData: 16, numBlocks: 1, ecPerBlock: 10, remainderBits: 0 },
  { version: 2, totalData: 28, numBlocks: 1, ecPerBlock: 16, remainderBits: 7 },
  { version: 3, totalData: 44, numBlocks: 1, ecPerBlock: 26, remainderBits: 7 },
  { version: 4, totalData: 64, numBlocks: 2, ecPerBlock: 18, remainderBits: 7 },
  { version: 5, totalData: 86, numBlocks: 2, ecPerBlock: 24, remainderBits: 7 },
  { version: 6, totalData: 108, numBlocks: 4, ecPerBlock: 16, remainderBits: 7 },
];

// Bits de formato BCH(15,5) + máscara 0x5412 para Nivel M (00) y máscaras 0..7
const FORMAT_INFO_M = [
  0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0,
];

function applyMaskCondition(mask, r, c) {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function writeFormatBits(modules, size, mask) {
  const bits = FORMAT_INFO_M[mask];
  const getBit = (idx) => (bits >> idx) & 1;

  // Copia superior izquierda
  for (let i = 0; i <= 5; i++) modules[8][i] = getBit(14 - i);
  modules[8][7] = getBit(8);
  modules[8][8] = getBit(7);
  modules[7][8] = getBit(6);
  for (let i = 0; i <= 5; i++) modules[5 - i][8] = getBit(5 - i);

  // Copia inferior izquierda y superior derecha
  for (let i = 0; i <= 6; i++) modules[size - 1 - i][8] = getBit(14 - i);
  for (let i = 0; i <= 7; i++) modules[8][size - 8 + i] = getBit(7 - i);
}

function evaluatePenaltyScore(modules, size) {
  let penalty = 0;

  // Regla 1: 5 o más módulos consecutivos del mismo color en filas y columnas
  for (let r = 0; r < size; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  for (let c = 0; c < size; c++) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Regla 2: Bloques 2x2 del mismo color
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r][c];
      if (
        v === modules[r][c + 1] &&
        v === modules[r + 1][c] &&
        v === modules[r + 1][c + 1]
      ) {
        penalty += 3;
      }
    }
  }

  // Regla 3: Patrones similares al localizador (1:1:3:1:1 con margen claro)
  const matchesFinderLike = (arr) => {
    let count = 0;
    for (let i = 0; i <= arr.length - 11; i++) {
      if (
        arr[i] === 0 &&
        arr[i + 1] === 0 &&
        arr[i + 2] === 0 &&
        arr[i + 3] === 0 &&
        arr[i + 4] === 1 &&
        arr[i + 5] === 0 &&
        arr[i + 6] === 1 &&
        arr[i + 7] === 1 &&
        arr[i + 8] === 1 &&
        arr[i + 9] === 0 &&
        arr[i + 10] === 1
      ) {
        count++;
      }
      if (
        arr[i] === 1 &&
        arr[i + 1] === 0 &&
        arr[i + 2] === 1 &&
        arr[i + 3] === 1 &&
        arr[i + 4] === 1 &&
        arr[i + 5] === 0 &&
        arr[i + 6] === 1 &&
        arr[i + 7] === 0 &&
        arr[i + 8] === 0 &&
        arr[i + 9] === 0 &&
        arr[i + 10] === 0
      ) {
        count++;
      }
    }
    return count * 40;
  };

  for (let r = 0; r < size; r++) {
    penalty += matchesFinderLike(modules[r]);
  }
  for (let c = 0; c < size; c++) {
    const colArr = new Array(size);
    for (let r = 0; r < size; r++) colArr[r] = modules[r][c];
    penalty += matchesFinderLike(colArr);
  }

  // Regla 4: Proporción de módulos oscuros respecto al 50%
  let darkCount = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c] === 1) darkCount++;
    }
  }
  const percent = (darkCount * 100) / (size * size);
  const k = Math.floor(Math.abs(percent - 50) / 5);
  penalty += k * 10;

  return penalty;
}

/**
 * Codifica una cadena de texto en una matriz binaria QR (0 = blanco, 1 = negro).
 */
export function encodeQrMatrix(text) {
  const bytes = new TextEncoder().encode(String(text ?? ''));
  const spec = QR_VERSIONS_M.find((v) => v.totalData >= bytes.length + 2);
  if (!spec) {
    throw new Error('El texto excede la capacidad máxima soportada (106 bytes).');
  }

  // 1. Construcción de flujo de bits (Modo Byte 0100 + longitud 8 bits + payload)
  const bitBuffer = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) {
      bitBuffer.push((val >> i) & 1);
    }
  };

  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (let i = 0; i < bytes.length; i++) {
    pushBits(bytes[i], 8);
  }

  const maxDataBits = spec.totalData * 8;
  const terminatorLen = Math.min(4, maxDataBits - bitBuffer.length);
  pushBits(0, terminatorLen);

  while (bitBuffer.length % 8 !== 0) {
    bitBuffer.push(0);
  }

  const dataCodewords = [];
  for (let i = 0; i < bitBuffer.length; i += 8) {
    let byteVal = 0;
    for (let b = 0; b < 8; b++) {
      byteVal = (byteVal << 1) | bitBuffer[i + b];
    }
    dataCodewords.push(byteVal);
  }

  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (dataCodewords.length < spec.totalData) {
    dataCodewords.push(padBytes[padIdx % 2]);
    padIdx++;
  }

  // 2. División en bloques y cálculo de Reed-Solomon
  const blockDataLen = Math.floor(spec.totalData / spec.numBlocks);
  const dataBlocks = [];
  const ecBlocks = [];

  for (let b = 0; b < spec.numBlocks; b++) {
    const start = b * blockDataLen;
    const block = dataCodewords.slice(start, start + blockDataLen);
    dataBlocks.push(block);
    ecBlocks.push(computeRsRemainder(block, spec.ecPerBlock));
  }

  // 3. Intercalado de bloques de datos y corrección de errores
  const finalBitStream = [];
  for (let i = 0; i < blockDataLen; i++) {
    for (let b = 0; b < spec.numBlocks; b++) {
      for (let bit = 7; bit >= 0; bit--) {
        finalBitStream.push((dataBlocks[b][i] >> bit) & 1);
      }
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.numBlocks; b++) {
      for (let bit = 7; bit >= 0; bit--) {
        finalBitStream.push((ecBlocks[b][i] >> bit) & 1);
      }
    }
  }
  for (let i = 0; i < spec.remainderBits; i++) {
    finalBitStream.push(0);
  }

  // 4. Construcción de matriz y patrones funcionales
  const size = spec.version * 4 + 17;
  const baseModules = Array.from({ length: size }, () => new Uint8Array(size));
  const isFunction = Array.from({ length: size }, () => new Uint8Array(size));

  const placeFinder = (top, left) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const isBorder = dr === -1 || dr === 7 || dc === -1 || dc === 7;
        const isOuter = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const isInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        baseModules[r][c] = !isBorder && (isOuter || isInner) ? 1 : 0;
        isFunction[r][c] = 1;
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Patrón de alineación (Versiones 2..6: centro único en size - 7, size - 7)
  if (spec.version >= 2) {
    const center = size - 7;
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const r = center + dr;
        const c = center + dc;
        const isDark =
          Math.abs(dr) === 2 ||
          Math.abs(dc) === 2 ||
          (dr === 0 && dc === 0);
        baseModules[r][c] = isDark ? 1 : 0;
        isFunction[r][c] = 1;
      }
    }
  }

  // Patrones de temporización (fila 6 y columna 6)
  for (let i = 8; i < size - 8; i++) {
    const bit = i % 2 === 0 ? 1 : 0;
    if (!isFunction[6][i]) {
      baseModules[6][i] = bit;
      isFunction[6][i] = 1;
    }
    if (!isFunction[i][6]) {
      baseModules[i][6] = bit;
      isFunction[i][6] = 1;
    }
  }

  // Módulo oscuro fijo
  baseModules[size - 8][8] = 1;
  isFunction[size - 8][8] = 1;

  // Reservar áreas de información de formato
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      isFunction[8][i] = 1;
      isFunction[i][8] = 1;
    }
  }
  for (let i = 0; i < 8; i++) {
    isFunction[8][size - 1 - i] = 1;
  }
  for (let i = 0; i < 7; i++) {
    isFunction[size - 1 - i][8] = 1;
  }

  // 5. Colocación en zigzag de los bits de datos
  let bitIdx = 0;
  let direction = -1; // -1 = hacia arriba, 1 = hacia abajo
  let col = size - 1;

  while (col > 0) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const row = direction === -1 ? size - 1 - step : step;
      for (let offset = 0; offset < 2; offset++) {
        const c = col - offset;
        if (!isFunction[row][c]) {
          baseModules[row][c] =
            bitIdx < finalBitStream.length ? finalBitStream[bitIdx++] : 0;
        }
      }
    }
    direction = -direction;
    col -= 2;
  }

  // 6. Evaluar las 8 máscaras y elegir la de menor penalización
  let bestMask = 0;
  let bestScore = Infinity;
  let bestModules = null;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = baseModules.map((row) => new Uint8Array(row));
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunction[r][c] && applyMaskCondition(mask, r, c)) {
          candidate[r][c] ^= 1;
        }
      }
    }
    writeFormatBits(candidate, size, mask);
    const score = evaluatePenaltyScore(candidate, size);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
      bestModules = candidate;
    }
  }

  return bestModules;
}

/**
 * Dibuja el código QR en un elemento <canvas> con zona silenciosa (quiet zone) de 4 módulos.
 */
export function drawQrToCanvas(canvas, text, options = {}) {
  if (!canvas || !text) return;
  const {
    pixelSize = 240,
    quietZone = 4,
    darkColor = '#000000',
    lightColor = '#FFFFFF',
  } = options;

  const matrix = encodeQrMatrix(text);
  const count = matrix.length;
  const totalModules = count + quietZone * 2;
  const scale = Math.max(4, Math.floor(pixelSize / totalModules));
  const finalPx = totalModules * scale;

  canvas.width = finalPx;
  canvas.height = finalPx;

  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = lightColor;
  ctx.fillRect(0, 0, finalPx, finalPx);

  ctx.fillStyle = darkColor;
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (matrix[r][c] === 1) {
        ctx.fillRect(
          (c + quietZone) * scale,
          (r + quietZone) * scale,
          scale,
          scale
        );
      }
    }
  }
}

/**
 * Genera y descarga una credencial PNG lista para presentar en recepción/puerta.
 */
export function downloadEventPassPng({
  registrationId,
  eventName,
  participantName,
  churchName,
}) {
  if (!registrationId) return;

  const width = 640;
  const height = 820;
  const passCanvas = document.createElement('canvas');
  passCanvas.width = width;
  passCanvas.height = height;

  const ctx = passCanvas.getContext('2d');

  // Fondo general
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Encabezado institucional eventosAD
  ctx.fillStyle = '#203B50';
  ctx.fillRect(0, 0, width, 150);

  ctx.fillStyle = '#93C5FD';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PASE DE ACCESO · eventosAD', width / 2, 48);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 26px sans-serif';
  const safeEvent = String(eventName || 'Evento').slice(0, 40);
  ctx.fillText(safeEvent, width / 2, 96);

  // Código QR centrado
  const qrCanvas = document.createElement('canvas');
  drawQrToCanvas(qrCanvas, registrationId, {
    pixelSize: 340,
    quietZone: 4,
    darkColor: '#000000',
    lightColor: '#FFFFFF',
  });

  const qrX = Math.floor((width - qrCanvas.width) / 2);
  const qrY = 185;
  ctx.drawImage(qrCanvas, qrX, qrY);

  // Código en texto monoespaciado
  const afterQrY = qrY + qrCanvas.height + 36;
  ctx.fillStyle = '#687786';
  ctx.font = '600 14px sans-serif';
  ctx.fillText('CÓDIGO DE REGISTRO', width / 2, afterQrY);

  ctx.fillStyle = '#1D2935';
  ctx.font = 'bold 22px monospace';
  ctx.fillText(String(registrationId), width / 2, afterQrY + 32);

  // Línea divisoria
  ctx.strokeStyle = '#E5E9EE';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, afterQrY + 60);
  ctx.lineTo(width - 64, afterQrY + 60);
  ctx.stroke();

  // Datos del participante
  ctx.fillStyle = '#1D2935';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(String(participantName || '').slice(0, 38), width / 2, afterQrY + 104);

  if (churchName) {
    ctx.fillStyle = '#687786';
    ctx.font = '500 18px sans-serif';
    ctx.fillText(String(churchName).slice(0, 44), width / 2, afterQrY + 138);
  }

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 14px sans-serif';
  ctx.fillText(
    'Presenta este código QR en puerta para confirmar tu ingreso.',
    width / 2,
    height - 32
  );

  // Descarga del PNG
  const dataUrl = passCanvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `pase_eventosAD_${String(registrationId).replace(/[^a-zA-Z0-9_-]/g, '')}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
// SSIM (Structural Similarity) 8-bit, setara skimage.metrics.structural_similarity:
// jendela seragam 7x7, kovarians sampel, data_range 255.
// Ditulis sendiri karena OpenCV tidak menyediakannya.

export interface SsimResult {
  // Rata-rata SSIM pada area valid (0..1).
  mean: number;
  // Peta SSIM per piksel (0..1), ukuran w*h. Tepi yang jendelanya tak muat bernilai 1.
  map: Float32Array;
}

const C1 = (0.01 * 255) ** 2;
const C2 = (0.03 * 255) ** 2;

function integral(w: number, h: number, value: (i: number) => number): Float64Array {
  const stride = w + 1;
  const out = new Float64Array(stride * (h + 1));

  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += value(y * w + x);
      out[(y + 1) * stride + (x + 1)] = out[y * stride + (x + 1)] + row;
    }
  }

  return out;
}

// `mask` (opsional, w*h; >0 = ikut dihitung) membatasi area rata-rata,
// mis. untuk membuang tepi hitam hasil warp.
export function ssim(
  a: Uint8Array,
  b: Uint8Array,
  w: number,
  h: number,
  mask?: Uint8Array,
  win = 7,
): SsimResult {
  const map = new Float32Array(w * h).fill(1);
  if (w < win || h < win) return { mean: 1, map };

  const stride = w + 1;
  const sa = integral(w, h, i => a[i]);
  const sb = integral(w, h, i => b[i]);
  const saa = integral(w, h, i => a[i] * a[i]);
  const sbb = integral(w, h, i => b[i] * b[i]);
  const sab = integral(w, h, i => a[i] * b[i]);

  const np = win * win;
  const covNorm = np / (np - 1);
  const r = (win - 1) / 2;

  const sum = (s: Float64Array, x: number, y: number) =>
    s[(y + win) * stride + (x + win)] - s[y * stride + (x + win)] - s[(y + win) * stride + x] + s[y * stride + x];

  let total = 0;
  let count = 0;

  for (let y = 0; y + win <= h; y++) {
    for (let x = 0; x + win <= w; x++) {
      const ux = sum(sa, x, y) / np;
      const uy = sum(sb, x, y) / np;
      const vx = covNorm * (sum(saa, x, y) / np - ux * ux);
      const vy = covNorm * (sum(sbb, x, y) / np - uy * uy);
      const vxy = covNorm * (sum(sab, x, y) / np - ux * uy);

      const score =
        ((2 * ux * uy + C1) * (2 * vxy + C2)) /
        ((ux * ux + uy * uy + C1) * (vx + vy + C2));

      const index = (y + r) * w + (x + r);
      map[index] = score;

      if (!mask || mask[index] > 0) {
        total += score;
        count++;
      }
    }
  }

  return { mean: count > 0 ? total / count : 0, map };
}

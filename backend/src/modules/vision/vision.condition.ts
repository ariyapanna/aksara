import {
  CONDITION_LOCAL_SSIM_THRESHOLD,
  CONDITION_MIN_ALIGN_INLIERS,
  CONDITION_MIN_DIFF_AREA_RATIO,
  CONDITION_MIN_SSIM,
} from '../../config/constants';
import type { BookCrop } from './vision.crops';
import { align } from './vision.features';
import { type Cv, encodeJpeg, Scope, toGray } from './vision.opencv';
import { ssim } from './vision.ssim';

export type ConditionComparison =
  | { aligned: false; reason: string }
  | {
      aligned: true;
      ok: boolean;
      ssim: number;
      differenceCount: number;
      // JPEG dengan lingkaran merah di tiap titik perbedaan; null bila kondisi baik.
      evidence: Buffer | null;
    };

// Pra-proses sebelum SSIM: samakan pencahayaan (CLAHE) lalu haluskan noise sensor.
function preprocess(cv: Cv, scope: Scope, gray: import('./vision.opencv').Mat) {
  const equalised = scope.track(new cv.Mat());
  const clahe = scope.track(new cv.CLAHE(2.0, new cv.Size(8, 8)));
  clahe.apply(gray, equalised);

  const smoothed = scope.track(new cv.Mat());
  cv.GaussianBlur(equalised, smoothed, new cv.Size(7, 7), 0);
  return smoothed;
}

// Membandingkan crop buku saat dipinjam dengan saat dikembalikan: sejajarkan (homography),
// hitung SSIM, lalu tandai area yang berbeda. Hasilnya petunjuk bagi pustakawan, bukan vonis.
export async function compareCondition(
  cv: Cv,
  scope: Scope,
  borrowed: BookCrop,
  returned: BookCrop,
): Promise<ConditionComparison> {
  const { homography, inliers } = align(cv, scope, returned.features, borrowed.features);

  if (!homography || inliers < CONDITION_MIN_ALIGN_INLIERS) {
    return { aligned: false, reason: 'Foto pinjam dan kembali tidak bisa disejajarkan' };
  }

  const width = borrowed.rgba.cols;
  const height = borrowed.rgba.rows;
  const size = new cv.Size(width, height);

  const alignedReturn = scope.track(new cv.Mat());
  cv.warpPerspective(returned.rgba, alignedReturn, homography, size);

  // Area hasil warp yang benar-benar berisi gambar (tepi hitam hasil warp bukan kerusakan).
  const white = scope.track(new cv.Mat(returned.rgba.rows, returned.rgba.cols, cv.CV_8UC1, new cv.Scalar(255)));
  const valid = scope.track(new cv.Mat());
  cv.warpPerspective(white, valid, homography, size);
  cv.erode(valid, valid, scope.track(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(15, 15))));

  const cleanBorrowed = preprocess(cv, scope, borrowed.gray);
  const cleanReturned = preprocess(cv, scope, toGray(cv, scope, alignedReturn));

  const { mean, map } = ssim(
    new Uint8Array(cleanBorrowed.data),
    new Uint8Array(cleanReturned.data),
    width,
    height,
    new Uint8Array(valid.data),
  );

  // Piksel yang kemiripan lokalnya rendah, hanya di area valid.
  const validData = valid.data;
  const diff = new Uint8Array(width * height);
  for (let i = 0; i < diff.length; i++) {
    if (validData[i] > 0 && map[i] < CONDITION_LOCAL_SSIM_THRESHOLD) diff[i] = 255;
  }

  const diffMat = scope.track(cv.matFromArray(height, width, cv.CV_8UC1, Array.from(diff)));
  const opened = scope.track(new cv.Mat());
  cv.morphologyEx(
    diffMat,
    opened,
    cv.MORPH_OPEN,
    scope.track(cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5))),
  );

  const contours = scope.track(new cv.MatVector());
  const hierarchy = scope.track(new cv.Mat());
  cv.findContours(opened, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

  const annotated = scope.track(alignedReturn.clone());
  const minArea = CONDITION_MIN_DIFF_AREA_RATIO * width * height;
  const marginX = width * 0.05;
  const marginY = height * 0.05;
  let differenceCount = 0;

  for (let i = 0; i < contours.size(); i++) {
    const contour = contours.get(i);
    const area = cv.contourArea(contour);
    const { center, radius } = cv.minEnclosingCircle(contour);
    contour.delete();

    if (area < minArea) continue;
    // Selisih di tepi biasanya hanya bayangan/pinggir meja.
    if (center.x <= marginX || center.x >= width - marginX) continue;
    if (center.y <= marginY || center.y >= height - marginY) continue;

    differenceCount++;
    const r = Math.round(radius) + 8;
    cv.circle(annotated, new cv.Point(Math.round(center.x), Math.round(center.y)), r, new cv.Scalar(255, 0, 0, 255), 3);
    cv.putText(
      annotated,
      `Diff #${differenceCount}`,
      new cv.Point(Math.round(center.x) - 25, Math.round(center.y) - r - 5),
      cv.FONT_HERSHEY_SIMPLEX,
      0.5,
      new cv.Scalar(255, 0, 0, 255),
      2,
    );
  }

  const ok = mean >= CONDITION_MIN_SSIM && differenceCount === 0;

  return {
    aligned: true,
    ok,
    ssim: Math.round(mean * 10_000) / 100,
    differenceCount,
    evidence: ok ? null : await encodeJpeg(annotated),
  };
}

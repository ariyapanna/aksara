import {
  VISION_CROP_MAX_SIDE,
  VISION_MAX_BOOK_AREA_RATIO,
  VISION_MIN_BOOK_AREA_RATIO,
} from '../../config/constants';
import { extractFeatures, type Features } from './vision.features';
import { type Cv, type Mat, Scope, toGray } from './vision.opencv';

export interface BookCrop {
  rect: { x: number; y: number; width: number; height: number };
  // Luas kontur pada foto asal; dipakai untuk memilih kandidat terbesar.
  area: number;
  // Crop RGBA yang sudah dinormalkan ke sisi terpanjang <= VISION_CROP_MAX_SIDE.
  rgba: Mat;
  gray: Mat;
  features: Features;
}

const PADDING = 10;

// Mengubah crop menjadi ukuran kerja yang seragam dan menghitung fitur ORB-nya sekali.
export function prepareCrop(
  cv: Cv,
  scope: Scope,
  source: Mat,
  rect: BookCrop['rect'],
  area: number,
): BookCrop {
  const roi = scope.track(source.roi(new cv.Rect(rect.x, rect.y, rect.width, rect.height)));
  const scale = Math.min(1, VISION_CROP_MAX_SIDE / Math.max(rect.width, rect.height));
  const rgba = scope.track(new cv.Mat());

  cv.resize(
    roi,
    rgba,
    new cv.Size(Math.round(rect.width * scale), Math.round(rect.height * scale)),
    0,
    0,
    cv.INTER_AREA,
  );

  const gray = toGray(cv, scope, rgba);
  return { rect, area, rgba, gray, features: extractFeatures(cv, scope, gray) };
}

// Mengisolasi buku-buku di foto meja lewat kontur tepi (Canny + closing), seperti prototipe awal.
// Hanya `expected` kontur terbesar yang dipakai (sisanya dianggap bayangan/benda lain),
// lalu diurutkan dari kiri ke kanan.
export function detectBookCrops(cv: Cv, scope: Scope, frame: Mat, expected: number): BookCrop[] {
  const frameArea = frame.cols * frame.rows;

  const gray = toGray(cv, scope, frame);
  const blurred = scope.track(new cv.Mat());
  cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);

  const edges = scope.track(new cv.Mat());
  cv.Canny(blurred, edges, 50, 150);

  const closed = scope.track(new cv.Mat());
  const kernel = scope.track(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(5, 5)));
  cv.morphologyEx(edges, closed, cv.MORPH_CLOSE, kernel);

  const contours = scope.track(new cv.MatVector());
  const hierarchy = scope.track(new cv.Mat());
  cv.findContours(closed, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

  const candidates: { rect: BookCrop['rect']; area: number }[] = [];

  for (let i = 0; i < contours.size(); i++) {
    const contour = contours.get(i);
    const area = cv.contourArea(contour);
    const box = cv.boundingRect(contour);
    contour.delete();

    if (area < VISION_MIN_BOOK_AREA_RATIO * frameArea) continue;
    if (box.width * box.height > VISION_MAX_BOOK_AREA_RATIO * frameArea) continue;

    const aspect = box.width / box.height;
    if (aspect <= 0.3 || aspect >= 3.0) continue;

    const x1 = Math.max(0, box.x - PADDING);
    const y1 = Math.max(0, box.y - PADDING);
    const x2 = Math.min(frame.cols, box.x + box.width + PADDING);
    const y2 = Math.min(frame.rows, box.y + box.height + PADDING);

    candidates.push({ rect: { x: x1, y: y1, width: x2 - x1, height: y2 - y1 }, area });
  }

  return candidates
    .sort((a, b) => b.area - a.area)
    .slice(0, expected)
    .sort((a, b) => a.rect.x - b.rect.x)
    .map(({ rect, area }) => prepareCrop(cv, scope, frame, rect, area));
}

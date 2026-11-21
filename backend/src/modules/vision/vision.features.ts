import { type Cv, type Mat, Scope } from './vision.opencv';

const ORB_FEATURES = 2000;
// Rasio Lowe: pasangan hanya dipakai bila jauh lebih baik dari kandidat kedua.
const RATIO = 0.75;
const RANSAC_REPROJ_THRESHOLD = 5;

export interface Features {
  // Koordinat keypoint [x0, y0, x1, y1, ...]
  points: Float32Array;
  descriptors: Mat | null;
  count: number;
}

export function extractFeatures(cv: Cv, scope: Scope, gray: Mat): Features {
  const orb = scope.track(new cv.ORB(ORB_FEATURES));
  const keypoints = scope.track(new cv.KeyPointVector());
  const descriptors = scope.track(new cv.Mat());
  orb.detectAndCompute(gray, scope.track(new cv.Mat()), keypoints, descriptors);

  const count = keypoints.size();
  const points = new Float32Array(count * 2);

  for (let i = 0; i < count; i++) {
    const point = keypoints.get(i).pt;
    points[i * 2] = point.x;
    points[i * 2 + 1] = point.y;
  }

  return { points, descriptors: count > 0 && !descriptors.empty() ? descriptors : null, count };
}

export interface Alignment {
  // Memetakan titik `query` ke ruang `train`; null bila tidak bisa dihitung.
  homography: Mat | null;
  // Jumlah pasangan fitur yang konsisten secara geometri (inlier RANSAC).
  inliers: number;
}

// Ukuran kecocokan geometris dua gambar: ORB + ratio test + homography RANSAC.
// Berbeda dengan sekadar menghitung pasangan terdekat, pasangan acak tidak lolos
// verifikasi geometri sehingga jauh lebih kecil kemungkinan salah cocok.
export function align(cv: Cv, scope: Scope, query: Features, train: Features): Alignment {
  if (!query.descriptors || !train.descriptors || query.count < 8 || train.count < 8) {
    return { homography: null, inliers: 0 };
  }

  const matcher = scope.track(new cv.BFMatcher(cv.NORM_HAMMING, false));
  const knn = scope.track(new cv.DMatchVectorVector());
  matcher.knnMatch(query.descriptors, train.descriptors, knn, 2);

  const src: number[] = [];
  const dst: number[] = [];

  for (let i = 0; i < knn.size(); i++) {
    const pair = knn.get(i);
    if (pair.size() < 2) continue;

    const best = pair.get(0);
    const second = pair.get(1);
    if (best.distance >= RATIO * second.distance) continue;

    src.push(query.points[best.queryIdx * 2], query.points[best.queryIdx * 2 + 1]);
    dst.push(train.points[best.trainIdx * 2], train.points[best.trainIdx * 2 + 1]);
  }

  if (src.length / 2 < 4) return { homography: null, inliers: 0 };

  const srcMat = scope.track(cv.matFromArray(src.length / 2, 1, cv.CV_32FC2, src));
  const dstMat = scope.track(cv.matFromArray(dst.length / 2, 1, cv.CV_32FC2, dst));
  const mask = scope.track(new cv.Mat());
  const homography = scope.track(
    cv.findHomography(srcMat, dstMat, cv.RANSAC, RANSAC_REPROJ_THRESHOLD, mask),
  );

  if (!homography || homography.empty()) return { homography: null, inliers: 0 };

  let inliers = 0;
  for (let i = 0; i < mask.rows; i++) if (mask.data[i]) inliers++;

  return { homography, inliers };
}

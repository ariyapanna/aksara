import { VISION_FRAME_MAX_SIDE, VISION_MIN_IDENTITY_INLIERS } from '../../config/constants';
import { type BookCrop, detectBookCrops } from './vision.crops';
import { align, type Features } from './vision.features';
import { type Cv, decodeImage, Scope } from './vision.opencv';

export interface BookReference {
  key: string;
  features: Features;
  readerId?: string;
}

export interface Placement {
  key: string;
  // Indeks crop (urut kiri ke kanan) tempat buku ini ditemukan; null bila tidak ada crop tersisa.
  cropIndex: number | null;
  inliers: number;
  verified: boolean;
  note?: string;
}

export interface PhotoAnalysis {
  crops: BookCrop[];
  placements: Placement[];
  mode: 'positional' | 'assignment';
}
// Memori crop dimiliki `scope` yang dipakai pemanggil; release() setelah selesai.

// Menugaskan tiap buku ke satu crop berbeda dengan total inlier terbesar (backtracking;
// jumlah buku dibatasi kuota pinjam sehingga kecil).
function bestAssignment(scores: number[][], cropCount: number): (number | null)[] {
  const bookCount = scores.length;
  let best: (number | null)[] = Array(bookCount).fill(null);
  let bestTotal = -1;

  const walk = (book: number, used: boolean[], current: (number | null)[], total: number) => {
    if (book === bookCount) {
      if (total > bestTotal) {
        bestTotal = total;
        best = [...current];
      }
      return;
    }

    for (let crop = 0; crop < cropCount; crop++) {
      if (used[crop]) continue;
      used[crop] = true;
      current[book] = crop;
      walk(book + 1, used, current, total + scores[book][crop]);
      used[crop] = false;
    }

    // Buku tanpa crop (crop kurang dari buku).
    if (cropCount < bookCount) {
      current[book] = null;
      walk(book + 1, used, current, total);
    }
  };

  walk(0, Array(cropCount).fill(false), Array(bookCount).fill(null), 0);
  return best;
}

// Mencari tiap buku (lewat sampulnya) di foto. `expectedCrops` = jumlah buku yang seharusnya
// ada di foto (bisa lebih banyak dari `refs`, mis. foto peminjaman berisi buku lain).
export async function analysePhoto(
  cv: Cv,
  scope: Scope,
  photo: Buffer,
  refs: BookReference[],
  expectedCrops: number,
  readerOrder: string[] = [],
): Promise<PhotoAnalysis> {
  const frame = await decodeImage(cv, scope, photo, VISION_FRAME_MAX_SIDE);
  const crops = detectBookCrops(cv, scope, frame, expectedCrops);

  const scores = refs.map(ref =>
    crops.map(crop => align(cv, scope, ref.features, crop.features).inliers),
  );

  // Mode posisi: tiap reader berada di sisi tetap pada foto, jadi tag yang tertukar di antara
  // dua buku ikut ketahuan. Hanya berlaku bila urutannya dikonfigurasi dan jumlah pas.
  const readerIndex = refs.map(ref => (ref.readerId ? readerOrder.indexOf(ref.readerId) : -1));
  const positional =
    refs.length >= 2 &&
    crops.length === refs.length &&
    readerIndex.every(index => index >= 0) &&
    new Set(readerIndex).size === refs.length;

  let assignment: (number | null)[];

  if (positional) {
    const order = refs.map((_, i) => i).sort((a, b) => readerIndex[a] - readerIndex[b]);
    assignment = Array(refs.length).fill(null);
    order.forEach((refIndex, position) => {
      assignment[refIndex] = position;
    });
  } else {
    assignment = bestAssignment(scores, crops.length);
  }

  const placements = refs.map((ref, i): Placement => {
    const cropIndex = assignment[i];
    const inliers = cropIndex === null ? 0 : scores[i][cropIndex];
    const verified = inliers >= VISION_MIN_IDENTITY_INLIERS;

    let note: string | undefined;
    if (cropIndex === null) {
      note = 'Buku tidak ditemukan di foto';
    } else if (!verified) {
      const elsewhere = scores[i].some(
        (score, crop) => crop !== cropIndex && score >= VISION_MIN_IDENTITY_INLIERS,
      );
      note = elsewhere
        ? 'Sampul cocok dengan buku di posisi lain; tag RFID kemungkinan tertukar'
        : 'Sampul tidak cocok dengan buku di foto';
    }

    return { key: ref.key, cropIndex, inliers, verified, note };
  });

  return { crops, placements, mode: positional ? 'positional' : 'assignment' };
}

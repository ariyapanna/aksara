/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = (pgm) => {
    // Foto yang benar-benar diambil kamera Raspberry Pi (lewat /captures).
    // Hanya foto di tabel ini yang diterima sebagai bukti pinjam/kembali, karena
    // POST /photos terbuka dan foto sampul orang lain bisa diunggah di sana.
    pgm.createTable('captured_photos', {
        photo_path: {
            type: 'text',
            primaryKey: true,
        },
        created_at: {
            type: 'timestamptz',
            notNull: true,
            default: pgm.func('current_timestamp'),
        },
    });

    // Hasil perbandingan kondisi buku (foto pinjam vs foto kembali), satu baris per buku
    // yang dikembalikan. Informasi untuk pustakawan; tidak menghalangi pengembalian.
    pgm.createTable('return_condition_checks', {
        id: {
            type: 'uuid',
            primaryKey: true,
            default: pgm.func('gen_random_uuid()'),
        },
        return_id: {
            type: 'uuid',
            notNull: true,
            references: 'returns',
            onDelete: 'CASCADE',
        },
        loan_item_id: {
            type: 'uuid',
            notNull: true,
            references: 'loan_items',
            onDelete: 'CASCADE',
        },
        status: {
            type: 'text',
            notNull: true,
            check: "status IN ('OK', 'DIFFERENCE_DETECTED', 'UNAVAILABLE')",
        },
        ssim_score: { type: 'numeric(5,2)' }, // 0-100
        difference_count: { type: 'integer' },
        // Foto bukti dengan lingkaran merah di titik perbedaan, mis. /uploads/<file>.jpg
        evidence_path: { type: 'text' },
        note: { type: 'text' },
        created_at: {
            type: 'timestamptz',
            notNull: true,
            default: pgm.func('current_timestamp'),
        },
    });
    pgm.createIndex('return_condition_checks', 'return_id');
    pgm.createIndex('return_condition_checks', 'loan_item_id');
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
    pgm.dropTable('return_condition_checks');
    pgm.dropTable('captured_photos');
};

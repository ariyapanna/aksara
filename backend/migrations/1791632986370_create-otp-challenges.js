/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = (pgm) => {
    // Satu baris per OTP yang dikirim ke email mahasiswa. Kode tidak disimpan polos,
    // hanya hash-nya. Setelah kode benar, baris yang sama menyimpan hash token bukti
    // verifikasi yang wajib dibawa saat POST /loans (sekali pakai).
    pgm.createTable('otp_challenges', {
        id: {
            type: 'uuid',
            primaryKey: true,
            default: pgm.func('gen_random_uuid()'),
        },
        student_id: {
            type: 'uuid',
            notNull: true,
            references: 'students',
            onDelete: 'CASCADE',
        },
        code_hash: { type: 'text', notNull: true },
        expires_at: { type: 'timestamptz', notNull: true },
        // Jumlah salah input; kode hangus bila melewati batas.
        attempts: { type: 'integer', notNull: true, default: 0 },
        verified_at: { type: 'timestamptz' },
        token_hash: { type: 'text' },
        token_expires_at: { type: 'timestamptz' },
        consumed_at: { type: 'timestamptz' },
        created_at: {
            type: 'timestamptz',
            notNull: true,
            default: pgm.func('current_timestamp'),
        },
    });
    pgm.createIndex('otp_challenges', ['student_id', { name: 'created_at', sort: 'DESC' }]);
    pgm.createIndex('otp_challenges', 'token_hash', {
        unique: true,
        where: 'token_hash IS NOT NULL',
    });
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
    pgm.dropTable('otp_challenges');
};

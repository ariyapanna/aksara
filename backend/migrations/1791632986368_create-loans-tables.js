/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = (pgm) => {
    // Satu transaksi peminjaman bisa berisi beberapa buku.
    pgm.createTable('loans', {
        id: {
            type: 'uuid',
            primaryKey: true,
            default: pgm.func('gen_random_uuid()'),
        },
        student_id: {
            type: 'uuid',
            notNull: true,
            references: 'students',
            onDelete: 'RESTRICT',
        },
        loaned_at: {
            type: 'timestamptz',
            notNull: true,
            default: pgm.func('current_timestamp'),
        },
        due_at: {
            type: 'timestamptz',
            notNull: true,
        },
        // Path foto buku saat dipinjam, mis. /uploads/<file>.jpg
        photo_path: {
            type: 'text',
        },
    });
    pgm.createIndex('loans', 'student_id');

    // Satu transaksi pengembalian bisa berisi beberapa buku.
    pgm.createTable('returns', {
        id: {
            type: 'uuid',
            primaryKey: true,
            default: pgm.func('gen_random_uuid()'),
        },
        student_id: {
            type: 'uuid',
            notNull: true,
            references: 'students',
            onDelete: 'RESTRICT',
        },
        returned_at: {
            type: 'timestamptz',
            notNull: true,
            default: pgm.func('current_timestamp'),
        },
        // Path foto buku saat dikembalikan, mis. /uploads/<file>.jpg
        photo_path: {
            type: 'text',
        },
    });
    pgm.createIndex('returns', 'student_id');

    // return_id / returned_at NULL = buku masih dipinjam.
    pgm.createTable('loan_items', {
        id: {
            type: 'uuid',
            primaryKey: true,
            default: pgm.func('gen_random_uuid()'),
        },
        loan_id: {
            type: 'uuid',
            notNull: true,
            references: 'loans',
            onDelete: 'CASCADE',
        },
        book_id: {
            type: 'uuid',
            notNull: true,
            references: 'books',
            onDelete: 'RESTRICT',
        },
        return_id: {
            type: 'uuid',
            references: 'returns',
            onDelete: 'RESTRICT',
        },
        returned_at: {
            type: 'timestamptz',
        },
    });
    pgm.createIndex('loan_items', 'loan_id');

    // Jaminan di level database: satu buku fisik hanya boleh punya
    // satu peminjaman aktif, walau ada request yang berbarengan.
    pgm.createIndex('loan_items', 'book_id', {
        name: 'loan_items_one_active_per_book',
        unique: true,
        where: 'returned_at IS NULL',
    });
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
    pgm.dropTable('loan_items');
    pgm.dropTable('returns');
    pgm.dropTable('loans');
};

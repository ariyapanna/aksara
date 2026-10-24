/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = (pgm) => {
    pgm.createTable('students', {
        id: {
            type: 'uuid',
            primaryKey: true,
            default: pgm.func('gen_random_uuid()'),
        },
        // NIM = isi QR code mahasiswa; dipakai sebagai kunci interaksi di API.
        nim: {
            type: 'varchar(32)',
            notNull: true,
            unique: true,
        },
        name: {
            type: 'varchar(255)',
            notNull: true,
        },
        // Tujuan pengiriman OTP.
        email: {
            type: 'varchar(255)',
            notNull: true,
        },
        created_at: {
            type: 'timestamptz',
            notNull: true,
            default: pgm.func('current_timestamp'),
        },
    });
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
    pgm.dropTable('students');
};

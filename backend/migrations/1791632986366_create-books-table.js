/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @param run {() => void | undefined}
 * @returns {Promise<void> | void}
 */
export const up = (pgm) => {
    pgm.createTable('books', {
        id: {
            type: 'uuid',
            primaryKey: true,
            default: pgm.func('gen_random_uuid()'),
        },
        rfid_uid: {
            type: 'varchar(255)',
            notNull: true,
            unique: true,
        },
        title: {
            type: 'varchar(255)',
            notNull: true,
        },
        author: {
            type: 'varchar(255)',
            notNull: true,
        },
        isbn: {
            type: 'varchar(255)',
            notNull: true,
            unique: true,
        },
        cover_image_url: {
            type: 'varchar(255)',
            notNull: true,
        },
        // Metadata opsional. Makin lengkap, makin akurat pencarian chatbot
        // (semuanya ikut di-embed, lihat modules/chatbot/chatbot.document.ts).
        description: { type: 'text' },
        subjects: { type: 'text' }, // dipisah koma, mis. "Pemrograman, Python"
        publisher: { type: 'varchar(255)' },
        publish_year: { type: 'integer' },
        language: { type: 'varchar(64)' },
        page_count: { type: 'integer' },
        // Lokasi rak untuk chatbot, mis. "Lantai 2 - Rak C-14 - Baris 3".
        shelf_location: { type: 'varchar(255)' },
        created_at: {
            type: 'timestamp',
            notNull: true,
            default: pgm.func('current_timestamp'),
        },
        updated_at: {
            type: 'timestamp',
            notNull: true,
            default: pgm.func('current_timestamp'),
        },
    });

    // --- Pencarian semantik chatbot (pgvector) ------------------------------
    pgm.createExtension('vector', { ifNotExists: true });

    // Satu baris per (buku, jenis). kind='text' = embedding metadata teks,
    // kind='cover' = embedding gambar sampul. Model sama => ruang vektor sama,
    // jadi query teks juga bisa dicocokkan dengan sampul.
    // halfvec(3072) = ukuran gemini-embedding-2; halfvec mengizinkan HNSW > 2000 dimensi.
    pgm.createTable('book_embeddings', {
        book_id: {
            type: 'uuid',
            notNull: true,
            references: 'books',
            onDelete: 'CASCADE',
        },
        kind: { type: 'text', notNull: true, check: "kind IN ('text', 'cover')" },
        document: { type: 'text' }, // teks persis yang di-embed (kind='text')
        content_hash: { type: 'text', notNull: true }, // lewati embed ulang bila tak berubah
        embedding: { type: 'halfvec(3072)', notNull: true },
        updated_at: {
            type: 'timestamptz',
            notNull: true,
            default: pgm.func('current_timestamp'),
        },
    });
    pgm.addConstraint('book_embeddings', 'book_embeddings_pkey', {
        primaryKey: ['book_id', 'kind'],
    });
    pgm.sql(`CREATE INDEX book_embeddings_text_hnsw ON book_embeddings
             USING hnsw (embedding halfvec_cosine_ops) WHERE kind = 'text'`);
    pgm.sql(`CREATE INDEX book_embeddings_cover_hnsw ON book_embeddings
             USING hnsw (embedding halfvec_cosine_ops) WHERE kind = 'cover'`);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @param run {() => void | undefined}
 * @returns {Promise<void> | void}
 */
export const down = (pgm) => {
    // ifExists: DB yang dimigrasi sebelum tabel ini ditambahkan tidak punya book_embeddings.
    pgm.dropTable('book_embeddings', { ifExists: true });
    pgm.dropTable('books');
};

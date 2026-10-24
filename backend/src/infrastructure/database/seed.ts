import 'dotenv/config';
import { postgres } from './postgres';

// Data contoh untuk development. Aman dijalankan berulang kali.
async function seed(): Promise<void> {
  await postgres.query(
    `INSERT INTO students (nim, name, email) VALUES
       ('2310101023', 'John Doe', 'ariya.panna@student.pradita.ac.id')
     ON CONFLICT (nim) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email`,
  );

  await postgres.query(
    `INSERT INTO books (rfid_uid, title, author, isbn, cover_image_url) VALUES
       ('724CCCF5', 'THE PICTURE OF DORIAN GRAY', 'OSCAR WILDE', '9780141439570', 'https://placehold.co/200x300'),
       ('7F10D20F', 'Dasar-Dasar Basis Data', 'Contoh Penulis', '9786020000001', 'https://placehold.co/200x300')
     ON CONFLICT (rfid_uid) DO NOTHING`,
  );

  console.log('Seed selesai');
}

seed()
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => postgres.end());

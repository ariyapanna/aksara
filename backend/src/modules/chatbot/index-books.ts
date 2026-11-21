import 'dotenv/config';
import { postgres } from '../../infrastructure/database/postgres';
import { chatbotService } from './chatbot.services';

// Dijalankan lewat `npm run index:books [-- --force] [-- --limit=N]`.
// Jalankan lagi setiap ada buku baru atau metadata buku berubah.
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const limitArg = args.find(arg => arg.startsWith('--limit='));

  const result = await chatbotService.indexBooks({
    force: args.includes('--force'),
    limit: limitArg ? Number(limitArg.split('=')[1]) : undefined,
    onProgress: console.log,
  });

  console.log(`Selesai. embedded=${result.embedded} unchanged=${result.unchanged} total=${result.total}`);
}

main()
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => postgres.end());

const http = require('http');
const path = require('path');
const fs = require('fs/promises');
const { Command } = require('commander');

const program = new Command();

program
  .requiredOption('-h, --host <address>', 'адреса сервера')
  .requiredOption('-p, --port <number>', 'порт сервера')
  .requiredOption('-c, --cache <path>', 'шлях до теки кешу');

program.parse(process.argv);

const options = program.opts();
const host = options.host;
const port = Number(options.port);
const cacheDir = path.resolve(options.cache);

if (Number.isNaN(port) || port <= 0) {
  console.error('Помилка: порт має бути додатним числом');
  process.exit(1);
}

async function main() {
  await fs.mkdir(cacheDir, { recursive: true });

  const server = http.createServer(async (req, res) => {
    res.writeHead(501, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Ще не реалізовано');
  });

  server.listen(port, host, () => {
    console.log(`Сервер запущено на http://${host}:${port}`);
  });
}

main().catch((err) => {
  console.error('Помилка запуску:', err.message);
  process.exit(1);
});

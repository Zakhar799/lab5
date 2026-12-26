const http = require('http');
const path = require('path');
const fs = require('fs/promises');
const { Command } = require('commander');
const superagent = require('superagent');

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

function getCacheFilePath(urlPath) {
  const cleanPath = (urlPath || '/').split('?')[0];
  const code = cleanPath.replace(/^\/+/, '');
  if (!/^\d{3}$/.test(code)) {
    return null;
  }
  return path.join(cacheDir, `${code}.jpg`);
}

async function readRequestBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

async function main() {
  await fs.mkdir(cacheDir, { recursive: true });

  const server = http.createServer(async (req, res) => {
    const filePath = getCacheFilePath(req.url);

    if (!filePath) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Некоректний шлях: очікується /<код_статусу>, наприклад /200');
      return;
    }

    if (req.method === 'GET') {
      try {
        const cachedData = await fs.readFile(filePath);
        res.writeHead(200, {
          'Content-Type': 'image/jpeg',
          'X-Cache': 'HIT',
        });
        res.end(cachedData);
        return;
      } catch (err) {
        if (err.code !== 'ENOENT') {
          res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Помилка читання кешу');
          return;
        }
      }

      const code = path.basename(filePath, '.jpg');
      try {
        const response = await superagent
          .get(`https://http.cat/${code}`)
          .buffer(true)
          .parse(superagent.parse.image);

        const imageBuffer = response.body;
        await fs.writeFile(filePath, imageBuffer);

        res.writeHead(200, {
          'Content-Type': 'image/jpeg',
          'X-Cache': 'MISS',
        });
        res.end(imageBuffer);
      } catch (err) {
        if (err.status === 404) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Картинку не знайдено на http.cat');
          return;
        }
        res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Помилка запиту до http.cat');
      }
      return;
    }

    if (req.method === 'PUT') {
      try {
        const body = await readRequestBody(req);
        if (body.length === 0) {
          res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Порожнє тіло запиту');
          return;
        }
        await fs.writeFile(filePath, body);
        res.writeHead(201, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Збережено в кеш');
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Помилка запису в кеш');
      }
      return;
    }

    if (req.method === 'DELETE') {
      try {
        await fs.unlink(filePath);
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Видалено з кешу');
      } catch (err) {
        if (err.code === 'ENOENT') {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Файл у кеші не знайдено');
          return;
        }
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Помилка видалення з кешу');
      }
      return;
    }

    res.writeHead(405, {
      'Allow': 'GET, PUT, DELETE',
      'Content-Type': 'text/plain; charset=utf-8',
    });
    res.end('Метод не підтримується');
  });

  server.listen(port, host, () => {
    console.log(`Сервер запущено на http://${host}:${port}`);
  });
}

main().catch((err) => {
  console.error('Помилка запуску:', err.message);
  process.exit(1);
});

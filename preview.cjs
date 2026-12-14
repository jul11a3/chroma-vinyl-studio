const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs/promises');

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.ttf': 'font/ttf'
};

const server = http.createServer(async (request, response) => {
  const filename = new URL(request.url, 'http://localhost').pathname.slice(1) || 'index.html';
  if (!/^(?:(?:covers|fonts)\/)?[a-zA-Z0-9_-]+\.(html|css|js|jpg|ttf)$/.test(filename)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const body = await fs.readFile(path.join(__dirname, 'dist', filename));
    response.writeHead(200, {'Content-Type': types[path.extname(filename)]}).end(body);
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
  }
});

if (require.main === module) {
  server.listen(4317, '127.0.0.1', () => {
    console.log('http://127.0.0.1:4317/');
  });
}

module.exports = server;

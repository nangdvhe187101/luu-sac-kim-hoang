const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

let DEFAULT_PORT = parseInt(process.env.PORT || '3000', 10);
const ROOT_DIR = __dirname;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.eot': 'application/vnd.ms-fontobject',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
};

const COMPRESSIBLE_EXTS = new Set(['.html', '.css', '.js', '.json', '.svg']);

const server = http.createServer((req, res) => {
  let parsedUrl = req.url.split('?')[0];
  let safePath = path.normalize(decodeURIComponent(parsedUrl)).replace(/^(\.\.[\/\\])+/, '');

  // Handle API mock (e.g. Payload CMS auth check /api/users/me or search /api/search)
  if (safePath === '/api/search' || safePath.startsWith('/api/search')) {
    const urlObj = new URL(req.url, 'http://localhost');
    const query = (urlObj.searchParams.get('q') || '').trim().toLowerCase();
    
    let searchData = [];
    try {
      searchData = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'search-index.json'), 'utf8'));
    } catch (e) {}

    const results = query ? searchData.filter(item => {
      return (item.title && item.title.toLowerCase().includes(query)) ||
             (item.excerpt && item.excerpt.toLowerCase().includes(query));
    }).slice(0, 15) : [];

    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ docs: results }));
    return;
  }

  if (safePath === '/api/paintings') {
    fetch('https://kim-hoang-gallery-api.chibtkhs180128.workers.dev/api/paintings', { cache: 'no-store' })
      .then(async (r) => {
        const body = await r.text();
        res.writeHead(r.status, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store'
        });
        res.end(body);
      })
      .catch((err) => {
        res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: String((err && err.message) || err) }));
      });
    return;
  }

  if (safePath.startsWith('/api/') || safePath === '/api') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ user: null }));
    return;
  }
  
  const routeMap = {
    '/': '/index.html',
    '/vi': '/index.html',
    '/3d': '/trien-lam-3d/threejs-3d-room.html',
    '/3d-tour': '/trien-lam-3d/threejs-3d-room.html',
    '/trien-lam-3d/threejs-museum.html': '/trien-lam-3d/threejs-3d-room.html',
    '/vi/3d': '/trien-lam-3d/threejs-3d-room.html',
    '/vi/visit/3d': '/trien-lam-3d/threejs-3d-room.html',
    '/gioi-thieu': '/vi/introduction/index.html',
    '/introduction': '/vi/introduction/index.html',
    '/luu-sac-kim-hoang': '/vi/introduction/index.html',
    '/nghe-nhan': '/vi/introduction/nghe-nhan/index.html',
    '/nghe-nhan/dao-dinh-chung': '/vi/introduction/nghe-nhan/dao-dinh-chung/index.html',
    '/nghe-nhan/nguyen-thi-thu-hoa': '/vi/introduction/nghe-nhan/nguyen-thi-thu-hoa/index.html',
    '/doi-tac': '/vi/introduction/doi-tac/index.html',
    '/nha-tai-tro': '/vi/introduction/doi-tac/nha-tai-tro/index.html',
    '/bao-tro-truyen-thong': '/vi/introduction/doi-tac/bao-tro-truyen-thong/index.html',
    '/tham-quan': '/vi/visit/index.html',
    '/visit': '/vi/visit/index.html',
    '/tranh': '/vi/visit/tranh/index.html',
    '/hanh-trinh': '/vi/visit/hanh-trinh/index.html',
    '/hanh-trinh/chi-tiet': '/vi/visit/hanh-trinh/chi-tiet/index.html',
    '/san-pham': '/vi/services/index.html',
    '/san-pham-sang-tao': '/vi/services/index.html',
    '/services': '/vi/services/index.html',
    '/qua-tang': '/vi/services/souvenirs/index.html',
    '/qua-tang-luu-niem': '/vi/services/souvenirs/index.html',
    '/qua-luu-niem': '/vi/services/souvenirs/index.html',
    '/tranh-sang-tao': '/vi/services/souvenirs/index.html',
    '/tranh-ve-3d': '/vi/services/tranh-ve-3d/index.html',
    '/creative-products': '/vi/services/souvenirs/index.html',
    '/su-kien': '/vi/events/index.html',
    '/events': '/vi/events/index.html',
    '/tin-tuc': '/vi/posts/index.html',
    '/posts': '/vi/posts/index.html',
    '/news': '/vi/posts/index.html',
    '/tim-kiem': '/vi/search/index.html',
    '/search': '/vi/search/index.html'
  };

  const norm = safePath.replace(/\/$/, '') || '/';
  if (routeMap[norm]) {
    safePath = routeMap[norm];
  }

  let filePath = path.join(ROOT_DIR, safePath);

  // 1. Direct file check
  if (fs.existsSync(filePath)) {
    const stats = fs.statSync(filePath);
    if (stats.isFile()) {
      return serveFile(filePath, req, res, stats);
    }
    if (stats.isDirectory()) {
      const dirIndex = path.join(filePath, 'index.html');
      if (fs.existsSync(dirIndex)) {
        return serveFile(dirIndex, req, res);
      }
    }
  }

  // 2. Try with .html extension
  if (!path.extname(safePath)) {
    const htmlPath = filePath + '.html';
    if (fs.existsSync(htmlPath)) {
      return serveFile(htmlPath, req, res);
    }

    const nestedIndex = path.join(filePath, 'index.html');
    if (fs.existsSync(nestedIndex)) {
      return serveFile(nestedIndex, req, res);
    }

    // Default fallback to index.html
    return serveFile(path.join(ROOT_DIR, 'index.html'), req, res);
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('404 Not Found');
});

function serveFile(filePath, req, res, stats) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const isHtml = ext === '.html';

  if (!stats) {
    try {
      stats = fs.statSync(filePath);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
  }

  const cacheControl = isHtml
    ? 'no-cache, must-revalidate'
    : 'public, max-age=604800, stale-while-revalidate=86400';

  res.setHeader('Access-Control-Allow-Origin', '*');

  // Dynamic component injection for HTML (Single footer.html file source)
  if (isHtml) {
    try {
      let htmlContent = fs.readFileSync(filePath, 'utf8');
      const isEnPage = path.relative(ROOT_DIR, filePath).split(path.sep)[0] === 'en';
      const footerPath = path.join(ROOT_DIR, isEnPage ? 'en/footer.html' : 'footer.html');
      if (fs.existsSync(footerPath)) {
        const footerHtml = fs.readFileSync(footerPath, 'utf8');
        if (htmlContent.includes('id="site-footer-container"')) {
          // Thay cả khối <footer>...</footer> (không dừng ở thẻ </div> đầu tiên bên trong footer,
          // nếu không phần đuôi footer cũ sẽ bị sót lại và hiện thành footer thứ hai)
          const containerWithFooter = /<div id="site-footer-container">\s*<footer[\s\S]*?<\/footer>\s*<\/div>/;
          htmlContent = htmlContent.replace(
            containerWithFooter.test(htmlContent) ? containerWithFooter : /<div id="site-footer-container">\s*<\/div>/,
            () => `<div id="site-footer-container">${footerHtml}</div>`
          );
        } else if (htmlContent.includes('<!-- INCLUDE:FOOTER -->')) {
          htmlContent = htmlContent.replace('<!-- INCLUDE:FOOTER -->', footerHtml);
        } else if (htmlContent.includes('<footer class="site-footer')) {
          htmlContent = htmlContent.replace(/<footer class="site-footer[\s\S]*?<\/footer>/, footerHtml);
        }
      }

      const htmlBuffer = Buffer.from(htmlContent, 'utf8');
      const acceptEncoding = req.headers['accept-encoding'] || '';

      if (acceptEncoding.includes('gzip') && htmlBuffer.length > 1024) {
        zlib.gzip(htmlBuffer, (err, gzipped) => {
          if (err) {
            res.writeHead(500);
            return res.end();
          }
          res.writeHead(200, {
            'Content-Type': contentType,
            'Content-Encoding': 'gzip',
            'Vary': 'Accept-Encoding',
            'Cache-Control': cacheControl,
            'Content-Length': gzipped.length,
          });
          res.end(gzipped);
        });
        return;
      }

      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': cacheControl,
        'Content-Length': htmlBuffer.length,
      });
      res.end(htmlBuffer);
      return;
    } catch (e) {
      console.error('Error serving HTML:', e);
    }
  }

  const range = req.headers.range;
  if (range && stats.size > 0) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : stats.size - 1;
    const chunksize = (end - start) + 1;

    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stats.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunksize,
      'Content-Type': contentType,
      'Cache-Control': cacheControl,
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  const acceptEncoding = req.headers['accept-encoding'] || '';
  if (COMPRESSIBLE_EXTS.has(ext) && acceptEncoding.includes('gzip') && stats.size > 1024) {
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Encoding': 'gzip',
      'Vary': 'Accept-Encoding',
      'Cache-Control': cacheControl,
    });
    fs.createReadStream(filePath).pipe(zlib.createGzip()).pipe(res);
    return;
  }

  res.writeHead(200, {
    'Content-Length': stats.size,
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
  });
  fs.createReadStream(filePath).pipe(res);
}

function startListening(port) {
  server.listen(port, () => {
    console.log(`\n====================================================`);
    console.log(`  LƯU SẮC KIM HOÀNG - Đang chạy tại: http://localhost:${port}`);
    console.log(`====================================================\n`);
  });
}

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    DEFAULT_PORT++;
    startListening(DEFAULT_PORT);
  } else {
    console.error('Server error:', err);
  }
});

startListening(DEFAULT_PORT);

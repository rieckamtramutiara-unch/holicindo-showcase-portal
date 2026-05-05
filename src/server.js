const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {
  initDb,
  findUserByEmail,
  findUserById,
  verifyPassword,
  listShowcasesForUser,
  findShowcaseBySerial,
  canAccessShowcase,
  createServiceRequest,
  listServiceRequests
} = require('./db');

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET = process.env.SESSION_SECRET || 'local-interview-demo-secret';
const publicDir = path.resolve(__dirname, '..', 'public');

initDb();

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function sign(value) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(value).digest('hex');
}

function createSessionCookie(userId) {
  const value = String(userId);
  return `session=${value}.${sign(value)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400`;
}

function clearSessionCookie() {
  return 'session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0';
}

function getCookie(req, name) {
  const cookie = req.headers.cookie || '';
  return cookie.split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`))?.slice(name.length + 1);
}

function currentUser(req) {
  const session = getCookie(req, 'session');
  if (!session || !session.includes('.')) return null;
  const [userId, signature] = session.split('.');
  if (sign(userId) !== signature) return null;
  return findUserById(Number(userId));
}

function redirect(res, location) {
  res.writeHead(302, { Location: location });
  res.end();
}

function render(res, { title, description, body, status = 200, jsonLd = '' }) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <script>
    (function () {
      var saved = localStorage.getItem('theme');
      var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.dataset.theme = saved || (prefersDark ? 'dark' : 'light');
    }());
  </script>
  <link rel="stylesheet" href="/styles.css?v=glass-dark">
  ${jsonLd}
</head>
<body>
${body}
<script>
  document.addEventListener('click', function (event) {
    var button = event.target.closest('.theme-icon-button');
    if (!button) return;
    var next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('theme', next);
  });
</script>
</body>
</html>`);
}

function layout(user, content) {
  return `<header class="topbar">
  <a class="brand" href="/dashboard">Holicindo Portal</a>
  <nav>
    <div class="user-meta">
      <button class="theme-icon-button" type="button" aria-label="Toggle dark theme">
        <svg class="sun-icon" viewBox="0 0 24 24"><path d="M12 7c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5zM2 13h2c.55 0 1-.45 1-1s-.45-1-1-1H2c-.55 0-1 .45-1 1s.45 1 1 1zm18 0h2c.55 0 1-.45 1-1s-.45-1-1-1h-2c-.55 0-1 .45-1 1s.45 1 1 1zM11 2v2c0 .55.45 1 1 1s1-.45 1-1V2c0-.55-.45-1-1-1s-1 .45-1 1zm0 18v2c0 .55.45 1 1 1s1-.45 1-1v-2c0-.55-.45-1-1-1s-1 .45-1 1zM5.99 4.58c-.39-.39-1.03-.39-1.41 0s-.39 1.03 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41L5.99 4.58zm12.37 12.37c-.39-.39-1.03-.39-1.41 0s-.39 1.03 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41l-1.06-1.06zm1.06-10.96c.39-.39.39-1.03 0-1.41s-1.03-.39-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06zM7.05 18.36c.39-.39.39-1.03 0-1.41s-1.03-.39-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06z"/></svg>
        <svg class="moon-icon" viewBox="0 0 24 24"><path d="M12.14 2.01c-.11-.01-.22-.01-.33 0-1.12.06-2.22.42-3.23 1.05-3.04 1.88-4.5 5.48-3.5 8.91 1.08 3.7 4.53 6.18 8.16 6.18 1.18 0 2.37-.26 3.48-.82 1.42-.72 2.51-1.84 3.12-3.21.36-.83.05-1.78-.71-2.24-.76-.46-1.74-.29-2.31.42-.51.64-1.29 1.05-2.14 1.05-1.49 0-2.7-1.21-2.7-2.7 0-.85.41-1.63 1.05-2.14.71-.57.88-1.55.42-2.31-.38-.63-1.04-.98-1.71-.98-.38 0-.76.1-1.11.3-.49.29-1.07.45-1.67.45-1.77 0-3.2-1.43-3.2-3.2 0-.6.16-1.18.45-1.67.3-.49.33-1.08.08-1.58-.25-.49-.75-.81-1.29-.81z"/></svg>
      </button>
      ${user ? `<span>${escapeHtml(user.name)}</span>` : ''}
    </div>
    ${user ? `<form method="post" action="/logout"><button type="submit" class="logout-btn">Logout</button></form>` : ''}
  </nav>
</header>
<main class="shell">${content}</main>`;
}

function warrantyStatus(dateString) {
  const today = new Date();
  const warranty = new Date(`${dateString}T23:59:59`);
  return warranty >= today ? 'Aktif' : 'Kedaluwarsa';
}

function formatDateTime(isoString) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return isoString;
  return date.toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }) + ' WIB';
}

function loginPage(res, message = '') {
  render(res, {
    title: 'Login Portal Showcase Holicindo',
    description: 'Login portal B2B Holicindo untuk melihat unit showcase industri.',
    body: `<main class="auth">
      <section class="auth-panel">
        <h1>Holicindo Portal</h1>
        <p>Masuk sebagai admin atau manager klien.</p>
        ${message ? `<div class="alert">${escapeHtml(message)}</div>` : ''}
        <form method="post" action="/login" class="form">
          <label>Email <input name="email" type="email" required autocomplete="email" placeholder="manager_coffee@example.com"></label>
          <label>Password <input name="password" type="password" required autocomplete="current-password" placeholder="••••••••"></label>
          <button type="submit">Login</button>
        </form>
        <div class="credentials">
          <strong>Demo login</strong>
          <span>admin@example.com / password123</span>
          <span>manager_coffee@example.com / password123</span>
          <span>manager_chocolate@example.com / password123</span>
        </div>
      </section>
    </main>`
  });
}

function dashboardPage(req, res) {
  const user = currentUser(req);
  if (!user) return redirect(res, '/login');

  const showcases = listShowcasesForUser(user);
  const requests = user.role === 'admin' ? listServiceRequests() : [];
  const cards = showcases.map(item => `<article class="unit-card">
    <img src="${escapeHtml(item.image_path)}" alt="Showcase ${escapeHtml(item.serial_number)}" width="360" height="220" loading="lazy">
    <div>
      <span class="eyebrow">${escapeHtml(item.client_name)}</span>
      <h2>${escapeHtml(item.serial_number)}</h2>
      <p>Garansi: <strong>${warrantyStatus(item.warranty_until)}</strong> sampai ${escapeHtml(item.warranty_until)}</p>
      <a class="button-link" href="/unit/${escapeHtml(item.serial_number.toLowerCase())}">Lihat Unit</a>
    </div>
  </article>`).join('');

  const requestList = requests.length ? `<section class="section">
    <h2>Service Requests</h2>
    <div class="table-wrap"><table>
      <thead><tr><th>Unit</th><th>User</th><th>Kontak</th><th>Catatan</th><th>Waktu</th></tr></thead>
      <tbody>${requests.map(item => `<tr>
        <td>${escapeHtml(item.serial_number)}</td>
        <td>${escapeHtml(item.user_email)}</td>
        <td>${escapeHtml(item.contact_name)}</td>
        <td>${escapeHtml(item.message)}</td>
        <td>${formatDateTime(item.created_at)}</td>
      </tr>`).join('')}</tbody>
    </table></div>
  </section>` : '';

  render(res, {
    title: 'Dashboard Showcase Holicindo',
    description: 'Dashboard portal showcase industri Holicindo dengan isolasi data klien.',
    body: layout(user, `<section class="hero">
      <div>
        <span class="eyebrow">${user.role === 'admin' ? 'Dashboard Admin' : 'Portal Klien'}</span>
        <h1>Halo, ${escapeHtml(user.name.split(' ')[0])}!</h1>
        <p>${user.role === 'admin' 
          ? 'Pantau seluruh unit showcase dan permintaan layanan dari satu tempat.' 
          : 'Selamat datang di digital twin unit industri Anda. Kelola spesifikasi dan layanan dengan mudah.'}</p>
      </div>
    </section>
    <section class="grid">${cards}</section>
    ${requestList}`)
  });
}

function unitPage(req, res, serial, flash = '') {
  const user = currentUser(req);
  if (!user) return redirect(res, '/login');

  const showcase = findShowcaseBySerial(serial);
  if (!showcase) return render(res, {
    status: 404,
    title: 'Unit Tidak Ditemukan',
    description: 'Unit showcase tidak ditemukan.',
    body: layout(user, '<section class="notice"><h1>404</h1><p>Unit tidak ditemukan.</p></section>')
  });

  if (!canAccessShowcase(user, showcase)) {
    return render(res, {
      status: 403,
      title: '403 Forbidden',
      description: 'Akses unit diblokir karena unit bukan milik klien ini.',
      body: layout(user, '<section class="notice"><h1>403 Forbidden</h1><p>Akses ditolak. Unit ini bukan milik perusahaan yang terhubung dengan akun kamu.</p></section>')
    });
  }

  const title = `${showcase.serial_number} - Showcase Industri Indonesia Holicindo`;
  const description = `Unit ${showcase.serial_number} untuk ${showcase.client_name}, infrastruktur pendingin premium dari Holicindo.`;
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: `Holicindo Showcase ${showcase.serial_number}`,
    image: showcase.image_path,
    description: description,
    brand: {
      '@type': 'Brand',
      name: 'Holicindo'
    },
    manufacturer: {
      '@type': 'Organization',
      name: 'PT. Holicindo Dasa Anugerah'
    },
    sku: showcase.serial_number,
    serialNumber: showcase.serial_number,
    category: 'Industrial Refrigerated Showcase',
    productionDate: showcase.serial_number.includes('2026') ? '2026' : '2025'
  };

  render(res, {
    title,
    description,
    jsonLd: `<script type="application/ld+json">${JSON.stringify(schema)}</script>`,
    body: layout(user, `<article class="passport">
      <div class="passport-media">
        <img src="${escapeHtml(showcase.image_path)}" alt="Unit showcase ${escapeHtml(showcase.serial_number)}" width="760" height="480" loading="lazy">
      </div>
      <div class="passport-detail">
        <span class="eyebrow">${escapeHtml(showcase.client_name)}</span>
        <h1>${escapeHtml(showcase.serial_number)}</h1>
        <dl>
          <div><dt>Status Garansi</dt><dd>${warrantyStatus(showcase.warranty_until)} sampai ${escapeHtml(showcase.warranty_until)}</dd></div>
          <div><dt>Tipe Kompresor</dt><dd>${escapeHtml(showcase.compressor_type)}</dd></div>
          <div><dt>Spesifikasi Kaca</dt><dd>${escapeHtml(showcase.glass_spec)}</dd></div>
        </dl>
      </div>
    </article>
    <section class="section service">
      <h2>Request Service</h2>
      ${flash ? `<div class="success">${escapeHtml(flash)}</div>` : ''}
      <form method="post" action="/unit/${escapeHtml(showcase.serial_number.toLowerCase())}/request-service" class="form">
        <label>Nomor Seri <input name="serial_number" value="${escapeHtml(showcase.serial_number)}" readonly></label>
        <label>Nama Kontak <input name="contact_name" value="${escapeHtml(user.name)}" required></label>
        <label>Catatan Service <textarea name="message" rows="4" required placeholder="Jelaskan kebutuhan service"></textarea></label>
        <button type="submit">Kirim Request</button>
      </form>
    </section>`)
  });
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error('Request terlalu besar'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(Object.fromEntries(new URLSearchParams(body))));
    req.on('error', reject);
  });
}

function serveStatic(req, res) {
  const urlPath = new URL(req.url, 'http://localhost').pathname;
  if (urlPath === '/') return false;
  
  const filePath = path.join(publicDir, decodeURIComponent(urlPath));
  if (fs.existsSync(filePath) && !fs.statSync(filePath).isDirectory()) {
    const ext = path.extname(filePath);
    const type = ext === '.css' ? 'text/css; charset=utf-8' : ext === '.webp' ? 'image/webp' : 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    res.end(fs.readFileSync(filePath));
    return true;
  }
  return false;
}

async function router(req, res) {
  if (req.method === 'GET' && serveStatic(req, res)) return;

  const url = new URL(req.url, `http://${req.headers.host}`);
  const unitMatch = url.pathname.match(/^\/unit\/([^/]+)$/);
  const serviceMatch = url.pathname.match(/^\/unit\/([^/]+)\/request-service$/);

  if (req.method === 'GET' && url.pathname === '/') return redirect(res, '/dashboard');
  if (req.method === 'GET' && url.pathname === '/login') return loginPage(res);
  if (req.method === 'GET' && url.pathname === '/dashboard') return dashboardPage(req, res);
  if (req.method === 'GET' && unitMatch) return unitPage(req, res, unitMatch[1]);

  if (req.method === 'POST' && url.pathname === '/login') {
    const body = await parseBody(req);
    const user = findUserByEmail(body.email);
    if (!user || !verifyPassword(body.password || '', user.password_hash)) {
      return loginPage(res, 'Email atau password salah.');
    }
    res.writeHead(302, { Location: '/dashboard', 'Set-Cookie': createSessionCookie(user.id) });
    return res.end();
  }

  if (req.method === 'POST' && url.pathname === '/logout') {
    res.writeHead(302, { Location: '/login', 'Set-Cookie': clearSessionCookie() });
    return res.end();
  }

  if (req.method === 'POST' && serviceMatch) {
    const user = currentUser(req);
    if (!user) return redirect(res, '/login');
    const showcase = findShowcaseBySerial(serviceMatch[1]);
    if (!showcase) return unitPage(req, res, serviceMatch[1]);
    if (!canAccessShowcase(user, showcase)) {
      return render(res, {
        status: 403,
        title: '403 Forbidden',
        description: 'Akses service request diblokir.',
        body: layout(user, '<section class="notice"><h1>403 Forbidden</h1><p>Akses service request ditolak.</p></section>')
      });
    }
    const body = await parseBody(req);
    createServiceRequest({
      showcaseId: showcase.id,
      userId: user.id,
      contactName: body.contact_name || user.name,
      message: body.message || '-'
    });
    return unitPage(req, res, showcase.serial_number, `Request service untuk ${showcase.serial_number} berhasil dikirim.`);
  }

  render(res, {
    status: 404,
    title: '404 Not Found',
    description: 'Halaman tidak ditemukan.',
    body: '<main class="shell"><section class="notice"><h1>404</h1><p>Halaman tidak ditemukan.</p></section></main>'
  });
}

http.createServer((req, res) => {
  router(req, res).catch(error => {
    console.error(error);
    render(res, {
      status: 500,
      title: 'Server Error',
      description: 'Terjadi kesalahan server.',
      body: '<main class="shell"><section class="notice"><h1>500</h1><p>Terjadi kesalahan server.</p></section></main>'
    });
  });
}).listen(PORT, () => {
  console.log(`Holicindo portal running at http://localhost:${PORT}`);
});

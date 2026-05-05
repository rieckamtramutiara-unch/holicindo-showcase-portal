const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');

const dataDir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

const db = new DatabaseSync(path.join(dataDir, 'portal.sqlite'));

const demoImages = {
  'HC-2026-001': 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1200&q=80&fm=webp',
  'HC-2026-002': 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=1200&q=80&fm=webp',
  'HC-2026-003': 'https://images.unsplash.com/photo-1548907040-4baa42d10919?auto=format&fit=crop&w=1200&q=80&fm=webp'
};

function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'client_manager')),
      client_id INTEGER,
      FOREIGN KEY (client_id) REFERENCES clients(id)
    );

    CREATE TABLE IF NOT EXISTS showcases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_id INTEGER NOT NULL,
      serial_number TEXT NOT NULL UNIQUE,
      warranty_until TEXT NOT NULL,
      compressor_type TEXT NOT NULL,
      glass_spec TEXT NOT NULL,
      image_path TEXT NOT NULL,
      FOREIGN KEY (client_id) REFERENCES clients(id)
    );

    CREATE TABLE IF NOT EXISTS service_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      showcase_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      contact_name TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (showcase_id) REFERENCES showcases(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);

  const count = db.prepare('SELECT COUNT(*) AS total FROM users').get().total;
  if (count > 0) {
    syncDemoImages();
    return;
  }

  const insertClient = db.prepare('INSERT INTO clients (name, slug) VALUES (?, ?)');
  insertClient.run('Global Coffee Chain', 'global-coffee-chain');
  insertClient.run('Luxury Chocolatier', 'luxury-chocolatier');

  const coffee = db.prepare('SELECT id FROM clients WHERE slug = ?').get('global-coffee-chain');
  const chocolate = db.prepare('SELECT id FROM clients WHERE slug = ?').get('luxury-chocolatier');

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, role, client_id)
    VALUES (?, ?, ?, ?, ?)
  `);
  insertUser.run('Admin Holicindo', 'admin@example.com', hashPassword('password123'), 'admin', null);
  insertUser.run('Coffee Manager', 'manager_coffee@example.com', hashPassword('password123'), 'client_manager', coffee.id);
  insertUser.run('Chocolate Manager', 'manager_chocolate@example.com', hashPassword('password123'), 'client_manager', chocolate.id);

  const insertShowcase = db.prepare(`
    INSERT INTO showcases (client_id, serial_number, warranty_until, compressor_type, glass_spec, image_path)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertShowcase.run(coffee.id, 'HC-2026-001', '2027-04-30', 'Danfoss scroll compressor 2HP', 'Low-E tempered glass 12mm', demoImages['HC-2026-001']);
  insertShowcase.run(coffee.id, 'HC-2026-002', '2026-12-15', 'Embraco inverter compressor 1.5HP', 'Double insulated safety glass', demoImages['HC-2026-002']);
  insertShowcase.run(chocolate.id, 'HC-2026-003', '2025-12-01', 'Tecumseh low-noise compressor 1HP', 'Anti-condensation heated glass', demoImages['HC-2026-003']);
}

function syncDemoImages() {
  const update = db.prepare('UPDATE showcases SET image_path = ? WHERE serial_number = ?');
  for (const [serialNumber, imagePath] of Object.entries(demoImages)) {
    update.run(imagePath, serialNumber);
  }
}

function findUserByEmail(email) {
  return db.prepare('SELECT * FROM users WHERE email = ?').get(email);
}

function findUserById(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

function verifyPassword(password, passwordHash) {
  return hashPassword(password) === passwordHash;
}

function listShowcasesForUser(user) {
  if (user.role === 'admin') {
    return db.prepare(`
      SELECT showcases.*, clients.name AS client_name
      FROM showcases
      JOIN clients ON clients.id = showcases.client_id
      ORDER BY showcases.serial_number
    `).all();
  }

  return db.prepare(`
    SELECT showcases.*, clients.name AS client_name
    FROM showcases
    JOIN clients ON clients.id = showcases.client_id
    WHERE showcases.client_id = ?
    ORDER BY showcases.serial_number
  `).all(user.client_id);
}

function findShowcaseBySerial(serialNumber) {
  return db.prepare(`
    SELECT showcases.*, clients.name AS client_name, clients.slug AS client_slug
    FROM showcases
    JOIN clients ON clients.id = showcases.client_id
    WHERE lower(showcases.serial_number) = lower(?)
  `).get(serialNumber);
}

function canAccessShowcase(user, showcase) {
  return user.role === 'admin' || user.client_id === showcase.client_id;
}

function createServiceRequest({ showcaseId, userId, contactName, message }) {
  db.prepare(`
    INSERT INTO service_requests (showcase_id, user_id, contact_name, message, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(showcaseId, userId, contactName, message, new Date().toISOString());
}

function listServiceRequests() {
  return db.prepare(`
    SELECT service_requests.*, showcases.serial_number, users.email AS user_email
    FROM service_requests
    JOIN showcases ON showcases.id = service_requests.showcase_id
    JOIN users ON users.id = service_requests.user_id
    ORDER BY service_requests.created_at DESC
  `).all();
}

module.exports = {
  initDb,
  findUserByEmail,
  findUserById,
  verifyPassword,
  listShowcasesForUser,
  findShowcaseBySerial,
  canAccessShowcase,
  createServiceRequest,
  listServiceRequests
};

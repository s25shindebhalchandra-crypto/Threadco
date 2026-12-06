const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'threadco.db');
const PRODUCTS_FILE = path.join(__dirname, 'products.json');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(DB_FILE);

db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    type TEXT NOT NULL,
    fabric TEXT NOT NULL,
    brand TEXT NOT NULL,
    price INTEGER NOT NULL,
    description TEXT NOT NULL,
    image TEXT NOT NULL,
    emoji TEXT NOT NULL,
    color TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL DEFAULT 'user',
    salt TEXT NOT NULL,
    hash TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    customer_email TEXT NOT NULL,
    customer_json TEXT NOT NULL,
    address_json TEXT NOT NULL,
    payment_json TEXT NOT NULL,
    items_json TEXT NOT NULL,
    coupon TEXT,
    subtotal INTEGER NOT NULL,
    discount INTEGER NOT NULL,
    shipping INTEGER NOT NULL,
    total INTEGER NOT NULL,
    eta TEXT NOT NULL,
    at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    message TEXT NOT NULL,
    at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS product_images (
    path TEXT PRIMARY KEY,
    mime_type TEXT NOT NULL,
    data BLOB NOT NULL
  );
`);

function readJsonSafe(file) {
  try {
    return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
  } catch (e) {
    return [];
  }
}

function seedFromJsonIfEmpty() {
  const prodCount = db.prepare('SELECT COUNT(*) AS c FROM products').get().c;
  if (prodCount === 0) {
    const products = readJsonSafe(PRODUCTS_FILE);
    const ins = db.prepare(`
      INSERT OR IGNORE INTO products (id, name, category, type, fabric, brand, price, description, image, emoji, color)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of products) {
      ins.run(p.id, p.name, p.category, p.type, p.fabric, p.brand, p.price, p.description, p.image, p.emoji, p.color);
    }
  }

  const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (userCount === 0) {
    const users = readJsonSafe(path.join(DATA_DIR, 'users.json'));
    const ins = db.prepare('INSERT OR IGNORE INTO users (name, email, role, salt, hash) VALUES (?, ?, ?, ?, ?)');
    for (const u of users) {
      ins.run(u.name, u.email, u.role || 'user', u.salt, u.hash);
    }
  }

  const insImg = db.prepare('INSERT OR IGNORE INTO product_images (path, mime_type, data) VALUES (?, ?, ?)');
  const rows = db.prepare('SELECT DISTINCT image FROM products').all();
  for (const { image } of rows) {
    if (!image || !image.startsWith('images/')) continue;
    const full = path.join(__dirname, image);
    if (!fs.existsSync(full)) continue;
    const ext = path.extname(full).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    insImg.run(image, mime, fs.readFileSync(full));
  }
}

seedFromJsonIfEmpty();

module.exports = {
  db,
  DB_FILE,

  getProducts(category) {
    if (category && category !== 'all') {
      return db.prepare('SELECT * FROM products WHERE category = ? ORDER BY id').all(category);
    }
    return db.prepare('SELECT * FROM products ORDER BY id').all();
  },

  getProductById(id) {
    return db.prepare('SELECT * FROM products WHERE id = ?').get(Number(id)) || null;
  },

  addProduct(p) {
    const nextId = (db.prepare('SELECT COALESCE(MAX(id), 0) AS m FROM products').get().m || 0) + 1;
    const product = { ...p, id: nextId };
    db.prepare(`
      INSERT INTO products (id, name, category, type, fabric, brand, price, description, image, emoji, color)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      product.id, product.name, product.category, product.type, product.fabric,
      product.brand, product.price, product.description, product.image, product.emoji, product.color
    );
    return product;
  },

  deleteProduct(id) {
    const res = db.prepare('DELETE FROM products WHERE id = ?').run(Number(id));
    return res.changes > 0;
  },

  findUserByEmail(email) {
    return db.prepare('SELECT * FROM users WHERE email = ?').get(email) || null;
  },

  getUsers() {
    return db.prepare('SELECT name, email, role FROM users ORDER BY id').all();
  },

  addUser({ name, email, role = 'user', salt, hash }) {
    db.prepare('INSERT INTO users (name, email, role, salt, hash) VALUES (?, ?, ?, ?, ?)').run(name, email, role, salt, hash);
  },

  hasOrderForEmail(email) {
    return Boolean(db.prepare('SELECT 1 FROM orders WHERE customer_email = ? LIMIT 1').get(email));
  },

  getOrders() {
    return db.prepare('SELECT * FROM orders ORDER BY at DESC').all().map((r) => ({
      id: r.id,
      customer: JSON.parse(r.customer_json),
      address: JSON.parse(r.address_json),
      payment: JSON.parse(r.payment_json),
      items: JSON.parse(r.items_json),
      coupon: r.coupon,
      subtotal: r.subtotal,
      discount: r.discount,
      shipping: r.shipping,
      total: r.total,
      eta: r.eta,
      at: r.at
    }));
  },

  addOrder(order) {
    db.prepare(`
      INSERT INTO orders (id, customer_email, customer_json, address_json, payment_json, items_json, coupon, subtotal, discount, shipping, total, eta, at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      order.id,
      order.customer.email,
      JSON.stringify(order.customer),
      JSON.stringify(order.address),
      JSON.stringify(order.payment),
      JSON.stringify(order.items),
      order.coupon,
      order.subtotal,
      order.discount,
      order.shipping,
      order.total,
      order.eta,
      order.at
    );
  },

  getMessages() {
    return db.prepare('SELECT name, email, message, at FROM messages ORDER BY id DESC').all();
  },

  addMessage({ name, email, message, at }) {
    db.prepare('INSERT INTO messages (name, email, message, at) VALUES (?, ?, ?, ?)').run(name, email, message, at);
  },

  getImage(imgPath) {
    return db.prepare('SELECT mime_type, data FROM product_images WHERE path = ?').get(imgPath) || null;
  },

  saveImage(imgPath, mimeType, buffer) {
    db.prepare('INSERT OR REPLACE INTO product_images (path, mime_type, data) VALUES (?, ?, ?)').run(imgPath, mimeType, buffer);
  }
};

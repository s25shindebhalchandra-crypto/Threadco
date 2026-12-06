const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('./db');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = __dirname;
const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const MESSAGES_FILE = path.join(DATA_DIR, 'messages.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const SECRET_FILE = path.join(DATA_DIR, '.secret');
const PRODUCTS_FILE = path.join(__dirname, 'products.json');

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
  '.ico': 'image/x-icon'
};

// Single source of truth for products (also used by the browser as a fallback).
// Only men, women and kids categories exist.
let PRODUCTS = [];
try { PRODUCTS = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf8')); }
catch (e) { console.error('Could not load products.json:', e.message); }

let SESSION_SECRET = process.env.SESSION_SECRET || '';

function getSecret() {
  if (SESSION_SECRET) return SESSION_SECRET;
  if (fs.existsSync(SECRET_FILE)) {
    SESSION_SECRET = fs.readFileSync(SECRET_FILE, 'utf8').trim();
  }
  if (!SESSION_SECRET) {
    SESSION_SECRET = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SECRET_FILE, SESSION_SECRET);
  }
  return SESSION_SECRET;
}

function signToken(payload) {
  const data = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch (e) {
    return null;
  }
}

function ensureDemoAccounts() {
  const users = readJson(USERS_FILE);
  const demos = [
    { name: 'Admin User', email: 'admin@threadco.in', pass: 'Admin@1234', role: 'admin' },
    { name: 'Demo User', email: 'user@threadco.in', pass: 'User@1234', role: 'user' }
  ];
  let changed = false;
  for (const d of demos) {
    const existing = users.find((u) => u.email === d.email);
    if (!existing) {
      const salt = crypto.randomBytes(16).toString('hex');
      users.push({ name: d.name, email: d.email, role: d.role, salt, hash: hashPassword(d.pass, salt) });
      changed = true;
    } else if (existing.role !== d.role) {
      existing.role = d.role;
      changed = true;
    }
  }
  if (changed) writeJson(USERS_FILE, users);
}

function ensureDataFiles() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  [USERS_FILE, MESSAGES_FILE, ORDERS_FILE].forEach((f) => {
    if (!fs.existsSync(f)) fs.writeFileSync(f, '[]');
  });
  getSecret();
  ensureDemoAccounts();
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { return []; }
}

function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1e6) { req.destroy(); reject(new Error('Body too large')); }
    });
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch (e) { reject(new Error('Invalid JSON')); }
    });
    req.on('error', reject);
  });
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

function validateRegister({ name, email, password }) {
  const errors = {};
  if (!name || name.trim().length < 3) errors.name = 'Name must be at least 3 characters.';
  if (!email || !EMAIL_RE.test(email)) errors.email = 'Enter a valid email address.';
  if (!password || !PASSWORD_RE.test(password)) errors.password = 'Password needs 8+ characters with letters and numbers.';
  return errors;
}

function validateContact({ name, email, message }) {
  const errors = {};
  if (!name || name.trim().length < 3) errors.name = 'Name must be at least 3 characters.';
  if (!email || !EMAIL_RE.test(email)) errors.email = 'Enter a valid email address.';
  if (!message || message.trim().length < 10) errors.message = 'Message must be at least 10 characters.';
  return errors;
}


const PHONE_RE = /^[6-9]\d{9}$/;
const PIN_RE = /^[1-9]\d{5}$/;
const UPI_RE = /^[\w.\-]{2,}@[A-Za-z]{2,}$/;
const PAY_METHODS = ['upi', 'card', 'netbanking', 'cod'];
const FREE_SHIPPING_MIN = 999;
const SHIPPING_FEE = 79;
const COUPON_CODE = 'THREAD20';

function validateOrder(b) {
  const errors = {};
  const c = b.customer || {}, a = b.address || {}, p = b.payment || {};
  if (!c.name || c.name.trim().length < 3) errors.name = 'Name must be at least 3 characters.';
  if (!c.email || !EMAIL_RE.test(c.email)) errors.email = 'Enter a valid email address.';
  if (!PHONE_RE.test(String(c.phone || ''))) errors.phone = 'Enter a valid 10-digit mobile number.';
  if (!a.line1 || a.line1.trim().length < 5) errors.line1 = 'Enter your house/flat number and street.';
  if (!a.city || a.city.trim().length < 2) errors.city = 'Enter your city.';
  if (!a.state) errors.state = 'Select your state.';
  if (!PIN_RE.test(String(a.pincode || ''))) errors.pincode = 'Enter a valid 6-digit PIN code.';
  if (!PAY_METHODS.includes(p.method)) errors.payment = 'Choose a payment method.';
  else if (p.method === 'upi' && !UPI_RE.test(p.upiId || '')) errors.payment = 'Enter a valid UPI ID (e.g. name@bank).';
  else if (p.method === 'card' && (!/^\d{4}$/.test(p.cardLast4 || '') || !p.cardName)) errors.payment = 'Card details are incomplete.';
  else if (p.method === 'netbanking' && !p.bank) errors.payment = 'Select your bank.';
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 50) errors.items = 'Your cart is empty.';
  return errors;
}

function priceOrder(items, couponOk) {
  const lines = [];
  for (const it of items) {
    const product = PRODUCTS.find((x) => x.id === Number(it.id));
    const qty = Number(it.qty);
    if (!product || !Number.isInteger(qty) || qty < 1 || qty > 10) return null;
    lines.push({ id: product.id, name: product.name, image: product.image, price: product.price, qty });
  }
  const subtotal = lines.reduce((sum, l) => sum + l.price * l.qty, 0);
  const discount = couponOk ? Math.round(subtotal * 0.2) : 0;
  const shipping = subtotal >= FREE_SHIPPING_MIN ? 0 : SHIPPING_FEE;
  return { lines, subtotal, discount, shipping, total: subtotal - discount + shipping };
}

async function handleApi(req, res, pathname) {

  if (req.method === 'GET' && pathname === '/api/products') {
    const url = new URL(req.url, 'http://localhost');
    const cat = url.searchParams.get('category');
    const list = cat && cat !== 'all' ? PRODUCTS.filter((p) => p.category === cat) : PRODUCTS;
    return sendJson(res, 200, list);
  }

  if (req.method === 'POST' && pathname === '/api/register') {
    const body = await readBody(req);
    const errors = validateRegister(body);
    if (Object.keys(errors).length) return sendJson(res, 400, { ok: false, errors });

    const users = readJson(USERS_FILE);
    const email = body.email.trim().toLowerCase();
    if (users.some((u) => u.email === email)) {
      return sendJson(res, 409, { ok: false, errors: { email: 'This email is already registered.' } });
    }
    const salt = crypto.randomBytes(16).toString('hex');
    users.push({ name: body.name.trim(), email, role: 'user', salt, hash: hashPassword(body.password, salt) });
    writeJson(USERS_FILE, users);
    return sendJson(res, 201, { ok: true, message: 'Account created! You can now log in.' });
  }

  if (req.method === 'POST' && pathname === '/api/login') {
    const body = await readBody(req);
    const email = (body.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(email) || !body.password) {
      return sendJson(res, 400, { ok: false, errors: { email: 'Enter a valid email and password.' } });
    }
    const user = readJson(USERS_FILE).find((u) => u.email === email);
    if (!user || hashPassword(body.password, user.salt) !== user.hash) {
      return sendJson(res, 401, { ok: false, errors: { password: 'Incorrect email or password.' } });
    }
    const role = user.role || 'user';
    const token = signToken({ email: user.email, name: user.name, role });
    return sendJson(res, 200, {
      ok: true,
      message: 'Login successful!',
      token,
      user: { name: user.name, email: user.email, role }
    });
  }

  if (req.method === 'POST' && pathname === '/api/contact') {
    const body = await readBody(req);
    const errors = validateContact(body);
    if (Object.keys(errors).length) return sendJson(res, 400, { ok: false, errors });
    const messages = readJson(MESSAGES_FILE);
    messages.push({ name: body.name.trim(), email: body.email.trim(), message: body.message.trim(), at: new Date().toISOString() });
    writeJson(MESSAGES_FILE, messages);
    return sendJson(res, 201, { ok: true, message: 'Thanks! We received your message.' });
  }

  if (req.method === 'POST' && pathname === '/api/orders') {
    const body = await readBody(req);
    const errors = validateOrder(body);
    if (Object.keys(errors).length) return sendJson(res, 400, { ok: false, errors });

    const orders = readJson(ORDERS_FILE);
    const email = body.customer.email.trim().toLowerCase();
    const wantsCoupon = String(body.coupon || '').toUpperCase() === COUPON_CODE;
    const isFirstOrder = !orders.some((o) => o.customer.email === email);
    if (wantsCoupon && !isFirstOrder) {
      return sendJson(res, 400, { ok: false, errors: { coupon: COUPON_CODE + ' is valid on your first order only.' } });
    }

    // Prices are always recalculated on the server, never trusted from the browser.
    const priced = priceOrder(body.items, wantsCoupon);
    if (!priced) return sendJson(res, 400, { ok: false, errors: { items: 'Some items in your cart are no longer available.' } });

    const eta = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const p = body.payment;
    const order = {
      id: 'TC' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(2).toString('hex').toUpperCase(),
      customer: { name: body.customer.name.trim(), email, phone: String(body.customer.phone) },
      address: {
        line1: body.address.line1.trim(), line2: (body.address.line2 || '').trim(),
        landmark: (body.address.landmark || '').trim(), city: body.address.city.trim(),
        state: body.address.state, pincode: String(body.address.pincode),
        type: body.address.type === 'work' ? 'work' : 'home'
      },
      // Demo store: no real payment is taken, and full card numbers / CVV are never sent or stored.
      payment: { method: p.method, status: p.method === 'cod' ? 'pay-on-delivery' : 'demo-paid',
                 detail: p.method === 'upi' ? p.upiId : p.method === 'card' ? '**** ' + p.cardLast4 : p.method === 'netbanking' ? p.bank : '' },
      items: priced.lines, coupon: wantsCoupon ? COUPON_CODE : null,
      subtotal: priced.subtotal, discount: priced.discount, shipping: priced.shipping, total: priced.total,
      eta, at: new Date().toISOString()
    };
    orders.push(order);
    writeJson(ORDERS_FILE, orders);
    return sendJson(res, 201, { ok: true, message: 'Order placed!', order: { id: order.id, total: order.total, eta, payment: order.payment, subtotal: order.subtotal, discount: order.discount, shipping: order.shipping } });
  }

  if (pathname.startsWith('/api/admin/')) {
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    const session = verifyToken(token);
    if (!session) return sendJson(res, 401, { ok: false, message: 'Please sign in first.' });
    if (session.role !== 'admin') return sendJson(res, 403, { ok: false, message: 'Admin access required.' });

    if (req.method === 'GET' && pathname === '/api/admin/overview') {
      const orders = readJson(ORDERS_FILE).slice().reverse();
      const messages = readJson(MESSAGES_FILE).slice().reverse();
      const users = readJson(USERS_FILE).map((u) => ({ name: u.name, email: u.email, role: u.role || 'user' }));
      const revenue = orders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
      return sendJson(res, 200, {
        ok: true,
        stats: { products: PRODUCTS.length, orders: orders.length, revenue, users: users.length, messages: messages.length },
        orders,
        messages,
        users
      });
    }

    if (req.method === 'POST' && pathname === '/api/admin/products') {
      const b = await readBody(req);
      const validCats = ['men', 'women', 'kids'];
      const price = Number(b.price);
      if (!b.name || b.name.trim().length < 2) return sendJson(res, 400, { ok: false, message: 'Product name is required.' });
      if (!validCats.includes(b.category)) return sendJson(res, 400, { ok: false, message: 'Category must be men, women, or kids.' });
      if (!Number.isFinite(price) || price <= 0) return sendJson(res, 400, { ok: false, message: 'Enter a valid positive price.' });

      const nextId = PRODUCTS.reduce((m, p) => Math.max(m, Number(p.id) || 0), 0) + 1;
      const product = {
        id: nextId,
        name: b.name.trim(),
        category: b.category,
        type: (b.type || 'Apparel').trim(),
        fabric: (b.fabric || 'Cotton').trim(),
        brand: (b.brand || 'ThreadCo').trim(),
        price: Math.round(price),
        description: (b.description || 'Quality apparel from ThreadCo.').trim(),
        image: (b.image || '').trim() || 'images/products/01-uniqlo-supima-cotton-crew-neck-tee.jpg',
        emoji: (b.emoji || (b.category === 'women' ? '👗' : b.category === 'kids' ? '🧒' : '👕')).trim(),
        color: (b.color || '#cfe2ff').trim()
      };
      PRODUCTS.push(product);
      writeJson(PRODUCTS_FILE, PRODUCTS);
      return sendJson(res, 201, { ok: true, message: 'Product added.', product });
    }

    if (req.method === 'DELETE' && pathname.startsWith('/api/admin/products/')) {
      const id = Number(pathname.slice('/api/admin/products/'.length));
      const idx = PRODUCTS.findIndex((p) => p.id === id);
      if (idx === -1) return sendJson(res, 404, { ok: false, message: 'Product not found.' });
      PRODUCTS.splice(idx, 1);
      writeJson(PRODUCTS_FILE, PRODUCTS);
      return sendJson(res, 200, { ok: true, message: 'Product deleted.' });
    }
  }

  return sendJson(res, 404, { ok: false, message: 'API route not found.' });
}

const STATIC_ALIASES = {
  '/css/style.css': path.join(PUBLIC_DIR, 'style.css'),
  '/js/main.js': path.join(PUBLIC_DIR, 'main.js'),
  '/js/login.js': path.join(PUBLIC_DIR, 'login.js'),
  '/data/products.json': PRODUCTS_FILE
};

function serveStatic(req, res, pathname) {
  if (pathname.startsWith('/images/')) {
    const row = db.getImage(pathname.slice(1));
    if (row) {
      res.writeHead(200, { 'Content-Type': row.mime_type });
      return res.end(Buffer.from(row.data));
    }
  }

  let filePath = STATIC_ALIASES[pathname];
  if (!filePath) {
    if (pathname.startsWith('/data/')) {
      res.writeHead(403); return res.end('Forbidden');
    }
    const rel = pathname === '/' ? '/index.html' : pathname;
    filePath = path.normalize(path.join(PUBLIC_DIR, rel));
    if (!filePath.startsWith(PUBLIC_DIR + path.sep)) {
      res.writeHead(403); return res.end('Forbidden');
    }
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (path.extname(filePath).toLowerCase() === '.json') {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ message: 'File not found.' }));
      }
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<h1 style="font-family:sans-serif">404 - Page not found</h1><a href="/">Back to ThreadCo</a>');
    }
    const type = MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type });
    res.end(content);
  });
}

ensureDataFiles();

const server = http.createServer(async (req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  try {
    if (pathname.startsWith('/api/')) return await handleApi(req, res, pathname);
    return serveStatic(req, res, pathname);
  } catch (err) {
    console.error(err.message);
    sendJson(res, 400, { ok: false, message: err.message });
  }
});

server.listen(PORT, () => {
  console.log(`ThreadCo server running at http://localhost:${PORT}`);
});

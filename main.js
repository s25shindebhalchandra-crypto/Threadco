
let allProducts = [];
let cart = [];
let couponApplied = false;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[6-9]\d{9}$/;
const PIN_RE = /^[1-9]\d{5}$/;
const UPI_RE = /^[\w.\-]{2,}@[A-Za-z]{2,}$/;
const COUPON_CODE = 'THREAD20';
const FREE_SHIPPING_MIN = 999;
const SHIPPING_FEE = 79;
const CART_KEY = 'threadcoCart2';

const STATES = ['Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry'];

const PAY_LABELS = { upi: 'UPI', card: 'Card', netbanking: 'Net banking', cod: 'Cash on Delivery' };

// Current filter selections. Category is chosen with the buttons above the grid.
const filters = { category: 'all', min: null, max: null, fabric: new Set(), brand: new Set(), type: new Set(), sort: 'featured' };

function rupees(n) { return '₹' + n.toLocaleString('en-IN'); }

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function showMessage(el, text, type) {
  el.innerHTML = '<div class="alert alert-' + type + ' py-2 mb-0">' + escapeHtml(text) + '</div>';
}

/* ---------- Products ---------- */

async function loadProducts() {
  try {
    const res = await fetch('/api/products');
    if (!res.ok) throw new Error('API error');
    allProducts = await res.json();
  } catch (err) {
    // Server not running: fall back to the static copy of the catalogue.
    try {
      const res = await fetch('products.json');
      allProducts = await res.json();
    } catch (e) { allProducts = []; }
  }
  renderFilterOptions();
  renderProducts();
}

function productImage(p, cls) {
  return '<img class="' + cls + '" src="' + escapeHtml(p.image) + '" alt="' + escapeHtml(p.name) + '" loading="lazy" data-emoji="' + p.emoji + '">';
}

function inCategory(p) { return filters.category === 'all' || p.category === filters.category; }

function matches(p) {
  if (!inCategory(p)) return false;
  if (filters.min !== null && p.price < filters.min) return false;
  if (filters.max !== null && p.price > filters.max) return false;
  if (filters.fabric.size && !filters.fabric.has(p.fabric)) return false;
  if (filters.brand.size && !filters.brand.has(p.brand)) return false;
  if (filters.type.size && !filters.type.has(p.type)) return false;
  return true;
}

function renderProducts() {
  const grid = document.getElementById('productGrid');
  const list = allProducts.filter(matches);

  if (filters.sort === 'low') list.sort((a, b) => a.price - b.price);
  else if (filters.sort === 'high') list.sort((a, b) => b.price - a.price);
  else if (filters.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));

  const total = allProducts.filter(inCategory).length;
  document.getElementById('resultCount').textContent = 'Showing ' + list.length + ' of ' + total + ' products';

  if (!list.length) {
    grid.innerHTML = '<div class="text-center text-muted py-5"><p>No products match these filters.</p>' +
      '<button class="btn btn-dark btn-sm" id="emptyClear">Clear filters</button></div>';
    return;
  }

  grid.innerHTML = list.map((p) => `
    <div class="col-6 col-md-4 col-xl-4">
      <div class="card product-card">
        <div class="product-img" style="background:${p.color};">${productImage(p, 'product-photo')}</div>
        <div class="card-body d-flex flex-column">
          <div class="mb-2">
            <span class="badge text-bg-secondary text-uppercase">${p.category}</span>
            <span class="badge text-bg-light border">${escapeHtml(p.type)}</span>
          </div>
          <h6 class="card-title mb-1">${escapeHtml(p.name)}</h6>
          <div class="product-meta mb-1">${escapeHtml(p.brand)} &middot; ${escapeHtml(p.fabric)}</div>
          <p class="product-desc">${escapeHtml(p.description)}</p>
          <p class="product-price mb-3 mt-auto">${rupees(p.price)}</p>
          <button class="btn btn-dark btn-sm w-100 add-to-cart" data-id="${p.id}">Add to Cart</button>
        </div>
      </div>
    </div>`).join('');
}

// Build the Cloth / Brand / Type checkboxes from the products in the chosen category,
// so each category only shows options that actually exist in it.
function renderFilterOptions() {
  const pool = allProducts.filter(inCategory);
  [['fabric', 'fabricFilters'], ['brand', 'brandFilters'], ['type', 'typeFilters']].forEach(([key, boxId]) => {
    const counts = {};
    pool.forEach((p) => { counts[p[key]] = (counts[p[key]] || 0) + 1; });
    const names = Object.keys(counts).sort();
    filters[key].forEach((v) => { if (!counts[v]) filters[key].delete(v); });
    document.getElementById(boxId).innerHTML = names.map((n) => `
      <label class="filter-option">
        <input class="form-check-input mt-0 filter-check" type="checkbox" data-key="${key}" value="${escapeHtml(n)}" ${filters[key].has(n) ? 'checked' : ''}>
        <span>${escapeHtml(n)}</span><span class="count">${counts[n]}</span>
      </label>`).join('');
  });
}

function setActiveFilter(category) {
  filters.category = category;
  document.querySelectorAll('.filter-btn').forEach((btn) => {
    const active = btn.dataset.filter === category;
    btn.classList.toggle('btn-dark', active);
    btn.classList.toggle('btn-outline-dark', !active);
    btn.classList.toggle('active', active);
  });
  // Each category has its own brands/cloths, so reset the option filters when switching.
  filters.fabric.clear(); filters.brand.clear(); filters.type.clear();
  renderFilterOptions();
  renderProducts();
}

function clearAllFilters() {
  filters.min = null; filters.max = null;
  filters.fabric.clear(); filters.brand.clear(); filters.type.clear();
  document.getElementById('priceMin').value = '';
  document.getElementById('priceMax').value = '';
  renderFilterOptions();
  renderProducts();
}

function readPrice(input) {
  const v = input.value.trim();
  return v === '' || isNaN(Number(v)) ? null : Math.max(0, Number(v));
}

function setupFilters() {
  const minEl = document.getElementById('priceMin');
  const maxEl = document.getElementById('priceMax');
  const onPrice = () => { filters.min = readPrice(minEl); filters.max = readPrice(maxEl); renderProducts(); };
  minEl.addEventListener('input', onPrice);
  maxEl.addEventListener('input', onPrice);

  document.getElementById('priceChips').addEventListener('click', (e) => {
    const chip = e.target.closest('button[data-min]');
    if (!chip) return;
    minEl.value = chip.dataset.min === '0' ? '' : chip.dataset.min;
    maxEl.value = chip.dataset.max;
    onPrice();
  });

  document.getElementById('filterPanel').addEventListener('change', (e) => {
    const box = e.target.closest('.filter-check');
    if (!box) return;
    const set = filters[box.dataset.key];
    if (box.checked) set.add(box.value); else set.delete(box.value);
    renderProducts();
  });

  document.getElementById('sortSelect').addEventListener('change', (e) => { filters.sort = e.target.value; renderProducts(); });
  document.getElementById('clearFilters').addEventListener('click', clearAllFilters);
  document.getElementById('productGrid').addEventListener('click', (e) => {
    if (e.target.closest('#emptyClear')) clearAllFilters();
  });
}

// If a photo fails to load, show the product emoji instead of a broken image.
function setupImageFallback() {
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.dataset.emoji) return;
    const span = document.createElement('span');
    span.textContent = img.dataset.emoji;
    img.replaceWith(span);
  }, true);
}

/* ---------- Cart ---------- */

function loadCart() {
  try { cart = JSON.parse(localStorage.getItem(CART_KEY)) || []; }
  catch (e) { cart = []; }
}

function saveCart() {
  try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) { }
}

function addToCart(id) {
  const product = allProducts.find((p) => p.id === id);
  if (!product) return;
  const existing = cart.find((i) => i.id === id);
  if (existing) existing.qty = Math.min(existing.qty + 1, 10);
  else cart.push({ id: product.id, name: product.name, price: product.price, image: product.image, emoji: product.emoji, qty: 1 });
  saveCart();
  renderCart();
}

function changeQty(id, delta) {
  const item = cart.find((i) => i.id === id);
  if (!item) return;
  item.qty = Math.min(item.qty + delta, 10);
  if (item.qty <= 0) cart = cart.filter((i) => i.id !== id);
  saveCart();
  renderCart();
}

function cartThumb(i) {
  return '<div class="cart-thumb"><img src="' + escapeHtml(i.image) + '" alt="" loading="lazy" data-emoji="' + i.emoji + '"></div>';
}

function renderCart() {
  const box = document.getElementById('cartItems');
  const count = cart.reduce((sum, i) => sum + i.qty, 0);
  const subtotal = cart.reduce((sum, i) => sum + i.qty * i.price, 0);

  document.getElementById('cartCount').textContent = count;
  document.getElementById('cartTotal').textContent = rupees(subtotal);

  if (!cart.length) {
    box.innerHTML = '<p class="text-muted text-center mt-4">Your cart is empty.</p>';
    return;
  }

  box.innerHTML = cart.map((i) => `
    <div class="cart-row">
      <div class="d-flex align-items-center gap-2">
        ${cartThumb(i)}
        <div><div class="fw-semibold">${escapeHtml(i.name)}</div><small class="text-muted">${rupees(i.price)} each</small></div>
      </div>
      <div class="d-flex align-items-center gap-2">
        <button class="btn btn-outline-secondary qty-btn" data-id="${i.id}" data-delta="-1" aria-label="Decrease quantity">−</button>
        <span>${i.qty}</span>
        <button class="btn btn-outline-secondary qty-btn" data-id="${i.id}" data-delta="1" aria-label="Increase quantity">+</button>
      </div>
    </div>`).join('');
}

/* ---------- Checkout ---------- */

function computeTotals() {
  const subtotal = cart.reduce((sum, i) => sum + i.qty * i.price, 0);
  const discount = couponApplied ? Math.round(subtotal * 0.2) : 0;
  const shipping = !cart.length || subtotal >= FREE_SHIPPING_MIN ? 0 : SHIPPING_FEE;
  return { subtotal, discount, shipping, total: subtotal - discount + shipping };
}

function renderSummary() {
  const t = computeTotals();
  document.getElementById('summaryItems').innerHTML = cart.map((i) => `
    <div class="summary-item">${cartThumb(i)}<div class="flex-grow-1">${escapeHtml(i.name)}<div class="text-muted small">Qty ${i.qty}</div></div><div>${rupees(i.price * i.qty)}</div></div>`).join('');
  document.getElementById('sumSubtotal').textContent = rupees(t.subtotal);
  document.getElementById('sumDiscountRow').classList.toggle('d-none', !couponApplied);
  document.getElementById('sumDiscount').textContent = '− ' + rupees(t.discount);
  document.getElementById('sumShipping').textContent = t.shipping ? rupees(t.shipping) : 'FREE';
  document.getElementById('sumTotal').textContent = rupees(t.total);
}

function selectedPayMethod() { return document.querySelector('input[name="payMethod"]:checked').value; }

function luhnOk(num) {
  let sum = 0, alt = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let d = Number(num[i]);
    if (alt) { d *= 2; if (d > 9) d -= 9; }
    sum += d; alt = !alt;
  }
  return sum % 10 === 0;
}

function expiryOk(v) {
  const m = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(v);
  if (!m) return false;
  const now = new Date();
  const year = 2000 + Number(m[2]);
  return year > now.getFullYear() || (year === now.getFullYear() && Number(m[1]) >= now.getMonth() + 1);
}

// Show only the chosen payment method's fields and require only those.
function updatePayPanels() {
  const method = selectedPayMethod();
  document.querySelectorAll('.pay-panel').forEach((panel) => {
    const active = panel.dataset.panel === method;
    panel.classList.toggle('d-none', !active);
    panel.querySelectorAll('input, select').forEach((el) => { el.disabled = !active; });
  });
}

function validateCheckout(form) {
  const v = (id) => document.getElementById(id);
  const flag = (id, ok) => v(id).setCustomValidity(ok ? '' : 'Invalid');

  flag('coName', v('coName').value.trim().length >= 3);
  flag('coEmail', EMAIL_RE.test(v('coEmail').value));
  flag('coPhone', PHONE_RE.test(v('coPhone').value));
  flag('coPincode', PIN_RE.test(v('coPincode').value));
  flag('coLine1', v('coLine1').value.trim().length >= 5);
  flag('coCity', v('coCity').value.trim().length >= 2);

  const method = selectedPayMethod();
  flag('coUpi', method !== 'upi' || UPI_RE.test(v('coUpi').value.trim()));
  const digits = v('coCardNumber').value.replace(/\s/g, '');
  flag('coCardNumber', method !== 'card' || (/^\d{13,19}$/.test(digits) && luhnOk(digits)));
  flag('coCardName', method !== 'card' || v('coCardName').value.trim().length >= 2);
  flag('coCardExp', method !== 'card' || expiryOk(v('coCardExp').value));
  flag('coCardCvv', method !== 'card' || /^\d{3,4}$/.test(v('coCardCvv').value));
  flag('coBank', method !== 'netbanking' || v('coBank').value !== '');

  form.classList.add('was-validated');
  return form.checkValidity();
}

function openCheckout() {
  if (!cart.length) return;
  document.getElementById('checkoutView').classList.remove('d-none');
  document.getElementById('orderDone').classList.add('d-none');
  document.getElementById('checkoutMsg').innerHTML = '';
  document.getElementById('checkoutTitle').textContent = 'Checkout';
  renderSummary();

  let user = null;
  try { user = JSON.parse(localStorage.getItem('threadcoUser')); } catch (e) { }
  if (user) {
    if (!document.getElementById('coName').value) document.getElementById('coName').value = user.name || '';
    if (!document.getElementById('coEmail').value) document.getElementById('coEmail').value = user.email || '';
  }
  bootstrap.Modal.getOrCreateInstance(document.getElementById('checkoutModal')).show();
}

function applyCoupon() {
  const input = document.getElementById('couponInput');
  const msg = document.getElementById('couponMsg');
  if (input.value.trim().toUpperCase() === COUPON_CODE) {
    couponApplied = true;
    msg.className = 'small mb-2 text-success';
    msg.textContent = COUPON_CODE + ' applied: 20% off. Valid on your first order only.';
  } else {
    couponApplied = false;
    msg.className = 'small mb-2 text-danger';
    msg.textContent = 'This coupon code is not valid.';
  }
  renderSummary();
}

async function placeOrder(form) {
  const v = (id) => document.getElementById(id).value.trim();
  const method = selectedPayMethod();
  const payment = { method };
  if (method === 'upi') payment.upiId = v('coUpi');
  if (method === 'card') {
    payment.cardLast4 = v('coCardNumber').replace(/\s/g, '').slice(-4); // only the last 4 digits leave the browser
    payment.cardName = v('coCardName');
  }
  if (method === 'netbanking') payment.bank = v('coBank');

  const body = {
    customer: { name: v('coName'), email: v('coEmail'), phone: v('coPhone') },
    address: {
      line1: v('coLine1'), line2: v('coLine2'), landmark: v('coLandmark'), city: v('coCity'),
      state: document.getElementById('coState').value, pincode: v('coPincode'),
      type: document.querySelector('input[name="addrType"]:checked').value
    },
    payment,
    items: cart.map((i) => ({ id: i.id, qty: i.qty })),
    coupon: couponApplied ? COUPON_CODE : ''
  };

  const btn = document.getElementById('placeOrderBtn');
  const msg = document.getElementById('checkoutMsg');
  btn.disabled = true; btn.textContent = 'Placing order...';
  try {
    const res = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json();
    if (data.ok) {
      showOrderDone(data.order, body.address);
      cart = []; couponApplied = false; saveCart(); renderCart();
      form.reset(); form.classList.remove('was-validated'); updatePayPanels();
      document.getElementById('couponMsg').textContent = '';
      document.getElementById('couponInput').value = '';
    } else {
      if (data.errors && data.errors.coupon) { couponApplied = false; renderSummary(); }
      showMessage(msg, Object.values(data.errors || {}).join(' ') || data.message || 'Something went wrong.', 'danger');
    }
  } catch (err) {
    showMessage(msg, 'Could not reach the server. Please start it with "node server.js".', 'warning');
  } finally {
    btn.disabled = false; btn.textContent = 'Place Order';
  }
}

function showOrderDone(order, a) {
  document.getElementById('checkoutView').classList.add('d-none');
  document.getElementById('orderDone').classList.remove('d-none');
  document.getElementById('checkoutTitle').textContent = 'Order confirmation';
  document.getElementById('doneId').textContent = order.id;
  document.getElementById('doneTotal').textContent = rupees(order.total);
  document.getElementById('donePay').textContent = 'Paid via ' + PAY_LABELS[order.payment.method] + (order.payment.method === 'cod' ? ' (pay on delivery)' : ' (demo)');
  document.getElementById('doneEta').textContent = new Date(order.eta + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  document.getElementById('doneAddress').textContent =
    [a.line1, a.line2, a.landmark, a.city, a.state].filter(Boolean).join(', ') + ' - ' + a.pincode;
}

function setupCheckout() {
  const form = document.getElementById('checkoutForm');
  const stateSel = document.getElementById('coState');
  stateSel.insertAdjacentHTML('beforeend', STATES.map((s) => '<option>' + s + '</option>').join(''));

  document.getElementById('payOptions').addEventListener('change', updatePayPanels);
  updatePayPanels();

  // Light input formatting
  document.getElementById('coPhone').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, ''); });
  document.getElementById('coPincode').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, ''); });
  document.getElementById('coCardNumber').addEventListener('input', (e) => {
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 19).replace(/(.{4})/g, '$1 ').trim();
  });
  document.getElementById('coCardExp').addEventListener('input', (e) => {
    let d = e.target.value.replace(/\D/g, '').slice(0, 4);
    e.target.value = d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d;
  });
  document.getElementById('coCardCvv').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, ''); });

  document.getElementById('applyCoupon').addEventListener('click', applyCoupon);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!cart.length) { showMessage(document.getElementById('checkoutMsg'), 'Your cart is empty.', 'warning'); return; }
    if (!validateCheckout(form)) {
      showMessage(document.getElementById('checkoutMsg'), 'Please fix the highlighted fields.', 'danger');
      const bad = form.querySelector(':invalid');
      if (bad) bad.focus();
      return;
    }
    placeOrder(form);
  });
}

/* ---------- Forms, login link ---------- */

function validateForm(form) {
  const emailInput = form.querySelector('input[type="email"]');
  if (emailInput) {
    emailInput.setCustomValidity(EMAIL_RE.test(emailInput.value) ? '' : 'Invalid email');
  }
  form.classList.add('was-validated');
  return form.checkValidity();
}

function setupContactForm() {
  const form = document.getElementById('contactForm');
  const msg = document.getElementById('contactMsg');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validateForm(form)) return;

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: document.getElementById('contactName').value,
          email: document.getElementById('contactEmail').value,
          message: document.getElementById('contactMessage').value
        })
      });
      const data = await res.json();
      if (data.ok) {
        showMessage(msg, data.message, 'success');
        form.reset();
        form.classList.remove('was-validated');
      } else {
        showMessage(msg, Object.values(data.errors || {}).join(' ') || 'Something went wrong.', 'danger');
      }
    } catch (err) {
      showMessage(msg, 'Could not reach the server. Please start it with "node server.js".', 'warning');
    }
  });
}

function setupNewsletter() {
  const form = document.getElementById('newsletterForm');
  const msg = document.getElementById('newsletterMsg');

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!validateForm(form)) return;
    showMessage(msg, 'You are subscribed. Welcome to the ThreadCo Club!', 'success');
    form.reset();
    form.classList.remove('was-validated');
  });
}

function updateLoginLink() {
  let user = null;
  try { user = JSON.parse(localStorage.getItem('threadcoUser')); } catch (e) { }
  const link = document.getElementById('loginNavLink');
  if (user && link) {
    if (user.role === 'admin' && !document.getElementById('adminNavLink')) {
      const li = document.createElement('li');
      li.className = 'nav-item';
      li.innerHTML = '<a class="btn btn-outline-warning btn-sm ms-lg-1" href="admin.html" id="adminNavLink">Admin Panel</a>';
      link.parentElement.parentElement.insertBefore(li, link.parentElement);
    }
    link.textContent = 'Hi, ' + user.name.split(' ')[0] + ' (Logout)';
    link.href = '#';
    link.addEventListener('click', (e) => {
      e.preventDefault();
      try {
        localStorage.removeItem('threadcoUser');
        localStorage.removeItem('threadcoToken');
      } catch (err) { }
      location.reload();
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  loadCart();
  setupImageFallback();
  setupFilters();
  setupCheckout();
  loadProducts();
  renderCart();
  setupContactForm();
  setupNewsletter();
  updateLoginLink();

  document.getElementById('productGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('.add-to-cart');
    if (!btn) return;
    addToCart(Number(btn.dataset.id));
    btn.textContent = 'Added ✓';
    btn.classList.replace('btn-dark', 'btn-success');
    clearTimeout(btn._addedTimer);
    btn._addedTimer = setTimeout(() => {
      btn.textContent = 'Add to Cart';
      btn.classList.replace('btn-success', 'btn-dark');
    }, 800);
  });

  document.getElementById('cartItems').addEventListener('click', (e) => {
    const btn = e.target.closest('.qty-btn');
    if (btn) changeQty(Number(btn.dataset.id), Number(btn.dataset.delta));
  });

  document.getElementById('filterBar').addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-btn');
    if (btn) setActiveFilter(btn.dataset.filter);
  });

  document.querySelectorAll('.category-card').forEach((card) => {
    card.addEventListener('click', () => {
      setActiveFilter(card.dataset.filter);
      document.getElementById('products').scrollIntoView({ behavior: 'smooth' });
    });
  });

  document.getElementById('clearCartBtn').addEventListener('click', () => { cart = []; saveCart(); renderCart(); });

  document.getElementById('checkoutBtn').addEventListener('click', () => {
    if (!cart.length) { document.getElementById('cartItems').innerHTML = '<p class="text-danger text-center mt-4">Add something to your cart first.</p>'; return; }
    const panel = document.getElementById('cartPanel');
    panel.addEventListener('hidden.bs.offcanvas', openCheckout, { once: true });
    bootstrap.Offcanvas.getOrCreateInstance(panel).hide();
  });
});

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function rupees(n) {
  return '₹' + Number(n || 0).toLocaleString('en-IN');
}

function getSession() {
  try {
    const user = JSON.parse(localStorage.getItem('threadcoUser'));
    const token = localStorage.getItem('threadcoToken') || '';
    return { user, token };
  } catch (e) {
    return { user: null, token: '' };
  }
}

let allProducts = [];

async function apiFetch(url, options = {}) {
  const { token } = getSession();
  const headers = { ...(options.headers || {}), Authorization: 'Bearer ' + token };
  const res = await fetch(url, { ...options, headers });
  const data = await res.json();
  return { res, data };
}

function renderProductsTable() {
  const cat = document.getElementById('adminCatFilter').value;
  const rows = cat === 'all' ? allProducts : allProducts.filter((p) => p.category === cat);
  const body = document.getElementById('adminProductsBody');
  if (!rows.length) {
    body.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-3">No products in this category.</td></tr>';
    return;
  }
  body.innerHTML = rows.map((p) => `
    <tr>
      <td>${p.id}</td>
      <td>
        <div class="d-flex align-items-center gap-2">
          <img src="${escapeHtml(p.image)}" alt="" style="width:36px;height:42px;object-fit:cover;border-radius:6px;background:#eee;">
          <div><div class="fw-semibold">${escapeHtml(p.name)}</div><small class="text-muted">${escapeHtml(p.type)} &middot; ${escapeHtml(p.fabric)}</small></div>
        </div>
      </td>
      <td><span class="badge text-bg-secondary text-uppercase">${escapeHtml(p.category)}</span></td>
      <td>${escapeHtml(p.brand)}</td>
      <td>${rupees(p.price)}</td>
      <td class="text-end"><button class="btn btn-outline-danger btn-sm del-product" data-id="${p.id}">Delete</button></td>
    </tr>`).join('');
}

async function loadDashboard() {
  const { user, token } = getSession();
  if (!user || user.role !== 'admin' || !token) {
    document.getElementById('adminGate').classList.remove('d-none');
    return;
  }

  const [{ res: ovRes, data: ov }, { data: prods }] = await Promise.all([
    apiFetch('/api/admin/overview'),
    fetch('/api/products').then(async (r) => ({ res: r, data: await r.json() }))
  ]);

  if (!ovRes.ok || !ov.ok) {
    document.getElementById('adminGate').classList.remove('d-none');
    return;
  }

  document.getElementById('adminIdentity').textContent = user.name + ' (' + user.email + ')';
  document.getElementById('adminApp').classList.remove('d-none');

  allProducts = Array.isArray(prods) ? prods : [];
  document.getElementById('statProducts').textContent = ov.stats.products;
  document.getElementById('statOrders').textContent = ov.stats.orders;
  document.getElementById('statRevenue').textContent = rupees(ov.stats.revenue);
  document.getElementById('statUsers').textContent = ov.stats.users;
  document.getElementById('statMessages').textContent = ov.stats.messages;

  renderProductsTable();

  document.getElementById('adminOrdersBody').innerHTML = ov.orders.length
    ? ov.orders.map((o) => `
      <tr>
        <td class="fw-semibold">${escapeHtml(o.id)}</td>
        <td>${escapeHtml(o.customer?.name)}<div class="small text-muted">${escapeHtml(o.customer?.email)}</div></td>
        <td>${(o.items || []).map((i) => escapeHtml(i.name) + ' × ' + i.qty).join('<br>')}</td>
        <td><span class="badge text-bg-light border">${escapeHtml(o.payment?.method)}</span></td>
        <td class="fw-semibold">${rupees(o.total)}</td>
        <td class="small text-muted">${escapeHtml((o.at || '').slice(0, 10))}</td>
      </tr>`).join('')
    : '<tr><td colspan="6" class="text-center text-muted py-3">No orders placed yet.</td></tr>';

  document.getElementById('adminUsersBody').innerHTML = ov.users.map((u) => `
    <tr>
      <td>${escapeHtml(u.name)}</td>
      <td>${escapeHtml(u.email)}</td>
      <td><span class="badge ${u.role === 'admin' ? 'text-bg-warning' : 'text-bg-secondary'}">${escapeHtml(u.role)}</span></td>
    </tr>`).join('');

  document.getElementById('adminMessagesBody').innerHTML = ov.messages.length
    ? ov.messages.map((m) => `
      <tr>
        <td>${escapeHtml(m.name)}</td>
        <td>${escapeHtml(m.email)}</td>
        <td>${escapeHtml(m.message)}</td>
        <td class="small text-muted">${escapeHtml((m.at || '').slice(0, 10))}</td>
      </tr>`).join('')
    : '<tr><td colspan="4" class="text-center text-muted py-3">No contact messages yet.</td></tr>';
}

document.getElementById('adminLogout').addEventListener('click', () => {
  localStorage.removeItem('threadcoUser');
  localStorage.removeItem('threadcoToken');
  window.location.href = 'login.html';
});

document.getElementById('adminCatFilter').addEventListener('change', renderProductsTable);

document.getElementById('adminProductsBody').addEventListener('click', async (e) => {
  const btn = e.target.closest('.del-product');
  if (!btn) return;
  const id = Number(btn.dataset.id);
  const { res, data } = await apiFetch('/api/admin/products/' + id, { method: 'DELETE' });
  if (res.ok && data.ok) {
    allProducts = allProducts.filter((p) => p.id !== id);
    document.getElementById('statProducts').textContent = allProducts.length;
    renderProductsTable();
  }
});

document.getElementById('addProductForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = document.getElementById('addProductMsg');
  const payload = {
    name: document.getElementById('pName').value,
    category: document.getElementById('pCategory').value,
    price: document.getElementById('pPrice').value,
    brand: document.getElementById('pBrand').value,
    type: document.getElementById('pType').value,
    fabric: document.getElementById('pFabric').value,
    image: document.getElementById('pImage').value,
    description: document.getElementById('pDesc').value
  };
  const { res, data } = await apiFetch('/api/admin/products', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (res.ok && data.ok) {
    allProducts.push(data.product);
    document.getElementById('statProducts').textContent = allProducts.length;
    renderProductsTable();
    e.target.reset();
    msg.innerHTML = '<div class="alert alert-success py-1 mb-0 small">Product added!</div>';
  } else {
    msg.innerHTML = '<div class="alert alert-danger py-1 mb-0 small">' + escapeHtml(data.message || 'Failed to add product.') + '</div>';
  }
});

document.addEventListener('DOMContentLoaded', loadDashboard);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

function alertBox(el, text, type) {
  el.innerHTML = '<div class="alert alert-' + type + ' py-2 mb-0">' + text + '</div>';
}

document.querySelectorAll('.toggle-pass').forEach((btn) => {
  btn.addEventListener('click', () => {
    const input = document.getElementById(btn.dataset.target);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.textContent = show ? 'Hide' : 'Show';
  });
});

const loginForm = document.getElementById('loginForm');
const loginMsg = document.getElementById('loginMsg');

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('loginEmail');
  email.setCustomValidity(EMAIL_RE.test(email.value) ? '' : 'Invalid');
  loginForm.classList.add('was-validated');
  if (!loginForm.checkValidity()) return;

  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.value, password: document.getElementById('loginPassword').value })
    });
    const data = await res.json();
    if (data.ok) {
      try {
        localStorage.setItem('threadcoUser', JSON.stringify(data.user));
        if (data.token) localStorage.setItem('threadcoToken', data.token);
      } catch (err) { }
      const isAdmin = data.user && data.user.role === 'admin';
      alertBox(loginMsg, data.message + (isAdmin ? ' Redirecting to Admin Dashboard...' : ' Redirecting...'), 'success');
      setTimeout(() => { window.location.href = isAdmin ? 'admin.html' : 'index.html'; }, 900);
    } else {
      alertBox(loginMsg, Object.values(data.errors || {}).join(' '), 'danger');
    }
  } catch (err) {
    alertBox(loginMsg, 'Could not reach the server. Start it with "node server.js".', 'warning');
  }
});

document.querySelectorAll('.demo-login-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.getElementById('loginEmail').value = btn.dataset.email;
    document.getElementById('loginPassword').value = btn.dataset.pass;
    loginForm.requestSubmit();
  });
});

const registerForm = document.getElementById('registerForm');
const registerMsg = document.getElementById('registerMsg');

registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('regEmail');
  const pass = document.getElementById('regPassword');
  const confirm = document.getElementById('regConfirm');

  email.setCustomValidity(EMAIL_RE.test(email.value) ? '' : 'Invalid');
  pass.setCustomValidity(PASSWORD_RE.test(pass.value) ? '' : 'Weak');
  confirm.setCustomValidity(confirm.value === pass.value ? '' : 'Mismatch');
  registerForm.classList.add('was-validated');
  if (!registerForm.checkValidity()) return;

  try {
    const res = await fetch('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: document.getElementById('regName').value, email: email.value, password: pass.value })
    });
    const data = await res.json();
    if (data.ok) {
      alertBox(registerMsg, data.message, 'success');
      registerForm.reset();
      registerForm.classList.remove('was-validated');
      setTimeout(() => document.getElementById('login-tab').click(), 1200);
    } else {
      alertBox(registerMsg, Object.values(data.errors || {}).join(' '), 'danger');
    }
  } catch (err) {
    alertBox(registerMsg, 'Could not reach the server. Start it with "node server.js".', 'warning');
  }
});

document.getElementById('regPassword').addEventListener('input', () => document.getElementById('regConfirm').dispatchEvent(new Event('input')));
document.getElementById('regConfirm').addEventListener('input', (e) => {
  const pass = document.getElementById('regPassword').value;
  e.target.setCustomValidity(e.target.value === pass ? '' : 'Mismatch');
});

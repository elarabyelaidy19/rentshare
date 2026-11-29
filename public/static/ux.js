/* ShareRent — UX layer: one-click demo account fill on the login page */
document.addEventListener('click', (e) => {
  const b = e.target.closest('#login-form .alert.info b[dir="ltr"]');
  if (!b) return;
  const [email, password] = b.textContent.split('/').map((s) => s.trim());
  const form = document.getElementById('login-form');
  if (!form || !email || !password) return;
  form.email.value = email;
  form.password.value = password;
  const err = document.getElementById('login-err');
  if (err) err.innerHTML = '';
  form.querySelector('button[type=submit]').focus();
});

document.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('#login-form .alert.info b[dir="ltr"]')) {
    e.preventDefault();
    e.target.click();
  }
});

new MutationObserver(() => {
  document.querySelectorAll('#login-form .alert.info b[dir="ltr"]:not([tabindex])').forEach((b) => {
    b.tabIndex = 0;
    b.setAttribute('role', 'button');
    b.title = 'اضغط لتعبئة الحساب';
  });
}).observe(document.getElementById('app'), { childList: true, subtree: true });

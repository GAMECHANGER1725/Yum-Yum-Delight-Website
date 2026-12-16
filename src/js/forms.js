// Inline errors and sending without leaving the page. Without JavaScript the browser checks and posts the form itself.
// Don't select on data-netlify: Netlify removes it from the published page.
for (const form of document.querySelectorAll('form.form')) {
  form.noValidate = true;
  const button = form.querySelector('[type="submit"]');
  const label = button.textContent;
  const failed = form.querySelector('.form-failed');

  const check = (input) => {
    const error = document.getElementById(`${input.name}-error`);
    const ok = input.checkValidity() && (!input.required || !!input.value.trim());
    input.toggleAttribute('aria-invalid', false);
    if (!ok) input.setAttribute('aria-invalid', 'true');
    if (error) {
      error.hidden = ok;
      error.textContent = ok ? '' : input.dataset.error;
    }
    return ok;
  };

  form.addEventListener('input', (e) => {
    if (e.target.getAttribute('aria-invalid')) check(e.target);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (button.getAttribute('aria-disabled')) return;
    const bad = [...form.querySelectorAll('[required]')].filter((input) => !check(input));
    if (bad.length) {
      bad[0].focus();
      return;
    }
    failed.hidden = true;
    button.setAttribute('aria-disabled', 'true');
    button.textContent = 'Sending…';
    try {
      const response = await fetch('/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(new FormData(form)).toString(),
      });
      if (!response.ok) throw new Error(response.status);
      const sent = form.nextElementSibling;
      form.hidden = true;
      sent.hidden = false;
      sent.focus();
    } catch {
      failed.hidden = false;
    } finally {
      button.removeAttribute('aria-disabled');
      button.textContent = label;
    }
  });
}

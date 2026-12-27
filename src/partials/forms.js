import { CTA } from './cta.js';
import { esc } from './html.js';

// Field names match the old site's forms, so existing Netlify notifications keep working.
function field({ name, label, error, hint, type = 'text', autocomplete, inputmode, options, rows, required = !!error }) {
  const described = [hint && `${name}-hint`, required && `${name}-error`].filter(Boolean).join(' ');
  const attrs = `id="${name}" name="${name}"${autocomplete ? ` autocomplete="${autocomplete}"` : ''}${inputmode ? ` inputmode="${inputmode}"` : ''}${described ? ` aria-describedby="${described}"` : ''}${required ? ` required data-error="${esc(error)}"` : ''}`;
  const control = options
    ? `<select ${attrs}><option value="">Choose one</option>${options.map((o) => `<option>${o}</option>`).join('')}</select>`
    : rows ? `<textarea ${attrs} rows="${rows}"></textarea>` : `<input type="${type}" ${attrs}>`;
  return `<div class="field">
  <label for="${name}">${label}${required ? ' <span class="required">required</span>' : ''}</label>
  ${hint ? `<p class="hint" id="${name}-hint">${hint}</p>` : ''}${control}
  ${required ? `<p class="error" id="${name}-error" hidden></p>` : ''}
</div>`;
}

const form = (name, body, button) => `<form class="form" name="${name}" method="POST" data-netlify="true" netlify-honeypot="bot-field">
<input type="hidden" name="form-name" value="${name}">
<p hidden aria-hidden="true"><label>Leave this field empty: <input name="bot-field" tabindex="-1" autocomplete="off"></label></p>
${body}
${button}
<p class="form-failed" role="alert" hidden>That didn’t send. Nothing you typed is lost, so you can try again, or email <a class="link" href="mailto:info.yumyumdelight@gmail.com">info.yumyumdelight@gmail.com</a>.</p>
</form>
<div class="form-sent" tabindex="-1" hidden><h2>Enquiry sent.</h2><p>We’ll reply by email or phone.</p><p><a class="link" href="/range">See all prices</a></p></div>`;

const email = { name: 'email', label: 'Email', type: 'email', autocomplete: 'email', error: 'Enter an email address like name@cafe.com.au' };
const phone = { name: 'phone', label: 'Phone', type: 'tel', autocomplete: 'tel' };

export const wholesaleForm = (_, { categories }) => form('wholesale', `
<p class="form-note">Only the fields marked required need an answer.</p>
<fieldset><legend>Your business</legend>
${field({ name: 'business_name', label: 'Business name', autocomplete: 'organization', error: 'Enter your business name' })}
${field({ name: 'contact_name', label: 'Contact name', autocomplete: 'name', error: 'Enter your name' })}
${field(email)}
${field(phone)}
<div class="field-pair">
${field({ name: 'suburb', label: 'Suburb', autocomplete: 'address-level2', error: 'Enter your suburb' })}
${field({ name: 'business_type', label: 'Business type', options: ['Café', 'Distributor', 'Other'], error: 'Choose your business type' })}
</div>
</fieldset>
<fieldset><legend>What you need</legend>
<fieldset class="choices"><legend>Products of interest</legend>
${categories.map((c) => {
    const name = `interest_${c.id.replaceAll('-', '_')}`;
    return `<label for="${name}"><input type="checkbox" id="${name}" name="${name}" value="Yes"> ${esc(c.name)}</label>`;
  }).join('\n')}
</fieldset>
${field({ name: 'weekly_volume', label: 'Expected weekly volume', hint: 'A rough number is fine.' })}
${field({ name: 'message', label: 'Message', rows: 3 })}
</fieldset>`, `<button class="btn btn-gold" type="submit" data-primary-cta>${CTA}</button>`);

export const contactForm = () => form('contact', `
<p class="form-note">Only the fields marked required need an answer.</p>
${field({ name: 'name', label: 'Name', autocomplete: 'name', error: 'Enter your name' })}
${field({ name: 'business', label: 'Business name', autocomplete: 'organization', error: 'Enter your business name' })}
${field(email)}
${field(phone)}
${field({ name: 'subject', label: 'Subject' })}
${field({ name: 'message', label: 'Message', rows: 5, error: 'Enter your message' })}`, '<button class="btn btn-outline" type="submit">Send message</button>');

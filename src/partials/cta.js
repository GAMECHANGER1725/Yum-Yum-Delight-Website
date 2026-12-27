// The page's one primary CTA. Repeats in the header and footer share its label and destination.
export const CTA = 'Request a Wholesale Account';
export const CTA_HREF = '/wholesale#enquiry';

export const cta = () => `<a class="btn btn-gold" href="${CTA_HREF}" data-primary-cta>${CTA}</a>`;

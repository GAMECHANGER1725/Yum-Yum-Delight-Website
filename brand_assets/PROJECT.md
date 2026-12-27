# PROJECT.md: Yum Yum Delight website

## Business facts

- **Business name**: Yum Yum Delight (legal name YUM YUM DELIGHT PTY LTD)
- **ABN**: 44 651 091 744
- **Model**: wholesale only. Supplies cafés and distributors
- **Location**: Mulgrave NSW. Publish the suburb only, never a street address or map pin. Keep "NSW" or "Sydney" in the same sentence, because Melbourne has a Mulgrave too
- **Delivery**: Sydney-wide
- **Minimum order**: none
- **Delivery fee**: none
- **Orders**: by email, Sunday to Friday. Closed Saturday
- **Operating since**: November 2021. Family business
- **Email**: info.yumyumdelight@gmail.com
- **Phone**: +61 425 697 725
- **Tagline**: Baked for your business.
- **Domain**: https://yumyumdelight.au
- **Payment terms**: not decided. The site shows an example marked `data-placeholder="payment-terms"`

Don't publish claims that aren't listed here, such as delivery times, reply times, customer numbers, allergen or halal status.

---

## Brand

### Positioning
Best value: artisan quality at wholesale prices. Show quality through product, photography and reliability. Never write "premium" in copy (it's allowed inside exact product names) or "passionate about baking".

### Colour palette
| Name            | Hex       | Usage                                               |
|-----------------|-----------|-----------------------------------------------------|
| Chocolate Brown | `#46280A` | Primary text on light                               |
| Logo Gold       | `#B47832` | CTAs, accents. On light, large text only            |
| Parchment       | `#F5F0E8` | Page background, logo background, price tables      |
| Cream           | `#FAF3E0` | Text on dark backgrounds                            |
| Midnight Crust  | `#1A1208` | Dark backgrounds, label on gold buttons             |
| Warm Brown      | `#6B3F1A` | Secondary text and depth on light                   |

### Typography
- **Headings and display**: Manrope, `-0.03em` tracking on large headings
- **Body and UI**: Nunito, line height 1.7

### Logo files (in `brand_assets/logos/`)
| File                                           | Use                                  |
|------------------------------------------------|--------------------------------------|
| `side_logo_transparent.png`                    | Nav bar (horizontal)                 |
| `reg_logo_transparent.png`                     | Footer (stacked)                     |
| `only_logo_transparent.png`                    | Icon and favicon                     |
| `side_logo.png`, `reg_logo.png`, `only_logo.png` | Not used: near-white background that doesn't match Parchment |

All of them are dark brown artwork and can't be read on Midnight Crust, so the logo always sits on a solid `#F5F0E8` surface. Never recolour it.

### Tone
Direct and confident, written for café owners and distributors. Facts and prices instead of adjectives. Australian spelling.

---

## Product range

> **Only price source**: `brand_assets/PRICE_LIST.md`. The site and its checks read prices from that file at build time. Never type a price by hand or estimate one.
> Prices are as of 27 December 2026, matched to the latest invoices. The master list is kept in the private invoicing folder; when it changes, copy it here. This repo is public: list prices only, never customer names or customer special prices.
> After a price change, set the date at the top of `PRICE_LIST.md` and the counts, date and hash in `scripts/verify-content.mjs` (`npm run verify` prints the new hash).

**Categories**: Croissants, Muffins, Tarts, Danish, Tella Balls, Cronuts, Gourmet Cronuts, Bread & savoury

**Hero product**: Gourmet Cronuts

**Photos**: `Yum_Yum_Products/`. The product-to-photo map is `src/data/photos.json`. Products without their own photo are listed without one. No stock or AI-generated food photos.

---

## Website

**Goals, in order**: wholesale enquiries, credibility, then online ordering in a later phase.

**The 10-second test**: a café owner knows what we make, that we supply businesses only, how to order, and why it's worth their time.

| Page         | Job                                                                 |
|--------------|---------------------------------------------------------------------|
| `/`          | What we make, for whom, and the first prices                        |
| `/range`     | Every product and GST-inclusive price, by category                  |
| `/wholesale` | Terms and the wholesale enquiry form. The most important page       |
| `/about`     | Who we are                                                          |
| `/contact`   | Email, phone, short form                                            |
| `404`        | Back to the range                                                   |

Every page has one primary CTA: "Request a Wholesale Account".

**Forms**: Netlify Forms, named `wholesale` and `contact`. Don't rename them, because notifications can be tied to the name.

---

## Technical

- Vite multi-page, Tailwind CSS v4, GSAP, three.js. No React
- `npm run dev` serves http://localhost:5173, `npm run build` writes `dist/`, `npm run check` runs every check
- GitHub to Netlify is automatic: pull requests get a Deploy Preview, and `main` deploys to production

# Baiden Cleans brand reference

Research checked 11 December 2026. This document records publicly verifiable brand materials for the separate receipt application; it does not change the company website.

## Sources inspected

- [Official homepage](https://www.baidencleans.com/): navigation, hero, about, service categories, footer, and existing site design. The rendered page uses an ink black navigation surface, a light blue-grey base, and vivid blue calls to action.
- [Official contact page](https://www.baidencleans.com/contact): confirms the public business contact details used by receipt settings.
- [Baiden Cleans Brand Design project](https://www.behance.net/gallery/211809063/Baiden-Cleans-Brand-Design): exact-name brand identity project by designer Owusu Badu, published 5 November 2024. Used as corroborating brand context, not as an extracted artwork asset.
- Official homepage source and its published CSS were inspected for asset URLs, CSS custom properties, and font stack. The homepage structured data currently lists `sameAs: []`; searches did not verify an official social account, so no social graphics or third-party photos were used.

## Logo

The official site links to its logo assets from the header and structured data. Local copies are stored in `public/brand/` so production does not hotlink them:

- `public/brand/baiden-cleans-full-white.svg` — official full white logo, from `https://www.baidencleans.com/logo/Full%20Logo%20white.svg`.
- `public/brand/baiden-cleans-icon.svg` — official original gradient icon, from `https://www.baidencleans.com/logo/icon%20original.svg` (also identified as the official organization logo in the site's structured data).

The original icon's gradient runs from #0076FF through blues to #262CAC. The white full logo is intended for dark surfaces. The app uses the supplied icon at its natural proportions and a faint version as a receipt watermark. No logo was redrawn.

## Website palette

These values are the site's published CSS variables and repeated color values, not inferred from the industry:

| Role | HEX |
| --- | --- |
| Primary action | `#1E90FF` |
| Gradient start | `#4CC9FF` |
| Gradient end | `#007BFF` |
| Dark text | `#2D3748` |
| Secondary text | `#4A5568` |
| Main background | `#F7F9FC` |
| Light blue-grey | `#D9E2EC` |
| Accent teal | `#30C9C9` |
| Accent mint | `#DFFCF3` |
| White | `#FFFFFF` |

Receipt payment states retain conventional green and amber status colors for clear financial meaning; navigation and action accents use the verified blue palette.

## Typography and visual observations

- The site CSS uses `SF Pro Display` followed by common system sans-serif fallbacks; the app uses the same system-first approach rather than loading a third-party font.
- The marketing site uses a black nav bar with the white full logo, bright blue primary calls to action, pale blue-grey backgrounds, and rounded button treatments.
- The receipt app adopts its palette, mark, and typography in a quieter business-record layout. Customer receipts use the full white logo against an ink header and a low-opacity original icon watermark behind content.
- The site includes photography from its content system and Unsplash. Those promotional images are not needed in the owner-operated receipt workflow and are not bundled into the application.

## Application usage

Use `#1E90FF` for primary actions and active navigation; `#4CC9FF` for restrained focus/secondary accents; `#2D3748` / `#4A5568` for text; `#F7F9FC` and `#D9E2EC` for page backgrounds and borders. Keep the logo watermark faint and behind receipt text. Do not use the logo as a replacement for payment-status labels.

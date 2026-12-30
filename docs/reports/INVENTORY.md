# Repository inventory and gaps

What was in the repository at commit `bfd6608`, before this work.

**Stack found:** Create React App 5 with React 18 and React Router 6. The README said Vite; it wasn't. One hosted front end on Vercel, no server, no database, no tests, no checks on push. `npm ci` failed because the lock file didn't match.

## Pages and features

| Existing | What it really did | Now |
|---|---|---|
| Home, retail, category, search, product | Showed 26 products from a file: 2 cameras, 24 marked DEMO | Same pages on live data; the old products come in as drafts |
| Cart, wishlist | In the browser only | On the account, merged after sign-in |
| Sign-in, register, niche branding | Accounts and roles in the browser | Real accounts; niche branding kept |
| Checkout | Marked non-cash orders "paid" with no payment, and said an email was sent | Real orders, stock holds, provider-confirmed payment |
| My orders | In the browser only | From the server. Old browser-only orders are shown with an explanation |
| Quote requests, escrow | A simulation in one browser | Buyers, invited sellers and staff share one request |
| Admin | One page anyone could open by editing browser storage | Staff workspace with roles, approvals and an audit log |
| Contact, wholesale, import and export, trade-in, seller, newsletter forms | Showed success and sent nothing | Saved as leads with a reference number |
| Services | Fixed text and invented used goods | Real listings, time slots and bookings |
| Policies, about, map | Fixed text | Kept, corrected where it described things that didn't exist; staff can edit |

## What was missing

| Area | Before | Now |
|---|---|---|
| Shared backend, database | None | Built |
| Permissions | Browser only | 25 roles, enforced on the server |
| Payments | None | Razorpay, Stripe and M-Pesa written; none has credentials |
| Stock, warehouses | A number in a file | Movements, holds, several warehouses |
| Several sellers | A made-up table of sellers and tax numbers | Applications, approval, own workspace, statements |
| Finance | None | Ledger, refunds, settlements, invoices, expenses |
| Procurement, CRM, support, content, marketing | None | Built, web workspace |
| Reports | None | Seven areas and a seller view, from recorded data only |
| Android, iOS | None | Native apps |
| Tests, CI, documents | None | Built |

## Removed, and why

Invented sellers, tax numbers, star ratings, "old" prices and used goods; claims about buyers, partners, countries, 24-hour answers, escrow and certified technicians that nothing supported; a 25-site network whose links led nowhere; coupons and banners from a theme template. If any claim is true and can be shown, staff can publish it again as a page. The unused image files are still in the repository.

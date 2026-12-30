# Sign-in and permissions

**Accounts.** Email and password, at least 10 characters. Passwords are hashed with scrypt. Repeated failures lock the account for a while. Messages don't reveal whether an address has an account.

**Sessions.** A random token, stored only as a hash. Web gets a cookie (`HttpOnly`, `Secure` in production, `SameSite=Lax`); apps get a bearer token. Sessions last 14 days, and can be listed and ended from the account page. Changing or resetting a password ends the others. Signing out also stops notifications to that phone.

**Cross-site requests.** Any change made with the cookie needs the `X-Apse-Client: web` header and an allowed `Origin`.

**Two-step verification.** Authenticator app codes. Required for all staff in production; without it, staff endpoints answer `mfa_required`. The secret is encrypted with `DATA_ENCRYPTION_KEY`.

**Roles.** A person can hold several. Permissions add up.

| Role | Staff | What it is for |
|---|---|---|
| Customer | No | Shops, books services and requests quotes. |
| Wholesale buyer | No | Verified business account; sees wholesale prices. |
| Supplier | No | Sees purchase orders addressed to the linked supplier record. |
| Support agent | Yes | Handles tickets, returns and bookings. |
| Support manager | Yes | Support plus review moderation and refund requests. |
| Sales agent | Yes | Works leads, contacts and deals. |
| Sales manager | Yes | Sales plus import/export, automation and wholesale verification. |
| Procurement staff | Yes | Sources, records quotes and raises purchase orders. |
| Procurement manager | Yes | Verifies suppliers and approves purchase orders. |
| Operations | Yes | Catalogue, stock, fulfilment and returns. |
| Finance | Yes | Payments, refunds, settlements and expenses. |
| Marketing administrator | Yes | Runs the marketing workspace and social accounts. |
| Marketing manager | Yes | Plans campaigns and approves content. |
| Brand manager | Yes | Approves creative against brand guidelines. |
| Campaign manager | Yes | Owns campaign delivery. |
| Content strategist | Yes | Plans pillars and content. |
| Social media manager | Yes | Publishes approved posts and records results. |
| Copywriter | Yes | Writes copy and pages. |
| Graphic designer | Yes | Produces visual assets. |
| Video editor | Yes | Produces video assets. |
| SEO specialist | Yes | Maintains metadata and content. |
| Email marketer | Yes | Drafts email campaigns. |
| Marketing analyst | Yes | Records and reads marketing metrics. |
| Executive | Yes | Read-only view of performance. |
| Administrator | Yes | Full platform control. |

Exact permissions: `server/src/core/permissions.js`.

**Sellers** aren't a role. Belonging to a seller account gives access to that seller's records only, checked on every query and on every record another record points to.

**Separation of duties.** Refunds, payouts, purchase orders, expenses, content and calendar items can't be approved by the person who made them, unless "Let people approve their own work" is on in Settings. Each use is recorded.

**First administrator**

```bash
ADMIN_EMAIL=you@example.com ADMIN_NAME="Your name" ADMIN_PASSWORD="a long password" npm --prefix server run create-admin
```

After that, an administrator gives roles in Platform, Staff and roles.

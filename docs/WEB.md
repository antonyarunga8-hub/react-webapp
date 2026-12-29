# Web development

React 18, React Router 7, Context for shared state, plain CSS in `src/App.css` built from tokens at the top of the file.

| Path | Holds |
|---|---|
| `src/lib` | API client, loading and saving hooks, money and date formatting, consent-aware analytics |
| `src/context` | who is signed in, the cart, saved items, shop settings, toasts |
| `src/components/ui.js` | buttons, fields, dialogs, notices, tabs. Use these before writing new ones |
| `src/pages` | the shop |
| `src/workspace` | staff and seller workspaces, driven by the server's metadata |
| `src/marketing` | brand templates |
| `src/content` | fixed text such as policies |

**Conventions**

- `useApi(path)` loads, `useAction()` saves. Wrap results in `<Loaded state={…}>` so waiting and failure always show.
- Amounts are minor units everywhere. Format with `money()`; read input with `toMinor()`.
- Never work out a price, total or permission in the browser.
- Text from staff goes through `<RichText>`, which can't produce HTML.
- No inline scripts and no other sites' scripts or fonts: the content security policy blocks them.
- Browser storage holds only the guest basket, saved items, city, consent and campaign tags.

**Without a backend** (as on the current Vercel site), the shop shows the original catalogue read-only, says ordering isn't open, and gives the phone number. It never pretends to take an order.

**Commands:** `npm start`, `npm run build`, `npm test`, `node scripts/build-templates.mjs`.

**Installable app.** `public/sw.js` stores only built files and an offline page. It never stores API answers.

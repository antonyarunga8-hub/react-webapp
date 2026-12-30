# Security

| Risk | What protects against it |
|---|---|
| Someone gives themselves staff access | Roles live in the database and are checked on every request. The browser's own storage grants nothing; a test proves it. |
| Someone reads another person's order or shop | Every query is limited to the owner. Other people's records answer "not found". |
| Changed prices or totals | The server ignores any price sent to it. |
| Fake payment | Provider signatures or a direct query to the provider, exact amount and currency, one use only. |
| Double order or refund | One-time keys on checkout, database limits on refunds, row locks. |
| Overselling | Conditional stock updates and holds inside one transaction. |
| Stolen database | Passwords and tokens are hashes; two-step secrets are encrypted. Card details are never here. |
| Script injection | Strict content security policy, no HTML from staff or customers, safe link checks. |
| Cross-site requests | `SameSite` cookie, required header, origin check. |
| Dangerous uploads | Type decided from the file's contents, size limit, private by default. |
| Spreadsheet formulas in exports | Neutralised, and each export is logged. |
| Password guessing | Rate limits and account lock. |
| Rewriting history | Ledger, stock movements and audit log reject changes and deletions in the database itself. |

**Secrets** come only from environment variables. Integrations shows the names of missing ones and never a value.

**Personal data.** Customers can download their data and ask for deletion. Finished requests remove names and contacts and keep the financial record. Analytics needs consent and stores no names. No claim of legal compliance is made here: have a privacy adviser review the policies and retention before launch.

**Dependencies.** On 29 December 2026, `npm audit --omit=dev` reported no known vulnerabilities for the shop or the server. The build tool, `react-scripts`, is no longer maintained and has advisories in packages used only while building. They aren't in what visitors download. Plan to replace it.

**If something goes wrong:** end sessions (Platform, Staff), rotate the affected key at the provider and in the environment, read the audit log, restore if data changed, and tell affected people as the law requires.

**Reporting:** contact@apseshopping.com.

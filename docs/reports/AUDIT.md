# Security and data integrity report

Findings in the original site (commit `bfd6608`), by severity.

| # | Severity | Finding | Consequence | Fix |
|---|---|---|---|---|
| 1 | Critical | Role stored in the browser | Anyone could become an administrator with one line in the console | Server-side roles, checked on every request |
| 2 | Critical | Accounts and password hashes in the browser; plain-text passwords still accepted | No real accounts; anyone using the computer could read or copy them | Server accounts; the old copies are deleted once the new server answers |
| 3 | Critical | Orders and quote requests saved only in the customer's browser | **The shop never received them** | Orders on the server. Customers see a notice about old ones |
| 4 | Critical | Non-cash orders marked "paid" without any payment | False financial records | Paid only on the provider's confirmation |
| 5 | High | Contact form used placeholder keys; other forms sent nothing but said "sent" | Lost enquiries | Saved, with a reference |
| 6 | High | "Escrow" was a label changed in one browser | Customers could be misled about the safety of their money | Removed. The platform records what is owed until delivery and says it isn't licensed escrow |
| 7 | High | Prices and totals worked out in the browser | Could be changed by the buyer | Worked out by the server |
| 8 | High | No stock control | Overselling | Holds and conditional updates |
| 9 | High | Made-up sellers with made-up tax numbers | Possible misrepresentation | Removed |
| 10 | Medium | Confirmation page said an email was sent | False | Says only what happened |
| 11 | Medium | Unsupported claims, ratings and discounts | Possible misleading advertising | Removed |
| 12 | Medium | Styles and icons loaded from other sites without a content policy | Exposure if those sites were changed | Served by the shop, strict policy |
| 13 | Medium | Delivery terms contradicted each other (weight-based in the cart, flat rate and free over ₹10,000 in the policy) | Disputes | One setting drives every page. **The owner must confirm which was intended** |
| 14 | Low | `deploy.sh` commits everything and pushes to the live branch | Accidental publishing, leaked files | Not changed; noted in the deployment guide |
| 15 | Low | Not usable on phones; missing labels | Lost customers | Responsive, and checked against WCAG 2.1 A and AA rules |

**Customers to contact.** Because of finding 3, people may believe they placed orders that the shop never saw. There is no list of them anywhere. Consider a notice on the site and social channels.

## Found and fixed while building

- Guests could see a seller's commission rate in the price quote.
- Notifications could keep going to a phone after its owner signed out.
- A payment that arrived after the stock hold ended would have been kept; it is now refunded.
- Moving to newer validation software would have broken settings and orders with campaign tags; tests now cover both.
- Products of a suspended seller could still be opened by direct link.

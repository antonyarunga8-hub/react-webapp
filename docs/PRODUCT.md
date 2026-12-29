# Product requirements

**Purpose.** Let people in and around Hubli buy retail, let verified businesses buy at trade prices, let anyone ask several sellers for a quote, and let customers book services. Give sellers and staff the tools to run it.

**People**

| Who | Needs |
|---|---|
| Shopper | Find, compare, buy, track, return, get help |
| Business buyer | Trade prices after verification, quotes, invoices, PO numbers |
| Seller | List, stock, fulfil, quote, take bookings, see what they are owed |
| Staff | Run catalogue, orders, money, procurement, customers, marketing, support, each limited to their role |
| Owner | See the real state of the business; approve what is risky |

**Rules the product keeps**

1. The server decides prices, stock, totals, permissions and payment state. Browsers and phones only ask.
2. Nothing is invented. Missing data shows as empty; missing credentials show as "awaiting configuration".
3. An order is paid when the provider confirms it to our server, never because a page says so.
4. A quantity can't be sold twice. Stock is held while someone pays and released if they don't.
5. Money that belongs to sellers is recorded in a balanced ledger, and is owed to them only after delivery.
6. People approve things they didn't make, unless the owner turns on self-approval for a very small team.
7. Marketing messages go only to people who confirmed they want them.

**Market.** The defaults are India, rupees, GST-inclusive prices, +91-style phone numbers and six-digit PIN codes, because the shop and its existing prices are in Hubli. They are settings, not code. The owner must confirm them, along with tax rates, which are deliberately empty.

**Out of scope until decided:** escrow (needs a licensed partner), selling across borders in several currencies at once, courier integrations beyond recording a carrier and tracking link, automatic posting to every social network.

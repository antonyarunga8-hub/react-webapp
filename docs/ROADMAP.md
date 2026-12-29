# Phased roadmap

Status words are the ones used in the [tracker](TRACKER.md).

| Phase | Content | Status |
|---|---|---|
| 0 Discovery | Inventory, audit, architecture, tracker | Verified |
| 1 Foundation | Backend, database, accounts, roles, design base | Tested |
| 2 Commerce | Catalogue, stock, cart, checkout, orders, delivery, returns | Tested |
| 3 Payments and finance | Providers, ledger, refunds, settlements, invoices | Tested; live payments awaiting external configuration |
| 4 Trade | Sellers, wholesale, quotes, services, procurement | Tested |
| 5 Relationships | CRM, support, notifications | Tested; outside messages awaiting external configuration |
| 6 Marketing and content | CMS, media, calendar, studio, 90-day plan | Tested; channels awaiting external configuration |
| 7 Control and insight | Admin workspace, reports, search, SEO | Tested |
| 8 Android | Native app | Tested; needs a real phone |
| 9 iOS | Native app | Implemented; needs a Mac |
| 10 Launch | Hosting, provider tests, load and security tests, stores | Awaiting external configuration |

## Next, in order

1. **Owner decisions** in [LIMITATIONS.md](LIMITATIONS.md). Hosting comes first: nothing else can be proven without it.
2. **A staging copy** on the chosen host, with CI running and the iOS app built on a Mac.
3. **Real products,** photographed, priced and counted.
4. **One payment provider** in test mode, all the way through, then approval to go live.
5. **Quiet launch** to people you know, cash on delivery first.
6. **Marketing day 1,** the first Monday after a quiet fortnight.
7. **Afterwards,** in order of what customers ask for: courier connection, object storage, replacing the build tool, page drawing on the server for search engines, more languages, seller tools in the apps.

# Release checklist

**Owner decides**
- [ ] Hosting and database, and who pays
- [ ] Market, currency and tax rate, checked by an accountant
- [ ] Delivery charges (the old pages disagreed)
- [ ] Commission rate
- [ ] Which old products are real, with their prices
- [ ] Payment provider, and written approval to go live
- [ ] Policies reviewed by an adviser, including the wording on holding sellers' money

**Data**
- [ ] First administrator created, two-step verification on
- [ ] Catalogue imported, checked, counted, published. No test fixtures in the database
- [ ] Settings filled in
- [ ] Backup taken, restored and compared

**Checks**
- [ ] All CI jobs pass, including iOS on a Mac
- [ ] A real order placed with each payment method in the provider's test mode: success, failure, closed page, refund
- [ ] One very small real payment and refund after approval
- [ ] Email arrives, and SPF, DKIM and DMARC are set for the domain
- [ ] A seller lists, ships and is paid out in a rehearsal
- [ ] The site on a real phone, with a keyboard only, and with a screen reader
- [ ] Load test at the traffic you expect

**Apps**
- [ ] Final app IDs, icons, signing keys stored safely
- [ ] App links tested on real devices
- [ ] Store listings and privacy answers match what the apps do

**On the day**
- [ ] Merge, deploy, check `/readyz` and System health
- [ ] Place and cancel an order
- [ ] Watch payments, failed messages and tickets for the first 48 hours
- [ ] Know how to go back: last image and last backup

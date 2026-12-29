# Marketing operations

## Roles

| Role | Owns | Approves |
|---|---|---|
| Marketing administrator | Channels, access, the whole workspace | Anything they didn't make |
| Marketing manager | Plan, budget request, weekly review | Campaigns, content |
| Brand manager | Look and voice | Creative |
| Campaign manager | Dates, results | |
| Content strategist | Topics, website | |
| Social media manager | Posting, replies, entering results | |
| Copywriter | Words | |
| Graphic designer, video editor | Pictures, videos | |
| SEO specialist | Articles, search text | |
| Email marketer | Emails, segments | |
| Marketing analyst | Numbers and what they mean | |

One person can hold several. If only one person does marketing, the owner approves.

## From idea to result

1. **Plan.** Add a calendar item, or use the imported plan.
2. **Make.** Start production. Open the template in the Creative studio, fill it in, export the picture, upload it to the Media library with its rights.
3. **Check.** Facts, price, stock, spelling, permission for people shown, picture labelled honestly, description for screen readers, link works.
4. **Approve.** Someone else approves. Changing it afterwards sends it back.
5. **Publish.** Schedule it. Facebook and Instagram post by themselves once connected. For the rest, the person assigned posts by hand and records the link. **The platform never marks something as published without the channel's answer or a link from a person.**
6. **Measure.** After 7 days, record the results with where they came from.

## Channels

| Channel | Automatic posting | What it needs |
|---|---|---|
| Facebook, Instagram | Built, needs connecting | Meta app approval, Page token, Instagram professional account |
| TikTok, YouTube, LinkedIn, X | By hand | Each company's API approval; X charges for it |
| WhatsApp Channel | By hand | WhatsApp offers no way to post to a Channel automatically |
| WhatsApp Business messages | Built, needs connecting | A business number and approved message templates |
| Email | Built, needs connecting | An email provider |
| Website, blog | Yes | Pages and content |

## Replies

Answer comments and messages during shop hours. Move order questions to a support ticket and never ask for order details in public. Don't delete fair criticism: answer it. Hide abuse and spam. Tell the marketing manager at once about safety, legal or press questions.

## Loading the 90-day plan

```bash
npm --prefix server run marketing:import -- --start 2027-02-01
```

Use a Monday. Running it again updates untouched items and leaves the ones your team has changed.

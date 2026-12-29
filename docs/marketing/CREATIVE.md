# Creative templates

23 templates. Edit them in the shop's **Creative studio** (Marketing, Creative studio), which exports PNG or SVG, or open the files in `public/marketing/templates/` with any vector editor, including Canva, Figma or Inkscape.

| Template | File | Pixels |
|---|---|---|
| Square post | `post-square.svg` | 1080 × 1080 |
| Portrait post | `post-portrait.svg` | 1080 × 1350 |
| X image | `x-post.svg` | 1600 × 900 |
| LinkedIn, Facebook and link image | `landscape.svg` | 1200 × 628 |
| Link image, wholesale | `landscape-green.svg` | 1200 × 628 |
| Link image, import and export | `landscape-navy.svg` | 1200 × 628 |
| Photo, square | `photo-square.svg` | 1080 × 1080 |
| Photo, portrait | `photo-portrait.svg` | 1080 × 1350 |
| Product | `product.svg` | 1080 × 1350 |
| Story and WhatsApp status | `story.svg` | 1080 × 1920 |
| Story, wholesale | `story-green.svg` | 1080 × 1920 |
| Reel and TikTok cover | `reel-cover.svg` | 1080 × 1920 |
| YouTube thumbnail | `youtube-thumbnail.svg` | 1280 × 720 |
| Carousel cover | `carousel-cover.svg` | 1080 × 1350 |
| Carousel step | `carousel-step.svg` | 1080 × 1350 |
| Carousel last frame | `carousel-end.svg` | 1080 × 1350 |
| Wholesale | `wholesale-promo.svg` | 1080 × 1350 |
| Seller recruitment | `vendor-recruitment.svg` | 1080 × 1350 |
| Service | `service-promo.svg` | 1080 × 1350 |
| Email banner | `email-banner.svg` | 1200 × 400 |
| Website banner | `landing-hero.svg` | 1920 × 700 |
| Website banner, wholesale | `landing-hero-green.svg` | 1920 × 700 |
| Facebook cover | `facebook-cover.svg` | 1640 × 624 |

They contain words and shapes only. The photo and product templates have an empty frame, which must be filled with a real photo before use.

**To change the designs,** edit `src/marketing/templates.js`, then run `node scripts/build-templates.mjs`. The studio and the files come from the same source.

## Briefs

**Post.** One idea. Headline up to 8 words, readable at the size of a thumbnail.

**Carousel.** Cover asks the question, three to five steps answer it, the last frame says what to do.

**Story.** Keep the top 250 and bottom 340 pixels free of words: the app covers them.

**Reel or TikTok, 15 to 40 seconds.** Show the result in the first two seconds, then the steps, then where to go. Film upright in daylight, with captions burned in. Use only music licensed for business.

**YouTube, 2 to 6 minutes.** Answer the title in the first 20 seconds. Thumbnail: up to 5 words and one real picture.

**Email banner.** Must make sense with pictures turned off, so repeat the headline as text.

## Canva

Nothing has been created in a Canva account. If the owner wants Canva versions, upload the SVG files there; text stays editable where Canva supports it.

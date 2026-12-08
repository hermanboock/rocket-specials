# Price extraction test, 8 Dec 2026

Tried each retailer's specials in a real browser (the desktop app's browser pane) to see what can be pulled for `deals.json`: product, size, price, old price, condition, end date, region.

## Summary

| Retailer | Where the specials are | Format | Old price shown | Card / multi-buy | End date | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| Shoprite | shoprite.co.za/specials (online promotions) | Text | Yes ("SAVE R3", old price) | Multi-buys yes ("BUY 6 FOR R100"). Card flag unclear | "Deal expires 27 Dec 2026" on each product page | Easy |
| Checkers | checkers.co.za/specials (same platform as Shoprite) | Text | Yes | As Shoprite | As Shoprite (product page) | Easy |
| Pick n Pay | pnp.co.za/online-specials | Text, loads slowly (10–15 s) | Yes | "SMART SHOPPER" label and "2 For R150" shown on every card | Not confirmed: product page didn't load in the test. Banners say "Deal ends 13 December" | Easy to medium |
| Boxer | boxer.co.za/promotions → FlippingBook leaflet per province | Pictures only (16 pages for Gauteng) | **No** | Multi-buys and combos yes ("BUY TWO", "BUY ALL… per combo") | Printed on the leaflet ("Prices valid 30/11/2026 – 13/12/2026") | Workable by reading the pictures |
| Usave | usave.co.za/specials.html → catalogue per store region | Pictures (1–2 pages), also a PDF | **No** (rare "buy 1 for R14.99") | Multi-buys yes ("2 FOR R30", "ALL 3 FOR R299") | Printed ("valid 7 Dec until 27 Dec 2026") | Workable by reading the pictures |

## What this means

1. **All five can be extracted**, with no logins and nothing to bypass. Three are text and two are picture leaflets that read clearly at full size.
2. **Boxer and Usave don't print old prices.** The site expects an old price on every deal ("Save X%"). For these two, cards need to show the price without a saving, and "Biggest saving" sorting has to place them sensibly. **This needs a small change to the site and the validator before real Boxer/Usave prices can go in.**
3. **Online vs leaflet prices.** Shoprite, Checkers and Pick n Pay pages show their online-shop promotions (Sixty60 / PnP online), which may not match the in-store leaflet, and Pick n Pay says local pricing depends on your area. Each of them also has in-store leaflets ("Browse Stores & Leaflets" / "Catalogues") if we decide the leaflet is the source of truth.
4. **Region.** Boxer chooses the leaflet by province (we used Gauteng, "GP December MM"). Usave picks a store automatically (it defaulted to Aberdeen, Eastern Cape) and needs a Gauteng store selected to match.
5. **Loyalty card flag.** Pick n Pay labels Smart Shopper clearly. On Shoprite/Checkers the page didn't clearly show which deals need the Xtra Savings card, so this needs checking against the leaflet during review.
6. **Liquor and non-grocery mixed in.** Retailer promo pages include appliances, Lego, sushi, liquor leaflets (Boxer has a separate liquor leaflet). Extraction must filter to the six grocery categories.
7. **Effort per week (rough):** Shoprite/Checkers/Pick n Pay: pick 5–10 grocery deals each from text pages. Boxer: read ~16 leaflet pages. Usave: read 1–2 pages. All prices still need the human check (`checked: true`) before publishing, because picture-reading can misread a digit.

## Recommended approach for the pilot

- Weekly scheduled Claude task in the desktop app's browser, following the steps above, writing `deals.json` with every deal `checked: false`.
- HJ checks prices against the official leaflet links on the site, flips `checked` to true, and publishes.
- Pick Gauteng as the region for all five, and say so in the disclaimer (the site already does this from the `region` field).

# Brief 4: what the listing controls look like at 360 pixels and on a wide screen

Five pictures, made by the builder on 28 November 2026 for the check that no test can make (build document section 13.2.4, "Phone", and section 13.5, risk 11).

## The pictures

| File | Page | Width | State |
|---|---|---|---|
| `list.png` | Vehicle list | 360 px, whole page | As built |
| `list_1280.png` | Vehicle list | 1280 px, whole page | As built |
| `list_base_360.png` | Vehicle list | 360 px, first screen only (800 px high) | First two rows as on the base, see below |
| `list_base_1280.png` | Vehicle list | 1280 px, first screen only (800 px high) | First two rows as on the base; the rows under them are as built |
| `board.png` | Vehicle board of the pipeline page | 360 px, whole page | As built |

The rows of the list pictures, top to bottom: an Open vehicle that is not listed (one button, "Request Collective listing"); an Open vehicle that is listed (one button, "Make private"); a listed vehicle with a waiting request ("Make private" and the waiting line); a wound-down vehicle with a waiting request (the sentence and the waiting line); a Closed vehicle that is not listed (the sentence alone); a Closed vehicle whose listing-request state could not be read (the sentence and the line that says so).

The board picture holds two boards. The first has a Draft card, three Open cards (not listed, listed, listed with a waiting request), two Closed cards (one with a waiting request) and two wound-down cards (one with a waiting request). The second has a Closed card and a wound-down card whose listing-request state could not be read.

## How they were made

1. The markup is what the component tests of this brief render: the vehicle list and the vehicle board were rendered in the test environment with made-up vehicles, and the rendered markup was written to a file.
2. The styles are the product's own: `client/src/index.css` was compiled with the product's Tailwind configuration, for the classes in that markup.
3. The markup and the compiled styles were opened from a local file in the headless Chromium already on the build machine, with the network off, at the widths in the table.
4. The base rows were made by removing the two classes this brief adds to the row (`flex-wrap justify-end`) from the first two rows in the browser. Nothing else differs between base and built for a row with one button.

## Limits

- This is not the running application. No page shell (no sidebar, no header), so the space around the list is not what a person sees.
- The web fonts were not loaded (no network), so a fallback font is shown. Widths of words differ a little from the product.
- The vehicles are made up for the tests.
- The base is emulated in the browser, not built from the base commit.
- The two base pictures show the first screen only, and only their first two rows are base rows.

## What they show

- Vehicle list, a row with one button, at every width looked at (360, 768, 1280, 1600): on the base the button sits beside the target figure and the caption under the figure is squeezed into a narrow column; as built the caption has its width back and the button sits under the figure, right-aligned. The cause is that the text on the left of every row is longer than the row, so no row fits on one line. This is the known change of today's case, accepted by the lead: "On the vehicle list, the button of a vehicle now sits under its target figure instead of beside it, on every screen width."
- Vehicle list at 360 px, as built: no sideways scroll; nothing leaves its card. The sentence wraps under the figure (84 to 101 px wide, six or seven lines), with the waiting line or the "could not be read" line under it. Both combinations of two elements stack under the figure, right-aligned. The text on the left and the text on the right do not overlap but touch, because the row has no gap; that is today's markup.
- Vehicle board at 360 px, as built: no sideways scroll; both sentences wrap inside the card. Two things are today's markup and were not changed: "Withdraw" on the waiting line reaches about 9 px past the card's inner edge, still inside the column; and "Request Collective listing" is wider than its button.

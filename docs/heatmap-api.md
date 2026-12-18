# Heatmap API for agents

One page's clicks and scroll depth as JSON, so an agent can read the heatmap and say what to change. The dashboard picture stays as it is; this is the same data, with more fields, in a shape a program can read.

## Ask

```bash
curl -s "https://analytics.flisk.si/api/heatmap?site=flisk.sh&page=/&days=30" \
  -H "Authorization: Bearer fa_<key>"
```

Make the key at `/tokens`. A signed-in browser session works too. Only sites you own answer; any other site is a 404.

| Parameter | Default | Values |
| --- | --- | --- |
| `site` | (needed) | a site in your list, such as `flisk.sh` |
| `page` | `/` | a path; the query and `#hash` are dropped |
| `dev` | `all` | `all`, `desktop` (viewport 768 px or wider) or `mobile` |
| `days` | `30` | 1 to 30, counted back from today (UTC) |
| `limit` | `500` | raw clicks to return, 0 to 2000; 0 gives the sums only |

From MCP (`https://analytics.flisk.si/mcp`), call the tool `click_heatmap` with the same names as arguments.

## Answer

| Field | What it is |
| --- | --- |
| `schema` | `flisk.heatmap/1`. A new version gets a new name. |
| `site`, `page`, `dev`, `days`, `since`, `until` | what was asked, with the first and last UTC day |
| `totals` | `clicks`, `dead` (clicks on nothing clickable), `dead_share`, `by_device` |
| `layout` | average `page_height_px` per device, and the most common `viewports` (`width_px`) |
| `sections` | clicks summed by section: `section` (`#pricing`, or `null` when unknown), `clicks`, `dead`, `dead_share`, `y_min_px`, `y_max_px` |
| `elements` | clicks summed by element: `section`, `kind` (`ctl` or `dead`), `dead`, `clicks`, `label`, `text`, `tag`, `href`, `cta`, `x_avg`, `y_avg_px` (top 100) |
| `dead_spots` | the `elements` that are dead clicks (top 20) |
| `scroll` | `views` measured, `reached` (for 10%, 20% ... 100% of the page: `views` and `share` of views that got at least that far), `median_depth`, `by_device` |
| `clicks` | raw clicks, newest day first: `day`, `dev`, `x` (share of page width, 0 to 1), `y_px`, `y_share` (share of page height), `page_height_px`, `viewport_px`, `dead`, `tag`, `label`, `text`, `href`, `cta`, `section` |
| `clicks_truncated` | `true` when there are more clicks than `limit` |
| `pages` | the site's pages by clicks in the same days, to know what else to ask for |
| `summary` | a few plain sentences: totals, most clicked, where dead clicks pile up, scroll depth |

What the element fields mean:

- `section` is the nearest element with an `id` around the click, such as `#top`, `#pricing` or `#faq`. Give each page section an id and the sums follow it.
- `label` is a control's `aria-label` or visible text (60 characters), or a field's kind (`email`, `search`), never what was typed. For a dead click it is the tag name.
- `text` is only for dead clicks: the first 60 characters of the text that was clicked, so `p` says which paragraph.
- `href` is a link's target: a path and `#anchor` on the same site (`/#pricing`), host and path elsewhere (`github.com/flisk-sh/flisk-cli`). Never the query.
- `cta` is the element's `data-cta` or `data-flisk-event` name, the same name the Events tab counts.

Clicks recorded by an older `a.js` have only `x`, `y`, `dead` and `label`; their `section` is `null`.

## Scroll depth

`a.js` keeps the lowest point of the page a view has shown and sends it, as a share of the page height, when the page is hidden or left (or the route changes in a single-page app). If the visitor comes back to the tab and scrolls further, it sends the new depth with the old one, and the server moves that view to the deeper tenth instead of counting it twice. A reload sends no scroll depth, as it sends no pageview. The server keeps only a count per page, device, day and tenth of the page: no visitor id, no time of day. Not sent under Do Not Track or Global Privacy Control. Each view is one D1 row write, counted in `CLICKS_PER_DAY`.

## Privacy

Clicks and scroll depth carry no IP, no visitor hash, no session id and no cookie. On `chat.flisk.si`, where buttons can hold what people typed, only the place, the kind, the tag and the page size are stored.

## Set up

Run the migration once on the remote D1, before deploying this Worker:

```bash
bunx wrangler@4 d1 execute analytics --remote --file migrations/0001_heatmap.sql
```

Until it has run, clicks are still written to the old columns, and `/api/heatmap` answers 502 with `run migrations/0001_heatmap.sql`. Then copy the new `public/a.js` to each site that serves it; the new fields start from that copy.

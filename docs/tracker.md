# What a.js sends, and why

The tracker is two files, so the notes live here instead of in them:

- `public/a.js` counts the visit: the pageview, route changes, the opt-out and `window.flisk()`. It must stay at most 1000 bytes gzipped (`test/events.test.js`), the north star in `docs/gel.json`: at least 1.25x lighter than Plausible's script. Anything that is not needed to count a visit goes in `h.js`.
- `public/h.js` adds link clicks, tagged clicks, the click map and scroll depth. `a.js` loads it from its own folder once the visit is sent, and the two share `window.flisk`.
- This Worker is the only place both files are served from, so a change is live when the Deploy run passes ([ADR-0001](adr/0001-one-host-serves-the-tracker.md)).

- Nothing runs for a headless browser, a page opened with `#flisk-preview` (the heatmap preview frame is not a visit) or a browser marked with `#flisk-ignore`.
- A reload is not counted again. A route change in a single-page app counts once per path, and sends the site itself as the referrer (`r`): only the first page came from somewhere else ([ADR 0019](adr/0019-we-ask-people-where-they-came-from.md)).
- The theme is `data-flisk-theme`, or `data-theme` when it is not just `light` or `dark`.
- Events: `window.flisk('name')`, or a click on an element with `data-flisk-event` or `data-cta` (once per name per page load).
- A tab opened from the GitHub org page (`utm_medium=org-profile`, or `org-members` for the page members see): `h.js` keeps that and the link's `utm_campaign` in `sessionStorage` (`_fo`) and sends them as `om` and `o` with each event, so the org page's numbers say what people did next. It names the link, not the visitor, and goes when the tab closes.
- Clicks inside a shadow root are seen through `composedPath()`, since `e.target` hides shadow DOM.
- Link clicks out of the site and file downloads send host and path, never the query.
- Off with Do Not Track or Global Privacy Control: the click map, scroll depth and tagged clicks.
- The click map sends, per click: `x` (share of page width), `y` (px), `k` (`ctl` or `dead`), `t` (a control's label, a field's kind, never what is typed, or the tag of a dead click), `h` (page height), `w` (viewport width), `g` (tag), `s` (nearest id), `a` (link target: host, path and `#anchor`, never the query), `n` (data-cta name) and, for a dead click, `i` (the first 60 characters of the text clicked; never in an editable element). Batches of 20, and on pagehide.
- Scroll depth: the share of the page height a view reached (`m`), sent when the page is hidden or left. After a tab switch it is sent again only if the view got deeper, with the share sent before (`f`, -1 the first time), so the server moves the view instead of counting it twice. Not sent for a reload, which sends no pageview either.
- Topics (`k`, in the scroll message): Search, Maps and Library put one word from a fixed list in `data-flisk-topic` on `<html>`, such as `space`. Each word is sent once per page load. A site that is not one of these three can send nothing with it ([ADR 0015](adr/0015-topics-from-search-maps-and-library.md)).
- `x` is sent as the raw share of the page width and dead-click tags as the browser gives them (`DIV`); the server rounds and lowercases them.

The server checks every field again (`src/clicks.js`). See [heatmap-api.md](heatmap-api.md) for how it is read back.

# What a.js sends, and why

`public/a.js` must stay under 2 KB gzipped (the sign-in page says so, and `test/events.test.js` checks it), so the notes live here instead of in the file.

- Nothing runs for a headless browser, a page opened with `#flisk-preview` (the heatmap preview frame is not a visit) or a browser marked with `#flisk-ignore`.
- A reload is not counted again. A route change in a single-page app counts once per path.
- The theme is `data-flisk-theme`, or `data-theme` when it is not just `light` or `dark`.
- Events: `window.flisk('name')`, or a click on an element with `data-flisk-event` or `data-cta` (once per name per page load).
- Clicks inside a shadow root are seen through `composedPath()`, since `e.target` hides shadow DOM.
- Link clicks out of the site and file downloads send host and path, never the query.
- Off with Do Not Track or Global Privacy Control: the click map, scroll depth and tagged clicks.
- The click map sends, per click: `x` (share of page width), `y` (px), `k` (`ctl` or `dead`), `t` (a control's label, a field's kind, never what is typed, or the tag of a dead click), `h` (page height), `w` (viewport width), `g` (tag), `s` (nearest id), `a` (link target: host, path and `#anchor`, never the query), `n` (data-cta name) and, for a dead click, `i` (the first 60 characters of the text clicked; never in an editable element). Batches of 20, and on pagehide.
- Scroll depth: the share of the page height a view reached (`m`), sent when the page is hidden or left. After a tab switch it is sent again only if the view got deeper, with the share sent before (`f`, -1 the first time), so the server moves the view instead of counting it twice. Not sent for a reload, which sends no pageview either.
- `x` is sent as the raw share of the page width and dead-click tags as the browser gives them (`DIV`); the server rounds and lowercases them.

The server checks every field again (`src/clicks.js`). See [heatmap-api.md](heatmap-api.md) for how it is read back.

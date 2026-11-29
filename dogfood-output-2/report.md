# Dogfood Report: Flisk Analytics (second pass)

| Field | Value |
|-------|-------|
| **Date** | 2026-12-19 |
| **App URL** | analytics.flisk.si (main a02cd48, run locally with `bun scripts/dev.mjs` and sample data; signed-out pages on the live site) |
| **Session** | analytics-2 |
| **Scope** | Areas the first pass (dogfood-output/report.md) did not cover: site search, Add website, install page, dashboard zoom, heatmap, log, API keys, language picker, mobile dashboard, signed-out pages |

## Summary

| Severity | Count |
|----------|-------|
| Critical | 0 |
| High | 1 |
| Medium | 5 |
| Low | 3 |
| **Total** | **9** |

## Issues

### ISSUE-001: Add website erases what you typed when the domain is rejected

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | ux / accessibility |
| **URL** | /new (the form posts to /sites) |
| **Repro Video** | videos/issue-001-repro.webm |

**Description**

When the domain is not accepted, the page comes back with "That is not a domain. Use something like flisk.sh." but the field is empty, so you can't see or fix the typo; you have to type it all again. The error is a plain `<p>`: no `role="alert"`, and the field has no `aria-invalid` or `aria-describedby`, so a screen reader only announces "Website domain, required" again. The address bar also changes to /sites, which shows the form instead of your sites if you reload. Expected: the rejected text stays in the field, marked invalid, and the error is announced.

**Repro Steps**

1. Open Add a website. ![](screenshots/issue-001-step-1.png)
2. Type `blog.my-company .com` (a stray space). ![](screenshots/issue-001-step-2.png)
3. Click Add website. **Observe:** the error shows, the field is empty, and the URL is /sites. ![](screenshots/issue-001-result.png)

---

### ISSUE-002: Install page shows "11780 so far today" without a thousands separator

| Field | Value |
|-------|-------|
| **Severity** | low |
| **Category** | content |
| **URL** | /site/flisk.sh/install |
| **Repro Video** | N/A |

**Description**

The Verify step reads "First pageview received / 11780 so far today." Every other number in the app is grouped ("11,780", like the dashboard's 2,404). The line also doesn't say what it counts (pageviews?).

![](screenshots/issue-002.png)

---

### ISSUE-003: The 12M range (and the Week interval) fails on the live site

| Field | Value |
|-------|-------|
| **Severity** | high |
| **Category** | functional |
| **URL** | analytics.flisk.si/site/{site}?r=12m, or any range with by=week |
| **Repro Video** | N/A (needs your GitHub sign-in on the live site; evidence is the live API answer below) |

**Description**

Asking the live API for 12 months of flisk.sh (the Flisk Analytics connector's `site_stats`, range `12m`, which calls the same `/api/stats` as the dashboard) fails:

```
sql 422: Input was invalid: unsupported time unit: WEEK
```

The 12M range groups by week (`toStartOfInterval(timestamp, INTERVAL '1' WEEK)`), and the live database rejects the WEEK unit. So the dashboard's 12M button, the Week interval on any range, and any zoom longer than 120 days (which switches to weeks) show "Could not load the numbers. Reload in a minute." Today, 7D and 30D work: the same call with `today` returns data.

The local dev server doesn't catch this: its sample data answers any SQL, and for 12M it draws a flat chart that says "No visitors in this window" while the tiles above say 2,404 daily visitors ([12m.png](screenshots/12m.png)).

**Repro Steps**

1. Sign in on analytics.flisk.si and open any site.
2. Click 12M (or Week next to Hour and Day).
3. **Observe:** the chart says "Could not load the numbers"; the API returns 422 "unsupported time unit: WEEK".

---

### ISSUE-004: 12M dates have no year, so the range reads backwards ("Dec 15 – Dec 14")

| Field | Value |
|-------|-------|
| **Severity** | low |
| **Category** | content |
| **URL** | /site/flisk.sh?r=12m |
| **Repro Video** | N/A |

**Description**

With 12M picked, the chart title reads "VISITORS PER WEEK · DEC 15 – DEC 14" and the Pageviews and Visits cards read "Dec 15 … Dec 14". Without years, this looks like a one-day window running backwards. Expected: "Dec 15, 2025 – Dec 14, 2026" whenever a range crosses a year.

![](screenshots/12m.png)

---

### ISSUE-005: Reloading the "Your new key" page makes another live API key

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | functional / security |
| **URL** | /tokens (after Make a key) |
| **Repro Video** | videos/issue-005-repro.webm |

**Description**

Make a key answers the form POST with the key page itself, not with a redirect. The address stays /tokens, but the page is a POST result. Reloading it, or going Back then Forward, sends the form again: Chrome asks "Confirm Form Resubmission", and Continue quietly makes a second key with the same name. That key is shown once and then forgotten, but it stays valid until someone notices and revokes it. Repeated, you get a list of identically named keys and can't tell which one your agent uses. Expected: POST, then redirect (303) to a GET page that shows the key once.

**Repro Steps**

1. Open API keys (3 keys from earlier in this session). ![](screenshots/issue-005-step-1.png)
2. Type "deploy bot" and click Make a key. The new key shows, and 4 keys are listed. ![](screenshots/issue-005-step-2.png)
3. Reload the page. **Observe:** a fifth key, another "deploy bot" with a different secret. ![](screenshots/issue-005-result.png)

---

### ISSUE-006: Picking हिन्दी on the dashboard drops you on the signed-out home page

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | ux |
| **URL** | /site/flisk.sh → language picker → हिन्दी |
| **Repro Video** | videos/issue-006-repro.webm |

**Description**

The EN picker is in the header of every signed-in page. Its only other choice, हिन्दी, links to /hi/, the Hindi marketing page for visitors who aren't signed in. A signed-in user who picks Hindi on their dashboard loses the dashboard. The page offers only "मुफ़्त API कुंजी पाएँ" (Get a free API key, sign in with GitHub), which they've already done. Only the small flisk logo leads back to their sites. Expected: the dashboard in Hindi. If that doesn't exist yet, hide the picker on signed-in pages, or at least keep a "back to your sites" link.

**Repro Steps**

1. Open a site's dashboard while signed in. ![](screenshots/issue-006-step-1.png)
2. Open the EN picker. It offers English and हिन्दी. ![](screenshots/issue-006-step-2.png)
3. Pick हिन्दी. **Observe:** the signed-out landing page with a sign-in button; the dashboard and the date range you had are gone. ![](screenshots/issue-006-result.png)

---

### ISSUE-007: On phones the KPI tiles cut their labels to "Pa…", "Vis…", "Bounc…"

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | visual / content |
| **URL** | /site/flisk.sh at 390 px wide |
| **Repro Video** | N/A |

**Description**

At phone width the six KPI tiles sit two per row, and the big number takes most of each tile. The labels end in an ellipsis: "Daily…", "Total…", "Pa…" (Pageviews), "Views …", "Bounc…", "Vis…" (Visit duration). The change badge is cut too: Pageviews shows "↗ 3…" instead of "↗ 31%". You can't tell which number is which, and on these tiles the label and the change are the point. Expected: the label and badge wrap onto their own line above the number, or the tiles go one per row.

![](screenshots/issue-007.png)

---

### ISSUE-008: The heatmap's Page menu has no name, and picking a page throws keyboard focus away

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | accessibility |
| **URL** | /site/flisk.sh, Click heatmap card |
| **Repro Video** | videos/issue-008-repro.webm |

**Description**

Two elements on the dashboard have `id="hp"`: the hero sentence ("364 more daily visitors than…") and the heatmap's Page `<select>`. So:

- `<label for="hp">Page</label>` points at the hero paragraph. The select has no label: screen readers announce just "combobox, /", and clicking the word "Page" does nothing.
- After you choose a page, the heatmap redraws and tries to put focus back on `#hp`. That finds the hero paragraph, which can't take focus, so focus drops to the top of the document. A keyboard user who changes the page is thrown out of the card and has to Tab back from the top.

Expected: unique ids; the select keeps its label and focus after a change (Device, Period and Show page already keep theirs).

**Repro Steps**

1. Scroll to Click heatmap and focus the Page menu. ![](screenshots/issue-008-step-1.png)
2. Choose /layers/. **Observe:** the heatmap reloads and `document.activeElement` is BODY, not the menu. ![](screenshots/issue-008-result.png)

---

### ISSUE-009: The 404 page is still in the old light look

| Field | Value |
|-------|-------|
| **Severity** | low |
| **Category** | visual |
| **URL** | https://analytics.flisk.si/nope (live) |
| **Repro Video** | N/A |

**Description**

Every other page is the dark Ember theme. A mistyped address shows a bare light page (#f6f5f2 background, system font, a blue default link) with no Flisk header and no Ask bar. It reads like a different product, and the only way on is one plain link.

![](screenshots/issue-009.png)

---

## Checked and fine

- Site search ignores case. It doesn't trim a pasted `https://` or trailing slash, which is minor and not filed.
- Add website accepts `https://My-Blog.example.com/path?x=1` and stores `my-blog.example.com`.
- Key names are escaped (`<img onerror>` shows as text) and cut to 40 characters.
- Zoom by dragging keeps the window in the URL, and Reset zoom works. Bad `from`/`to` values fall back to 30 days.
- Heatmap Device, Period and Show page keep focus after redrawing.
- Signed out, a deep link such as /site/flisk.sh?r=7d shows the sign-in page, and the `fa_next` cookie brings you back after GitHub. /api/sites and /mcp answer 401.

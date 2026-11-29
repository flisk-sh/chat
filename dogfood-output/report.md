# Dogfood Report: Flisk Analytics (analytics.flisk.si)

| Field | Value |
|-------|-------|
| **Date** | 2026-12-18 |
| **App URL** | http://localhost:8816 (main at 8224179, `bun scripts/dev.mjs`, synthetic data) and https://analytics.flisk.si (signed-out pages) |
| **Session** | analytics-local |
| **Scope** | Full app: site dashboard, sites list, add website, install, API keys, sign-in, 404, phone layout |

## Summary

| Severity | Count |
|----------|-------|
| Critical | 0 |
| High | 2 |
| Medium | 5 |
| Low | 1 |
| **Total** | **8** |

All eight are fixed on branch `claude/analytics-fix-dogfood-bugs-4d1e2a`, re-tested in the browser, and covered by `test/dogfood-fixes.test.js`.

## Issues

### ISSUE-001: No dashboard control can be reached or used from the keyboard

| Field | Value |
|-------|-------|
| **Severity** | high |
| **Category** | accessibility / functional |
| **URL** | /site/flisk.sh |
| **Repro Video** | N/A (checked in the DOM) |

**Description**

The date range (Today, 7D, 30D, 12M), the panel tabs (Channels, Sources, Top pages…), the KPI tiles that pick the chart metric, the Hour/Day/Week interval and the log tabs are `<a>` elements without `href` or `<div>`s. None of them can take focus, so a keyboard or screen-reader user can't change the date range or open any other tab.

**Repro Steps**

1. Open /site/flisk.sh and press Tab repeatedly. Focus skips the range switch, the tabs and the KPI tiles.
2. In the console, `document.querySelector('.seg.rg a').focus(); document.activeElement` returns `<body>`. The same happens for `#p0 .tabs a`, `.k.pick`, `[data-by]` and `[data-lk]`.

---

### ISSUE-002: Revoke deletes an API key at once, with no confirmation

| Field | Value |
|-------|-------|
| **Severity** | high |
| **Category** | ux / functional (data loss) |
| **URL** | /tokens |
| **Repro Video** | N/A |

**Description**

One click on Revoke permanently deletes the key. Any agent using it (for example Claude Code with the flisk-analytics MCP) loses access, and there is no undo. A stray click or tap is enough.

**Repro Steps**

1. Open /tokens, type `claude-code`, click **Make a key**.
   ![Key made](screenshots/tokens-after.png)
2. Click **Revoke**. The key is gone right away, with no "are you sure".

---

### ISSUE-003: The Ask bar suggests questions the palette can't answer, and an empty search shows a blank box

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | ux |
| **URL** | / and /site/flisk.sh |
| **Repro Video** | N/A |

**Description**

On the sites page the Ask bar says *Ask: "which site grew the most?"*, but no palette item answers that. Typing it, or any query whose words are in a different order than an item's text, leaves an empty box with no "no results" message, and Enter does nothing. Matching uses one exact substring, so "visitors come from" finds the item but "come from visitors" finds nothing.

**Repro Steps**

1. Press Ctrl K and type `which site grew`.
2. **Observe:** the list is empty and there's no hint. ![Empty palette](screenshots/palette-empty.png)

---

### ISSUE-004: On phones the page scrolls sideways (530 px wide on a 375 px screen)

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | visual / responsive |
| **URL** | /site/flisk.sh at 375×812 |
| **Repro Video** | N/A |

**Description**

`document.documentElement.scrollWidth` is 530 on a 375 px viewport, so the whole page pans sideways. Hiding the shared `<flisk-bar>` org bar brings it back to 375, so the overflow comes from that bar. This app should still clip horizontal overflow so its layout holds. The phone bottom bar also hides its last two items (Live log, Install) behind a scroll that nothing points to.

![Phone](screenshots/mobile-top.png)

---

### ISSUE-005: Copy says "Copied" even when the clipboard refused, and can't be used from the keyboard

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | functional / accessibility |
| **URL** | /tokens, /site/{site}/install |
| **Repro Video** | N/A |

**Description**

After making a key, Copy turned into **Copied** while the page threw `NotAllowedError: Failed to execute 'writeText' on 'Clipboard': Write permission denied`. The user believes the key was copied, and the key is never shown again. The Copy control is a `<span>` (tabIndex -1, no role), so keyboard users can't copy at all.

---

### ISSUE-006: The source chips read as growth ("+817 Direct") but show totals

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | content |
| **URL** | /site/flisk.sh |
| **Repro Video** | N/A |

**Description**

The hero chips show `+817 Direct` and `+529 Referral`. The leading plus reads as "817 more than before", but the numbers are this period's visitor totals per channel. With the 7D or Today range it implies growth that never happened.

---

### ISSUE-007: Hero sentence: "than the yesterday", and "0 more" when nothing changed

| Field | Value |
|-------|-------|
| **Severity** | low |
| **Category** | content |
| **URL** | /site/flisk.sh?r=today, and any zoomed window |
| **Repro Video** | N/A |

**Description**

With the Today range the hero reads *"364 more daily visitors than the yesterday."* After zooming to a window with the same count it reads *"0 more daily visitors than the window before."*

![Today](screenshots/today.png)

---

### ISSUE-008: Hero chips and the Channels card go blank after you switch panel 0 to Sources and change the range

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | functional |
| **URL** | /site/flisk.sh |
| **Repro Video** | N/A |

**Description**

Found while re-testing. The hero's channel chips and the Channels dot-matrix card read channel data, but the dashboard only loads it while the first panel shows its Channels tab. Pick Sources there, then change the date range: the chips drop to just bounce and visit length, and the dot card shows "—" with no dots.

---

## Fix status

| Issue | Fix |
|-------|-----|
| 001 | Range, tabs, KPI tiles, interval, log tabs, Reset zoom and the install tabs are `role="button" tabindex="0"` with `aria-pressed`. Enter and Space press them, focus stays on the control after it redraws, and they have a visible focus ring. |
| 002 | Revoke asks "Revoke the key …? Agents that use it lose access at once. This cannot be undone." Cancel keeps the key. |
| 003 | The palette matches every word in any order (plus keywords per item) and shows "No match. Try pages, sources, install or keys." The sites page hint is now a question the palette answers ("how do I add a website?"). |
| 004 | `html,body{overflow-x:clip}` stops the sideways scroll (scrollWidth 375 at 375 px). The phone bar fits: Add website is dropped there, since the sites page has its own button. |
| 005 | Copy is a `<button>`. It says Copied only when the clipboard accepts the text. Otherwise it selects the text and says "Press Ctrl C". |
| 006 | Chips read "817 from Direct". |
| 007 | "than the 24 hours before" (the Today range is a rolling 24 hours), and "The same number of daily visitors as the …" when nothing changed. |
| 008 | Channels are always loaded, whatever tab the first panel shows. |

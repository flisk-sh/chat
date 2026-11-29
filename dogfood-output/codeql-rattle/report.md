# Dogfood Report: codeql-rattle (GitHub repo and Marketplace listing)

| Field | Value |
|-------|-------|
| **Date** | 2026-12-19 |
| **App URL** | https://github.com/flisk-sh/codeql-rattle |
| **Session** | codeql-rattle |
| **Scope** | Repo page, README and its links, releases, Actions tab, Marketplace listing, signed out |

## Summary

| Severity | Count |
|----------|-------|
| Critical | 0 |
| High | 0 |
| Medium | 3 |
| Low | 1 |
| **Total** | **4** |

What works: the repo page renders the README and rules table correctly; all 7 README links return 200; "View on Marketplace" opens a live listing at https://github.com/marketplace/actions/rattle-analyzer-for-code-scanning with the full README; every workflow that has run on main passed (CI, Self test, Flisk CI, GEL). No console problems were relevant (GitHub's own pages).

## Issues

### ISSUE-001: Latest release is titled with placeholder text

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | content |
| **URL** | https://github.com/flisk-sh/codeql-rattle/releases |
| **Repro Video** | N/A |

**Description**

The Latest release (tag `1.0.1`, the one published to the Marketplace) is titled "New release. https://github.com/flisk-sh/codeql-rattle/releases", and its body repeats that text. The title shows in the repo sidebar ("Releases (2)") and on the releases page, so the first thing a visitor reads about the current version is a pasted URL. Expected a title like `v0.1.0` and notes listing the six rules.

![Releases page](screenshots/issue-001.png)

---

### ISSUE-002: Release tags skip the Release workflow and disagree with the tool's version

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | functional |
| **URL** | https://github.com/flisk-sh/codeql-rattle/actions/workflows/release.yml |
| **Repro Video** | N/A |

**Description**

Both releases use tags without a `v` (`1.0.0`, `1.0.1`). The 🚀 Release workflow only runs on `v*` tags, and its page says "This workflow has no runs yet". So neither release got the tag-matches-`TOOL_VERSION` check or the test run the README's Releasing section promises. They now disagree: the Marketplace says 1.0.1, while the SARIF the action writes says `codeql-rattle` version `0.1.0`. Both tags also point at the same commit (`809fb29`), so 1.0.1 has the same code as 1.0.0, and neither contains the later GEL pin bump on main (`4eeeb52`).

![Release workflow with 0 runs](screenshots/issue-002.png)

---

### ISSUE-003: Marketplace install snippet uses a movable tag, against the README's own advice

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | ux |
| **URL** | https://github.com/marketplace/actions/rattle-analyzer-for-code-scanning |
| **Repro Video** | videos/issue-003-repro.webm |

**Description**

The listing's README says to pin the action "to a full commit SHA" and shows `flisk-sh/codeql-rattle@<full commit SHA>`, a placeholder a user has to fill in. The "Use latest version" dialog, the one-click path most users take, gives `uses: flisk-sh/codeql-rattle@1.0.1` instead. A tag can be moved to other code, and the org's GEL `pinned-actions` guard would block that line in a flisk-sh repo. The Marketplace builds the snippet itself, so the fix is in the README: show a real pinned line (`@<sha> # v0.1.0`) so users can copy it directly.

**Repro Steps**

1. Open the listing.
   ![Step 1](screenshots/issue-003-step-1.png)

2. Click "Use latest version". **Observe:** the snippet is `uses: flisk-sh/codeql-rattle@1.0.1`, not a SHA.
   ![Result](screenshots/issue-003-result.png)

---

### ISSUE-004: Repo does not link its Marketplace listing the way codeql-goose does

| Field | Value |
|-------|-------|
| **Severity** | low |
| **Category** | content |
| **URL** | https://github.com/flisk-sh/codeql-rattle |
| **Repro Video** | N/A |

**Description**

codeql-goose sets its About website to its Marketplace listing, and its README starts with "Published on the GitHub Marketplace: ...". codeql-rattle has neither: no website in About, and no Marketplace line in the README. The only route is GitHub's "View on Marketplace" banner, which shows only on the Code tab.

![Repo page](screenshots/initial.png)

---

## Fixes (2026-12-19)

- ISSUE-001: release 1.0.1 retitled `1.0.1`, notes say it is the same code as 1.0.0 and superseded by v1.0.2; 1.0.0 retitled `1.0.0`.
- ISSUE-002: [PR 2](https://github.com/flisk-sh/codeql-rattle/pull/2) bumps `TOOL_VERSION` to 1.0.2 and runs the Release workflow for tags without a `v` too. Tag `v1.0.2` ran it: version check and tests passed, release created as Latest.
- ISSUE-003: README shows how to get the SHA to pin and why not to use the Marketplace's tag line. The Marketplace builds that snippet itself, so it still offers a tag.
- ISSUE-004: About website set to the Marketplace listing; README links it at the top.
- Still manual: publish v1.0.2 to the Marketplace from its release page (Edit, tick "Publish this Action to the GitHub Marketplace").

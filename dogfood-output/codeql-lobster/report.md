# Dogfood Report: codeql-lobster (GitHub repo and Marketplace listing)

| Field | Value |
|-------|-------|
| **Date** | 2026-12-20 |
| **App URL** | https://github.com/flisk-sh/codeql-lobster, https://github.com/marketplace/actions/lobster-analyzer-for-code-scanning-unofficial |
| **Session** | df-lobster |
| **Scope** | Repo page, releases, Actions, Marketplace listing, and the released analyzer (v0.2.1) run as a user would |

## Summary

| Severity | Count |
|----------|-------|
| Critical | 0 |
| High | 1 |
| Medium | 2 |
| Low | 1 |
| **Total** | **4** |

What works: the listing renders, About links the listing, the README Marketplace link works, and every check on main passed after #36.

## Issues

### ISSUE-001: Two months of fixes are on main but not released, so Marketplace users run October's code

| Field | Value |
|-------|-------|
| **Severity** | high |
| **Category** | functional |
| **URL** | https://github.com/flisk-sh/codeql-lobster/compare/v0.2.1...main |
| **Repro Video** | N/A (command-line repro below) |

**Description**

The latest release is still v0.2.1 (2026-10-23), and main is 27 commits ahead of it. Those commits include the empty-scan warning (#10) and release fixes (#16, #17). The Marketplace's "Use latest version" gives `@v0.2.1`, so everyone who installs the action gets none of those fixes. Nothing cuts a release after a fix merges: it only happens when someone bumps `TOOL_VERSION` and pushes a tag by hand.

**Repro Steps**

1. Open the compare view: 27 commits on main since v0.2.1.
   ![Unreleased commits](screenshots/unreleased.png)
2. Run the released analyzer (`lobster_analyze.py` at v0.2.1) with `--root does-not-exist`: it prints "Scanned 0 file(s), 0 finding(s)", writes a SARIF file and **exits 0**. A mistyped root passes CI silently. main exits 2 with an error instead.

---

### ISSUE-002: The listing's README describes behaviour the released version does not have

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | content |
| **URL** | https://github.com/marketplace/actions/lobster-analyzer-for-code-scanning-unofficial |
| **Repro Video** | N/A |

**Description**

The listing shows the README from main, while the installed code is v0.2.1. That README says "If no files match `patterns`, the analyzer logs a warning", and v0.2.1 has no such warning (it has no "no files matched" text at all). A user who reads the listing and installs the action gets different behaviour from what it describes.

![Listing](screenshots/marketplace.png)

---

### ISSUE-003: The v0.2.1 release run is red on the Actions tab

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | ux |
| **URL** | https://github.com/flisk-sh/codeql-lobster/actions/workflows/release.yml |
| **Repro Video** | N/A |

**Description**

The only 🚀 Release run, for v0.2.1, failed with "HTTP 422: Validation Failed, Release.tag_name already exists": the release had already been created, and the release step of that time was not idempotent (fixed later on main). The release itself is fine, but the release workflow's newest run is the red one, so anyone checking whether releases work sees a failure. The next release run replaces it.

![Release runs](screenshots/release-runs.png)

---
### ISSUE-004: lobster's topics are thinner than goose's and rattle's

| Field | Value |
|-------|-------|
| **Severity** | low |
| **Category** | content |
| **URL** | https://github.com/flisk-sh/codeql-lobster |
| **Repro Video** | N/A |

**Description**

lobster has the topics `codeql, lobster, github, codeql-lobster, flisk`. goose and rattle also have `github-actions`, `code-quality` and `code-scanning-ready`, which are the topics people browse for actions, so lobster is harder to find than its siblings.

---

## Fixes (2026-12-20)

- ISSUE-001, 002: v0.2.2 released automatically and offered by the Marketplace listing. Releases now happen by themselves (flisk-sh/.github#56).
- ISSUE-003: the Release workflow was replaced; its newest run is green.
- ISSUE-004: topics github-actions, code-quality, code-scanning-ready added.

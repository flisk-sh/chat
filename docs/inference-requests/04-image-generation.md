# Image generation endpoint (FLUX.1 schnell) for chat's layout photos

Suggested labels: `needs-triage`, `enhancement`

## Problem

Chat draws the hero photo of a layout page with Workers AI directly (`env.AI.run('@cf/black-forest-labs/flux-1-schnell')` in `src/photo.js`). This is one of the five direct calls that must move to inference before chat can drop its `[ai]` binding (see `docs/adr/0003-inference-first-then-migrate.md`, row "Picture drawing"). Chat cannot migrate until inference serves this.

Today's behaviour, which inference must keep:

- Model: FLUX.1 schnell, about 4 seconds and about 55 of the account's 10,000 daily neurons per picture.
- Chat aborts after 25 seconds and then falls back to Pollinations, so a slow or failed draw never blocks a page.
- Chat caps photos at 6 per login per day and 40 per day for everybody. These move into inference's own limits.

## Endpoint shape chat needs

Exact path and auth are inference's call. Chat needs this:

- Request: `prompt` (string, up to 2000 characters, required) and `steps` (integer, 4 by default). Chat sends `steps: 4`.
- Response on success: JSON with `image` as a base64 string of a JPEG, at least 1000 characters long. Chat wraps it as `data:image/jpeg;base64,...`.
- A prompt longer than 2000 characters is rejected with 400. Chat already cuts it to 2000 before sending.
- Errors are JSON with a short message and no image. Use 429 for a cap, 503 or 504 for a model failure or timeout.
- The request identifies the login, so the per-login cap can be applied.

## Caps

- Per login: 6 pictures per UTC day. A seventh request returns 429 and does not run the model.
- For everybody: 40 pictures per UTC day. When this is reached, every login gets 429 and the model does not run.
- Both values are configurable in inference. Defaults match chat today.
- A draw that fails still uses its slot, as it does in chat today.

## Acceptance tests

1. A 2000-character prompt with `steps: 4` returns 200. `image` is at least 1000 base64 characters and decodes to bytes starting `FF D8 FF` (JPEG).
2. A prompt of 2001 characters returns 400. An empty or missing prompt returns 400.
3. The 7th request from one login on the same UTC day returns 429, and the model is not called (checked with a stub or a counter).
4. When the everybody cap of 40 is reached, a request from a new login returns 429 and the model is not called.
5. A model error or a 25-second timeout returns 503 or 504 with no `image`, and the login's count goes up by one.
6. The count resets at UTC midnight: a request just after midnight succeeds for a login at its cap the day before.
7. A successful draw completes in under 25 seconds at p95, measured over 20 calls on the staging account.
8. Chat's `src/photo.js` tests pass against this endpoint with no behaviour check removed.

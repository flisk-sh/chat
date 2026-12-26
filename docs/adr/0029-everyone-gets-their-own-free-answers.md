---
status: proposed
---
# Everyone gets their own free answers, and the backups last the day

## Context

On 2026-12-26 a guest was stopped "because someone else used chat". Three things in the code explain it:

- **A guest's 10 tasks a day were counted by network address.** Everybody at home, in an office or behind one phone company shared the same 10.
- **The free AI behind them is one small pot for all of Flisk.** Each of its parts has a limit for the day:

| Part | Limit a day | Who shares it |
| --- | --- | --- |
| Wolf (flisk-inference) | 1,900 neurons, about 5 answers with chat's full rules (an estimate) | every Flisk service |
| OpenRouter, free models | 50 requests, or 1,000 once 10 credits were ever bought | every key of the one account |
| Mistral on Workers AI | 1,300 neurons, about 4 to 8 answers (an estimate) | all of chat |

- **The backups emptied themselves.** OpenRouter counts a failed request too. A question on a busy evening asked six models one by one, and Wolf's own backups up to five more, three rounds long: about 20 requests. Two or three such questions used up the 50.

A lab question with three times in it also started a computer, for a sum the AI can do in its answer. That cost more calls, and a guest had to wait or sign in.

## Decision

1. **A guest's 10 are counted by their own cookie.** Nobody else's tasks count for them. A signed-in person has 20, as before.
2. **One network has a ceiling of 30 tasks a day**, so that throwing the cookie away does not give answers without end. The message names the network, not the person.
3. **The first 3 answers of a person, tasks and voice together, may use everything that is left. Later ones use a daily pot only while less than half of it is gone.** This holds for Wolf (by a guess, as its answers do not say what they cost), OpenRouter and Workers AI. One heavy user can't empty the day for people who come later.
4. **The order of the backups stays**: Wolf, OpenRouter's free models, Mistral on Workers AI, Vercel when it is on, Pollinations. [fallbacks.json](../fallbacks.json) has the details.
5. **One request to OpenRouter names three models**, and OpenRouter goes down the list itself. At most two requests are made for an answer. Chat asks OpenRouter how many free requests are left, and skips it when there are none.
6. **Wolf rests for 3 minutes after its own backups were busy**, so the next round does not ask them all again.
7. **A plain question goes to every model without the rules for building things.** That is less than half of the text, so the pots last longer.
8. **Small sums are done in the answer.** The first try to start a computer for them is sent back. A second one starts it.

### What the person sees when it is empty

| What happened | Message |
| --- | --- |
| Their own 10 (or 20) are used | "That's your 10 free tasks for today" |
| The network reached 30 | "This network has used its free tasks for today" |
| The rest of the day is kept for others, and no model is only busy for a moment | "You've had your share of today's free AI, and the rest is kept for others" |
| Wolf and Workers AI are both used up | "Today's free AI is nearly used up, so it may stay busy until tomorrow" |
| The models are only busy | "The free AI is busy right now. Try again in a minute" |

Each of these offers to go on with the person's own free OpenRouter account. A task that got no answer is given back.

## Consequences

- 10 answers for everyone is a limit, not a promise. The pots together hold some tens of answers a day. With many visitors some will still read "kept for others". Only more capacity changes that, see below.
- Somebody who clears cookies counts as new until the network reaches 30.
- A school or an office with more than three busy guests can reach the ceiling. Signing in helps there.
- A sum with bigger numbers can be wrong without a computer. The AI is told to check each one, and can still ask for a computer.

## More capacity

| Option | What it gives | State |
| --- | --- | --- |
| Buy 10 credits once on the OpenRouter account | 1,000 free-model requests a day instead of 50 | Best value. It costs money, so Albert decides |
| People sign in with their own OpenRouter account | Each brings their own 50 | Works today, and is offered in every message above |
| A cheaper model on Workers AI, such as Gemma 4 26B | About three times as many answers as Mistral, by the price list | Not tested yet: compare its answers first |
| Other free providers (Groq, Cerebras, NVIDIA) | About 1,000 requests a day or more each, by OpenRouter's comparison of April 2026 | Each needs an account and a look at its terms |

OpenRouter's [terms](https://openrouter.ai/terms) allow its service inside a product for the product's own customers (section 5.1), which is how chat uses it. They do not allow selling it on as a bare API.

## Considered options

- **Several OpenRouter accounts, under made-up people.** Rejected: section 7 of the terms forbids false identities and several accounts to get around limits, and [more keys do not raise the limit](https://openrouter.ai/docs/api_reference/limits). The one account would be at risk.
- **Count guests by cookie only.** Rejected: a script without cookies would empty the day for everybody.
- **Give each person a fixed part of the pot.** Rejected: with about 50 requests and an unknown number of people, a fixed part is either nothing or not kept.
- **`openrouter/free`, which picks a model itself.** Rejected: it picks one at random, and the docs name no next one when that is busy.

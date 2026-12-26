---
status: accepted
---
# Connect the AI you already have

Asked for by the owner on 2026-12-26: "you should show the code and say connect your subscription or how to connect. It's very hard. Even in chat they cannot easily add a subscription."

## In short

- **Chat gets one window, "Connect your AI", with one button for each account a person may have.** It opens where the free answers end.
- **A ChatGPT or Claude subscription can't be used on our website today.** OpenAI opens its sign-in only to open-source apps that run on the person's own computer, and to chosen partners. Anthropic does not allow it for other apps. The window says so in one sentence, with what works instead.
- **Flisk Code can offer "Continue with ChatGPT"**, because it is open source and runs on the person's computer.

## Context

What a person meets today when the 10 free answers are gone:

| Way | Steps today | What is wrong |
| --- | --- | --- |
| Log in with OpenRouter | One press and one yes | **It was broken.** The key was saved, and the limited free AI stayed chosen. The fix is #1211 |
| Claude or OpenAI key | Open a list of models, pick one, open another site, make a key, add money there, copy, paste | Seven steps. Nothing says that a key is not the subscription they already pay for |
| ChatGPT or Claude subscription | None | Chat never says that it is not possible, so people search for it |

The choice of the AI is also forgotten when the tab closes. The next day the limited free AI is chosen again.

### What each company allows

Read on 2026-12-26. The terms change, so read them again before each step is built.

| Account | On our website (chat) | In an app on the person's computer (Flisk Code) |
| --- | --- | --- |
| **OpenRouter**, free | Yes: [a sign-in made for apps](https://openrouter.ai/docs/guides/overview/auth/oauth). [50 requests a day to free models, or 1,000 after buying 10 credits](https://openrouter.ai/docs/api_reference/limits) | Yes, the same |
| **ChatGPT Plus or Pro** | Not yet. A paid or remotely hosted app has to [ask OpenAI first](https://developers.openai.com/siwc/token-sharing-open-source) | Yes: [for open-source and locally hosted apps](https://developers.openai.com/siwc/token-sharing-open-source/sign-in), with no key and no approval step in the guide |
| **Claude Pro or Max** | No. [Anthropic does not permit](https://code.claude.com/docs/en/legal-and-compliance) other developers to offer the Claude.ai login, or to send requests through a person's plan | Only by running the person's own unchanged Claude Code, where they sign in themselves. Flisk Code has this, switched off by default (its ADR-125, which leaves a question on the terms open) |
| **Google AI Pro** | No. [Google calls](https://geminicli.com/docs/resources/faq/) using the Gemini CLI login in other software a violation, and may close the account | No, for the same reason |
| **GitHub Copilot** | [GitHub describes a sign-in](https://docs.github.com/en/copilot/how-tos/copilot-sdk/set-up-copilot-sdk/github-oauth) for apps built on its Copilot SDK. Not tried: whether the SDK runs in our Worker | The same, not tried |
| **An API key** (Claude, OpenAI) | Yes. It is paid apart from the subscription | Yes |

## Decision

1. **One window, "Connect your AI".** It opens from the card "Daily limit reached", from the + menu and from Settings. Each row has a name, what it costs, and one button:

   | Row | It says | Button |
   | --- | --- | --- |
   | OpenRouter | Free account, 50 free requests a day | Connect |
   | ChatGPT Plus or Pro | Works in Flisk Code, on your computer. OpenAI does not open it to websites like this one yet | Open Flisk Code |
   | Claude Pro or Max | Anthropic does not allow this subscription in other apps. Use OpenRouter or an API key here | none |
   | I have an API key | You pay the company for each use. This is not your subscription | Paste a key |

   The ChatGPT row comes only when step 4 is live. The long list of models moves behind "Choose another model".
2. **After "Connect" the person's account answers**, on a free model. The waiting task is in the box with its files, and one press on Send goes on. It is not sent by itself: homework photos, a chosen mail and an older chat are not kept across a login. A paid model is used only after the person picks it.
3. **Chat remembers the connected account** in this browser until the person disconnects it. "Disconnect" is in the same window and in Settings.
4. **Flisk Code gets "Continue with ChatGPT"**, with its own ADR there. The browser opens, the person says yes, and the app continues. The tokens stay in the app's protected folder on that computer. The person sets a limit for the app at OpenAI.
5. **Flisk asks OpenAI for access for chat**, with its [interest form](https://openai.com/form/sign-in-with-chatgpt-interest/). The owner sends it, because it speaks for the company.
6. **"Show the code" is for the case where the browser can't come back by itself.** A redirect is shorter than typing a code, so it stays the first way. When a sign-in shows a code, the page shows it large, with "Copy" beside it.
7. **Chat never asks for** a password, a session cookie, or a token copied out of another app.

## Order of work

ICE is impact × confidence × ease, each from 1 to 10. The numbers are estimates by Claude. Only step 1 has a test behind it, so no other confidence is above 6. The owner accepted steps 1 to 4 on 2026-12-26.

| | Step | I | C | E | ICE | Needs from the owner |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | The login with OpenRouter really switches the AI ([a browser test](https://github.com/flisk-sh/chat/pull/1211) fails before the fix and passes after it) | 9 | 10 | 9 | **810** | Accepted |
| 2 | Chat remembers the connected account | 7 | 6 | 9 | **378** | Accepted |
| 3 | The window "Connect your AI", in every language | 8 | 6 | 6 | **288** | Accepted |
| 4 | "Continue with ChatGPT" in Flisk Code | 9 | 6 | 5 | **270** | Accepted; an ADR in flisk-sh/code follows |
| 5 | Ask OpenAI for access for chat | 9 | 3 | 9 | **243** | Sending the form |
| 6 | GitHub Copilot in chat | 4 | 3 | 3 | **36** | Nothing now: not planned |

Step 3 is done when 5 people who never saw chat each get from "Daily limit reached" to an answer in at most 3 presses in chat and one yes at OpenRouter, and none of them sees a key.

## Considered options

- **Use a ChatGPT or Claude subscription in chat anyway**, with the login of Codex or Claude Code. Rejected: it breaks the terms, and the person's own account is the one that can be closed.
- **Ask people to paste a session cookie or token.** Rejected: it gives us their whole account.
- **Only better help texts beside today's list of models.** Rejected: the person has to understand models and keys before the first press.
- **Buy capacity instead.** Not instead, but as well: see "More capacity" in ADR 0029.

## Consequences

- Most people will get an OpenRouter account, not their subscription. That is less than they hoped for, and the window says why.
- A free OpenRouter account ends too, at 50 requests a day. One question can take more than one request.
- A remembered account means that a shared computer keeps it. "Disconnect" has to be easy to find.
- OpenAI's sign-in is new, from September 2026, and its guide lists limits of the preview. Step 4 starts with one test against a real Plus account.

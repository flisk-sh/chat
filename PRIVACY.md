# Privacy

This page says what chat.flisk.si stores, for how long, and who receives what you type. It is written by hand from what the code does, and a test fails if a table in the database is missing from it. It is not legal advice and not a claim that any law is met. Who runs Flisk, and what the privacy laws let you ask for, is on [flisk.si](https://flisk.si).

## Talking to an AI

You are talking to an AI, not a person. Its answers can be wrong, so check what matters. Pictures, videos and spoken answers that chat makes are made by an AI. A picture or video carries a machine-readable mark saying so (see "Marks on what an AI made").

## What is stored on your device

Nothing is stored on your device when you only open the page. The first thing that is stored is made by something you do:

- `__Host-chat_sess`: a guest's session. You get it when you send your first task or press a button that needs it (90 days, a random id that looks like `anon-` and 16 characters, no name). Signing in removes it.
- `__Host-flisk_chat`: your session when you sign in with GitHub, for 7 days. It holds your GitHub login and account number and when you signed in. Both sessions are kept only in this browser and are not readable by scripts.
- `chat_sess`: the guest session's old name. It is only read, never set again.
- `chat_theme`: the look you picked on the classic page (365 days). Set only when you pick one.
- `flisk_lang`: the language you picked in a language menu, two letters (365 days). Set only when you pick one, and read by all flisk.si sites.
- `__Host-flisk_chat_state`, `__Host-chat_state`, `__Host-chat_next`, `__Host-chat_linear`: set while you sign in or connect a service, kept 10 minutes.
- Browser storage, written when you use the feature: your chats (`chat_history_v1`, kept in this browser), your look (`chat_scheme`), a language picked before December 27, 2026 (`chat_lang`), the AI you chose, the first account that was used here (`chat_owner`), and in a tab the task you were typing when you went to sign in. An AI key you paste is kept in this browser, encrypted, in IndexedDB (`chat_vault`). When you switch to another account, its chats and keys are kept apart from those of the first one, under names that end in `@` and the GitHub account number. "Delete my data" does not clear browser storage: clear this site's data in your browser for that.

## What is stored on our servers

All of it is in one database at Cloudflare. A person's rows are deleted by the button "Delete my data" in Settings, Profile, which works for a guest too. Without the button, each table has an end date, or a reason to keep it:

- `sites`: the pages a task made, as HTML. 7 days. A page you press "Keep" on stays: a guest's for 90 days, a signed-in person's until they stop keeping it (and 7 days after).
- `kept_sites`: which pages are kept, and until when. Ends with the page, as above.
- `videos`: a video a task made. 7 days, and only the newest 5 per person.
- `drawings`: the files of a house drawing a task made (plan, views, IFC model, FreeCAD project, reports). 7 days, and only the newest 3 sets per person. Anyone who has a link can open that file until then.
- `images`: a picture a task drew, with the first 300 characters of the request that drew it. 30 days, newest 50 per person.
- `site_photos`: how many photos a person had drawn per day. 90 days.
- `pods`: the computers chat started for you. Deleted when the task ends, a shared app's computer after 7 days, and anything left over after 2 hours.
- `run_done`: a mark that one computer's test result was taken. 14 days.
- `task_runs`: one row per task for finding what went wrong: the first 300 characters of the task, the first 400 of the answer, which AI answered, counts and the time. It has no login: only "guest" or "signed in". 90 days. This is the only place text you typed is kept, apart from your own pages and pictures.
- `review_runs`: one row per pull request review you asked for: the repository, the pull request number, who asked, how it ended. 90 days.
- `user_days`: which signed-in login used chat on which day, to count people who come back. No text. 90 days.
- `limits`: the free allowance you used today, and two numbers for all of chat: how much of its free Workers AI share is used, and a guess for the free AI that answers first. 2 days. A guest's free tasks are counted against their random session id, and a guest's everything else, and all tasks of one network together, against a hash of the network address, not the address. After you delete your data on account.flisk.si, the number of your GitHub account stays here for up to 2 days, because chat allows only a few deletions an hour.
- `github_tokens`: your GitHub token from signing in (permission `public_repo`), sealed with a server secret, so a task's computer can open pull requests as you. Replaced at every sign-in, deleted at sign-out, and after 30 days at the latest.
- `ai_settings`: the AI you picked for pull request reviews, and its key, sealed with a server secret. Until you delete it in Settings, or after a year without saving it again.
- `linear_tokens`: your Linear key, sealed. Deleted at sign-out, and after a year without saving it again.
- `connector_grants`: sealed grants from an older way to connect a service. Nothing new is saved here. Deleted at sign-out, and a year after they were last saved.
- `people`: your GitHub login and the number of your GitHub account, so that when a name passes to someone else, they cannot open what you saved. Kept until you press "Delete my data", which deletes it last.
- `auto_repos`: repositories where you switched on "auto" reviews, with your login. Until you switch them off, or after a year.

No sale of data, no advertising, no profile of you is made from any of these.

## A mail address for one chat

A signed-in person can ask for a mail address that belongs to one chat.

- The address and the mails that come to it are kept by connectors.flisk.si, not in chat's database: sender, subject, time and the plain text. Pictures and attachments are not kept. At most 50 mails.
- They are deleted 7 days after you press "I am done", at once when you press "Delete now", and 30 days after you got the address at the latest. Deleting the chat in your browser does not delete them earlier.
- No AI reads a mail until you press "Use this mail" and send a message. Then that one mail goes to the AI that answers, together with your message. The answer stays in this browser with the rest of the chat.
- Chat's server writes nothing of a mail, and nothing of a message that carries one, to its database or to its reports of problems.
- Anyone who knows the address can send to it. Do not use it for an account you want to keep: after it is deleted you can no longer get a mail there.

## The code of your project

When you ask about the code of a project in Platform, Chat reads the list of files and the files it needs from the GitHub repository of that project. It reads and changes only repositories you chose at GitHub, public or private.

- **Who gets it:** the AI that answers you, the same one that answers your other messages. It gets your message, up to 6 earlier messages of the same chat, the names of files and the text of the files it reads.
- **What Chat keeps:** no copy of your files on its server. The answer stays in your chat, like every answer.
- **What connectors.flisk.si keeps:** your GitHub sign-in, encrypted, for 30 days at most. The new text of a change, until you save it, refuse it, or about 75 minutes have passed. One line about each change: repository, branch, title, file names and time.
- **Nothing is saved to GitHub before you press "Save to GitHub".** After that the change is on GitHub under your name, and deleting your data at Flisk does not remove it there.
- **Signing out of Chat** ends the GitHub connection for Chat. If an outside agent that you connected also reads GitHub, it goes on until you disconnect it on account.flisk.si.

## Who receives what you type

- The AI that answers. A task goes to our gateway, inference.flisk.si, which sends it to the model it picked: Cloudflare Workers AI, OpenRouter and other model providers it lists. If you use your own key (Claude, OpenAI, OpenRouter, MartLLM), the task goes to that provider with your key, by way of Flisk Inference. MartLLM does not run models itself: independent sellers serve each task and may be able to read it. Neither chat nor Inference writes the key down. An AI login that you start in the page answers inside your browser and never reaches chat's server. Photos of homework go the same way as the task: on the free AI, through Flisk Inference to a model at OpenRouter or Cloudflare Workers AI that can see pictures.
- Counting what you used: with a free answer, inference.flisk.si also gets your GitHub number when you are signed in. It passes the number, the model and how many tokens the answer used to usage.flisk.si, never your words. You see it on [platform.flisk.si/usage](https://platform.flisk.si/usage), and can download or delete it on [account.flisk.si](https://account.flisk.si/your-data). It is kept for 13 months. A guest has no number.
- A computer, when a task needs one: fleet.flisk.si, and the computer provider it starts (for example Daytona or E2B). It sees the commands and files of that task.
- Search and facts, when a question needs them: search.flisk.si (search words, which it passes on to sources such as Wikipedia, GitHub, arXiv, DuckDuckGo and, through our own SearXNG, other web search engines), Wikipedia, Open-Meteo (a place name), and for a signed-in person connectors.flisk.si for weather, maps, search, GitHub, Linear and the rest.
- Pictures: Cloudflare Workers AI (FLUX), asked through Flisk Inference, and, when it cannot draw, image.pollinations.ai. The text that describes the picture goes there.
- Reading a picture (alt text, text from a photo): it goes to Flisk Inference, where a model on Cloudflare Workers AI reads it. It is not kept there.
- Voice: what you say goes to Flisk Inference (inference.flisk.si), where Cloudflare Workers AI turns it into text. It is not kept there. What is read aloud goes to a speech service (Microsoft's, through the voice library chat uses).
- Sign-in: login.flisk.si and GitHub. Chat also asks GitHub's public API for the account number and age behind a login name it already stores.
- Counting visits: the page loads a counter from flisk.sh and sends page views to analytics.flisk.si. It also counts, by a fixed name and never with your words, that the card about Flisk Code was shown and which of its buttons was pressed.
- Flisk Code: when a task is too big for chat, a card offers to take it along. "Open in Flisk Code" hands the text to the app on your own computer and "Copy the task" puts it on your clipboard. The text does not go through a Flisk server, and you can read and change it first.
- Fonts: the typeface, Flisk Sans, loads from GitHub (raw.githubusercontent.com, with its stylesheet from flisk.si), so GitHub receives your IP address. The code font, JetBrains Mono, loads the same way. The Flisk bar loads its fonts from flisk.si.
- Discord: when a task fails or comes out weak, a private channel gets a line with the reason (a short label), counts, and a run number. Never the task, the answer or any of your words. Whoever has admin access can look the run up by its number in the 90 days of `task_runs`.
- Problems are reported to traces.flisk.si as a short label with no prompt, answer or name. If a script of Chat's page fails in your browser, traces.flisk.si also gets the type of the error, the script and line and the first part of the page's address, never words of the error message or what you typed; it is deleted after 14 days.
- Cloudflare hosts the site and sees every request.

## Marks on what an AI made

Pictures (JPEG and PNG) and videos (MP4) that a task makes carry the IPTC marker `trainedAlgorithmicMedia` inside the file. It is plain metadata: a screenshot or a re-save drops it, and WebP pictures do not carry it. Spoken answers are only labelled in the response header `x-ai-generated`. This is not C2PA and is not signed.

## Your data

On [account.flisk.si](https://account.flisk.si/your-data) you can download what chat stores under your login, or delete it. That deletion first stops your computers, and ends chat's access at GitHub and Linear.

Press "Delete my data" in Settings, Profile to delete everything above that is stored under your login, and to sign out. For anything else, or if the button does not work, open an issue at https://github.com/flisk-sh/chat/issues without writing private details there.

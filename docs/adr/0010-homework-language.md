---
status: accepted
---
# Homework is answered in the person's language

## Context

The first version wrote in the language of the pages. The people this is for write Ukrainian and copy the answer into a Ukrainian notebook. A page can be in another language: a foreign textbook, or an English lesson with Ukrainian instructions. Chat's general rule (`resolveLang`) is no help for short messages: "заповни таблицю 1" has none of the letters і, ї, є, ґ, and on an English page it is read as Russian.

## Decision

The language is the first of these that gives one:

1. The words the person wrote now.
2. The words they wrote earlier in this chat.
3. The language of the page they use, when it is not English.
4. The language of the photographed pages.

- **English is not taken as a wish.** It is the language the page starts in, and "solve these" is easy to type. Such a person gets the language of the pages, which is the language of their notebook.
- **An apostrophe inside a word** (розв'яжи, п'ять) is a sign of Ukrainian, like і, ї, є and ґ.
- **Cyrillic with no clear sign is never guessed.** The next rule decides.
- **One exception: a page from a lesson of a foreign language.** The answers stay in the language that is learned. Every explanation is in the person's language.
- Everything chat itself shows for homework (buttons, errors, notes) is in the dictionaries of every page language.

## Considered options

- **Always Ukrainian.** Rejected: chat has eleven page languages.
- **Always the language of the pages.** Rejected: an English physics textbook would be answered in English to someone who wrote in Ukrainian.
- **A language menu for homework.** Rejected: one more choice for something the message already shows.

## Consequences

- A person who really wants English for Ukrainian pages has to say it: "answer in English".
- The task set ([0012](0012-homework-quality-mark.md)) checks the language of every answer, and has an English lesson for the exception.

# Prompts for Claude Code

Use one message per group. Start a new session for each, so it reads the kit fresh.

## First message (group L0 and L1)

> We are replacing Dredda's database. Read `CLAUDE.md`, `docs/ARCHITECTURE.md`, then `docs/build-kit/ledger/LEDGER-BUILD-KIT.md` and `schema.ts` beside it. This kit replaces `MONEY-BUILD-KIT.md`, even where `CLAUDE.md` still points to the old one.
>
> Do groups L0 and L1 only. Work on the branch `build/ledger`. Commit after each part.
>
> This repository is public. Never commit anything from `Audit/private/`, and never put real figures or people's names in code, tests, commit messages or docs. Do not write to the live database, and do not deploy.
>
> Decide small things yourself and note them in `docs/PORTING.md`. Stop and ask only if something would change stored data or money figures and the kit does not cover it.
>
> When you finish, tell me in plain words: what works now, what you decided that the kit left open, and the results of typecheck, lint, tests and build.

## Every group after that

> Continue the ledger build on `build/ledger`. Read `CLAUDE.md`, `docs/build-kit/ledger/LEDGER-BUILD-KIT.md` and the last sections of `docs/PORTING.md`. First check that the group before is really finished: run typecheck, lint and tests.
>
> Do group **[L2]** only, then stop.
>
> The same rules apply: nothing private in the repository, nothing written to the live database, no deploying.
>
> When you finish, tell me what works now, what I should open and check, what you decided, and the test results.

## Add this for some groups

- **L3:** "Run the conversion on the backup in `Audit/private/` with my answers. Show me every difference in one plain line, then wait for me."
- **L4 to L7:** "Use the converted backup on the emulator and open every page you changed, at phone and laptop width."
- **L8:** "Rehearse on the emulator only. Give me the report and the steps for the day. I will deploy."
- **L9:** "Only **[baskets inside baskets]**. Show me the design before you build it."

## If it goes wrong

> Stop. Do not change any more code. Tell me what you expected, what happened, and which part of the kit it is about. Give me two ways forward and say which you would choose.

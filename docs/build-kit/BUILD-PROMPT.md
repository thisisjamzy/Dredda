# Build prompt: the money ledger and income tracking

Hand this to Claude Code as one message, one group of `MONEY-BUILD-KIT.md` at a time (M1, then M2, and so on). Each group ends green and is reviewed by James before the next.

---

You are rebuilding Dredda's money side. Work in this repository.

Read first, in this order, and write no code until you have:

- `CLAUDE.md`, then `docs/ARCHITECTURE.md`.
- `Audit/Dreda money logic brief.pdf`: where the money logic is going.
- `docs/build-kit/MONEY-BUILD-KIT.md`: the rules for this job and every decision already taken (section 2). Where it differs from the brief, the kit wins.
- `node_modules/next/dist/docs/` for anything about routing or route handlers: this Next.js differs from what you know.

## The group you are doing

[Name one group, for example "Group M1. Fix and protect".]

## How to work

- Build the parts of the group in order. After each part, run `npm run typecheck`, `npm run lint` and `npm test`, then commit with a plain message naming the part.
- Every change to stored data is a migration in `scripts/migrations/`, safe to run twice, recorded in `users/{uid}/migrations/`.
- From M3 onwards, run the balance audit on the test-drive account after the group. Do not start the next group while a wallet disagrees.
- Decide and proceed within the group. Where the code cannot do what the kit says, take the fallback, note it in `docs/PORTING.md` and carry on.
- No TODOs, no commented-out code, no feature flags. UK English, no em dashes anywhere.

## Done means

Section 10 of the kit, for the parts in this group.

## Report back

One summary: what changed per part, each migration and the counts it changed, anything you decided that the kit left open, and the commands you ran with their results.

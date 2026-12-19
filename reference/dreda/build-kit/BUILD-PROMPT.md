# Build prompt: Time redesign (v1.0)

Hand this to the coding agent as one message, one step of `BUILD-KIT.md` §8 at a time. Each step ends green and is reviewed by the owner before the next.

---

You are applying the Time module redesign to the Dreda app. Work in `Kraig/app`.

Read first, in this order, and write no code until you have:

- `Design-System/BUILD-KIT.md`: the rules for this job. It overrides your instincts.
- `Kraig/docs/UI-PLATFORM-RULES.md` and `Kraig/docs/ARCHITECTURE-RESPONSIVE.md`: the platform rules. They override the design wherever they disagree.
- `app/AGENTS.md`: this Next.js version differs from what you know; read its docs before writing routing code.
- `Design-System/HANDOFF.md` section 21: the data behind People, folders and Library.
- `Design/Figcraft/Dreda/Dreda v1.0.figcraft`, Time page: one labelled section per flow, the web frame on the left and the phone frames to its right. Frame ids are in BUILD-KIT §6.

## The step you are doing

[Name one step from BUILD-KIT §8, for example "Step 2: navigation".]

## The nature of this work

A restructure of a working module. Screens keep their logic hooks and view models. You change navigation, composition, copy and, where BUILD-KIT §4 allows it, add one of the few new pieces. You do not change the data model unless the owner has approved that item in BUILD-KIT §7; until then, build the UI against local state in the screen's hook, as `logic/schedulingLinks` already does.

Pull existing widgets in. Grep `src/widgets`, `src/phone/widgets` and `src/shared` before creating anything. The app has no central Button component and does not want one.

## How to work

Decide and proceed within the step. Where the design and the platform rules disagree, follow the rules and note it. Where the design shows something the data cannot support, build what the data supports and note it. Where a detail is open, match the nearest existing screen.

No TODOs, no commented-out code, no feature flags.

## Done means

BUILD-KIT §9, for the screens in this step.

## Report back

One summary: what changed per screen, anything you decided that the brief left open, anything the data could not support, and the commands you ran with their results.

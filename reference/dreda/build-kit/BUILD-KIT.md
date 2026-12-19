# Dreda build kit: Time redesign (v1.0)

17 November 2026. How the Time screens in `Design/Figcraft/Dreda/Dreda v1.0.figcraft` get into `Kraig/app`.

This replaces the 14 November kit (now in `Design-System/archive/`). That kit's facelift is merged (`ebfe796`), so the app already wears the Dreda palette, fonts and one-row toolbars. This kit is about the Time module only. Money screens do not change.

Read this before writing any code. `BUILD-PROMPT.md` is the message to hand the coding agent.

---

## 1. What this is

A restructure of the Time module on top of a working app. Most screens already exist with a logic hook, a view model and Firestore behind them. The work, from most to least:

1. **Navigation.** A new sidebar tree on web; a new floating tab bar on phone where the profile tab opens the screen switcher.
2. **Composition.** Existing widgets arranged as the v1.0 frames show, with v1.0 copy.
3. **New screens and states.** Planning settings, Area and Folder pages with notes, a Folders list, the People summary, the booking request, the public booking pages.
4. **Data additions.** Listed in §7. None of them is built until the owner signs it off.

### Pull the elements in, do not write them again

The same rule as the last kit. The app's widgets in `src/widgets` are what the designs were drawn against. Before creating any component, grep `src/widgets`, `src/phone/widgets` and `src/shared` for it. §4 maps every design component to the code that implements it and lists the only new pieces allowed.

---

## 2. What must not change

From `Kraig/docs/UI-PLATFORM-RULES.md` and `ARCHITECTURE-RESPONSIVE.md`. They override the design file.

- One logic hook per screen in `src/logic`, shared by the phone view (`src/phone`) and the web view (`src/screens`), picked by `DeviceSplit` in `src/routes`. No logic in views.
- Phone files are frozen by `app/phone-line.lock.json`. The phone changes in this kit are asked for: run `npm run phone:approve` once at the end and say so.
- Nothing web-only under 768 px: Sidebar, TopBar, PropertiesGrid, DatabaseToolbar, SidePeek, MasonryGrid, Notion tables, breadcrumbs.
- Client-side architecture: `runTransaction`, data under `users/{uid}`, no Cloud Functions. (See §7.8: the booking confirmation email collides with this rule and needs the owner's call.)
- UK English. No long dashes, no emoji.
- `FirestoreSection` stays the storage name. The UI says **Folder** everywhere a person can read it. Collection `sections`, field `sectionId`/`bucketId`, default `default-{areaId}` all stay.

---

## 3. Layer one: tokens

The app's `--sg-*` block in `styles/base/globals.css` (mirrored in `styles/tokens/styleGuide.ts`) already matches the v1.0 palette: purple `#553199`, lime `#d3fc72`, neutrals, `#c62828`, Bricolage Grotesque and Figtree. Do not churn it.

Add these, in both files, and keep `test/styleGuide.test.ts` passing:

| New app variable | Value from `Design/Figcraft/Dreda/build-kit/dreda-tokens.css` | Used for |
| --- | --- | --- |
| `--label-<hue>-bg`, `-fg`, `-border`, `-solid` for purple, blue, teal, green, lime, amber, orange, rose, grey | `--color-label-<hue>-*` (Light) | Project and area colour, tags, calendar blocks, type pills, avatars, tinted cards |
| `--color-tonal`, `--color-on-tonal` | `--action-tonal`, `--action-on-tonal` | Tonal buttons (Plan my day, Nudge all) |
| `--nav-bar-bg`, `--nav-tab-bg` | neutral 900, neutral 700 | Phone tab bar (§5.2) |

Project colour: `FirestoreProject.color` stays a stored hex from `PROJECT_COLORS`. Add a lookup in `viewmodels/projects.ts` from each swatch to its nearest label hue, and render every project-coloured surface (chip, block, bar, dot) from the hue's `bg`, `fg`, `solid`. Never put the raw swatch behind text.

Colour rules on every screen: tinted backgrounds with same-hue text (4.5:1 or better). Overdue is red text and a red dot, never a red block. Lime means now (now marker, current block). Purple is the one primary action.

Radii already match (cards 20, rows and inputs 12, buttons pill). Leave equivalent values alone.

---

## 4. Layer two: components

| In v1.0 (Components page id) | In the app | Action |
| --- | --- | --- |
| Button 471: Primary, Secondary, Tonal, Accent, Ghost, Destructive | `<button>` with the screen's module class (`CardForm.module.css`, `FormFrame`) | Add a `.tonal` class beside `.primary` and `.secondary`. No Button component |
| Icon button 55806 | existing `.iconButton` classes | Token values only |
| Badge 1659, Chip/Tag 52348 | chips in `widgets/Database`, `widgets/TaskDb` | Read colours from the label set |
| View bar 61818 | `widgets/Database/TypeTabs` + `ViewMenus` | One row: tabs left; Filter, Sort, Search, View settings right |
| Panel/Filter 61867, Panel/View settings 62016 | `widgets/Database/ViewMenus` | One Filter panel with rules, sort and group; card fields and compact in View settings. No rows of dropdowns |
| Tasks table (in 53712) | `widgets/Database/TableView` via `widgets/TaskDb` | Columns: task, project, type, time block, due, done at, status. Names wrap, times stay on one line |
| Task row 52411, Task card 52501 | `widgets/TaskCheckRow`, `widgets/TaskDb` | Add the type pill and the time block |
| Calendar day, week, month, Now marker, Task tray | `widgets/TimeCalendar`, `widgets/Planner` | Colour bar on the block's top edge, tinted body |
| Board, Timeline | `widgets/Database/BoardView`, `widgets/ProjectTimeline` | Token values and copy |
| Project card | `widgets/ProjectCard` | Overdue and blocked counts as small badges |
| Sheet 53388, 53525 | `widgets/Modal` (sheet mode) | Grabber, 24 top radius, scrim at 40 percent of neutral 900 |
| Confirm | `widgets/ConfirmDialog` | Token values only |
| Toggle 61814/61816 | `formFrameStyles.switch` | Token values only |
| Select, inputs, textarea | `widgets/FormFrame`, `widgets/CardForm`, `widgets/EntityPicker` | Stacked label above |
| Stat card 57436 | `widgets/Dashboard` tiles | Token values only |
| Avatars | Notionist assets keyed by `avatarId` (People widgets) | Local assets, never fetched |
| Phone tab bar 67410 | `src/phone/widgets/ProjectsBottomNav` | Restyle per §5.2 |
| Screen switcher (Profile 68608) | `widgets/AppShell/MoreSheet` | Restyle and reorder per §5.2 |

**Allowed new pieces, and only these:**

1. `widgets/TaskDb/TypePill`: icon and label on the type's hue. Used in task rows, the table, the tray and Planning settings.
2. `widgets/SchedulingLinks/BookingRequest`: the booked-event detail (popover on web, sheet on phone) with Decline, New time, Confirm.
3. `screens/PublicBooking` and `phone/screens/PublicBooking`: the booker's three steps, on a route outside `(mobile)` with no app chrome and no sign-in.
4. `screens/PlanningSettings` and its phone view, as a section of `/settings/[section]`.

Anything else: use what exists.

---

## 5. Navigation

### 5.1 Web sidebar (`shared/config/pageTree.ts`, Time)

| Group | Page | Route |
| --- | --- | --- |
| Plan | Home (the Time dashboard) | `/projects/insights` |
| Plan | Today | `/projects` |
| Plan | Calendar | `/projects/calendar` |
| Plan | Scheduling | `/projects/calendar/links` |
| Plan | Tasks (badge: overdue count) | `/tasks` |
| Organise | Areas | `/areas` |
| Organise | Folders | `/sections` (add the list route; today only `/sections/[section]` exists) |
| Organise | Projects | `/projects/all` |
| Organise | People | `/people` |
| Organise | Library | `/library` |
| Review | Insights | `/projects/analytics` |

The drawer never lists individual projects. Work (`/work`) stops being a destination; its route keeps working and its tree view lives on Areas. Planning settings is reached from Settings.

### 5.2 Phone tab bar (`src/phone/widgets/ProjectsBottomNav`)

- Floating: 16 px from the sides, 12 above, `--bottom-bar-pad` below. Fully rounded, `--nav-bar-bg`, 8 px padding, items spaced between.
- Tabs: Today (`/projects`), Calendar (`/projects/calendar`), Tasks (`/tasks`), Profile.
- Inactive: 52 px circle, `--nav-tab-bg`, 24 px icon in neutral 50 at 70 percent, no label.
- Active: 52 px pill, `--color-primary`, padding 14 / 28 / 14 / 22, gap 8, white icon and label (16 bold). Animate the width within `--duration-morph`.
- Profile opens the screen switcher (`MoreSheet`, restyled as Profile 68608): profile card, a Time and Money segmented switch (this replaces the end-of-bar mode switch; the swipe gesture stays), then Plan (Home, Scheduling), Organise (Areas, Folders, Projects, People, Library), Review and settings (Insights, Planning, Account). Pages opened from it keep Profile active.
- No centre add button. Each screen header keeps its own add (open question 1).
- Detail pages: 44 px round back button and the parent's name as a small crumb over the title. Forms swap the tab bar for a footer with Cancel and the main action, both full width.

---

## 6. Layer three: screens

Frame ids are on the Time page of v1.0 (`claude/dreda-time-screens.md` lists every one). Web frame first, phone second.

| Screen | Route | Logic hook | Frames | What changes |
| --- | --- | --- | --- | --- |
| Home | see §5.1 | `dashboard` | 59920 / 68414 | Free time, overcrowded days, meetings per day |
| Today | `/projects` | `priorities`, `planner` | 54460 / 67470 | Now card in lime, Overdue list (red text and dot), Today's plan timeline, To plan peek |
| Tasks | `/tasks` | `tasksList`, `tasksDb` | 53712 / 68187 | One view bar (Today, Upcoming, Inbox, All); one table grouped Overdue then Today; phone rows with type pill and project tag |
| Calendar | `/projects/calendar` | `timeCalendar` | 54090 / 67699, 67918 | Week with the task tray; phone day view, block time sheet |
| Booking request | on Calendar | `schedulingLinks` | 67330 in 66901 / 70753 | Who booked, their note, Decline, New time, Confirm |
| Projects | `/projects/all` | `projectsDb` | 57627, 58404, 59140 / 68782 | Grid, board, timeline; compact badges |
| Project detail | `/projects/[project]` | `projectForm`, `workScope` | 64838 / 69552 | View bar (Tasks, Board, Timeline, Notes), task table with time blocks, About, Notes |
| Areas | `/areas` | `allAreas` | 62644 / 68990 | Areas with folders nested |
| Area detail | `/areas/[area]` | `areaDetail` | 63068 / 69829 | Summary, folders, tasks, About, Notes |
| Folders | `/sections` | `sectionDetail` scope | 64279 / 69139 | Every folder grouped by area, expands to projects |
| Folder detail | `/sections/[section]` | `sectionDetail` | 63631 / 69318 | Summary, projects, tasks, About, Notes |
| People | `/people` | `people` | 56563 / 69981 | Summary tiles; waiting on you; you are waiting on; going cold |
| Scheduling | `/projects/calendar/links` | `schedulingLinks` | 60468 / 70131, 70256 | Link list with on and off; new link with hours per weekday (more than one range a day) and a note for the booker |
| Planning settings | `/settings/planning` | new `planningSettings` | 65750 / 70572 | Task types with time blocks, average, daily cap, auto; deep work limits; scheduling rules |
| Public booking | `/book/[slug]` (new, outside `(mobile)`) | new `publicBooking` | 60952, 61159, 61287 / 70352, 70447, 70505 | Pick a time, your details with a note, booked with the host note and Add it to your calendar |

---

## 7. Data additions (owner sign-off before any of these is written)

What the screens need that the app does not store yet, mapped to what exists:

1. **Task types.** `FirestoreTask.type` is already a free string and `settings/taskTypes` already holds custom names. Add presets Email, Call, Follow-up, Walk-in, Deep work, Planning beside ToDo, Meeting and Event in `viewmodels/projects.ts` (`TASK_TYPES`, labels, icons, hue). No migration.
2. **Type settings.** Extend `settings/taskTypes` with, per type: block days, start, end; average minutes; daily cap; auto-place. Same document, so no new Firestore rule.
3. **Deep work limits and scheduling rules.** A `settings/planning` document: min and max a day, longest block, break after a block, protect from meetings; the four rules on the Planning screen. Same settings rule.
4. **Notes on areas and folders.** `notes?: string` on `FirestoreArea` and `FirestoreSection` (projects already have it).
5. **People.** Today `logic/people/store.ts` holds sample people in memory. Needs the `people` collection and the `stakeholders` array on tasks and projects specified in HANDOFF section 21. Waiting on you, you are waiting on and going cold are derived from those.
6. **Scheduling links.** `logic/schedulingLinks` is UI only with sample rows. Needs a booking-link document: name, slug, length, buffer, location, active, hours per weekday as ranges, time zone, note for the booker. The rules file already accepts events with `source: 'booking'`.
7. **Bookings.** A booking document: link, slot, booker name, email and note, status requested, confirmed or declined, created at. The calendar shows requested bookings with the To confirm badge.
8. **Confirmation email.** Confirm, Decline and New time email the booker with a calendar invite. Sending email needs a server (a Cloud Function or a mail provider), which the platform rules forbid. The owner decides: allow one function for booking mail, or ship the status and buttons first and add mail later.

Build the UI against the existing hooks with local state where the data is not approved yet, the way `schedulingLinks` already does, so the screens do not wait on the data.

---

## 8. Build order

Each step lands on its own, green, before the next:

1. Tokens (§3) and the `.tonal` class.
2. Navigation: web sidebar tree, phone tab bar, screen switcher.
3. Today, Tasks, Calendar with tray and sheets.
4. Projects, Project detail, Areas, Folders and their detail pages.
5. People, Scheduling, Planning settings.
6. Booking request and public booking.

---

## 9. Definition of done

- `npm run lint`, `npm run build` and `npx tsc --noEmit` clean.
- `test/styleGuide.test.ts`, `test:time` and `test:calendar` pass.
- No new dependency in `package.json`.
- No new raw hex in any CSS module.
- Nothing web-only under 768 px; `useWebOnly` logs nothing.
- Every changed screen checked at 390 and 1440 wide against its frame.
- `npm run phone:approve` run once at the end.
- PR description: "Layouts touched: both".

## 10. Open questions for the owner

1. Phone: is the add in each screen header enough, or a floating add button above the tab bar?
2. Public booking, last step: the web frame says "An invite is on its way"; the phone frame says the host confirms first. Which is right?
3. Booking email: one Cloud Function, or status and buttons first (§7.8)?
4. Tablet frames are not drawn yet. Build the web layout with the sidebar collapsed for 768 to 1199 px?
5. Projects board and timeline have no phone frames yet.

## 11. Where things are

| | |
| --- | --- |
| Design file | `Design/Figcraft/Dreda/Dreda v1.0.figcraft`, Time page, one section per flow, web left, phone right |
| Screen map with ids | `claude/dreda-time-screens.md` (Claude project) |
| Tokens from v1.0 | `Design/Figcraft/Dreda/build-kit/dreda-tokens.css`, `dreda-tailwind.css`, `dreda-variables.json` |
| Earlier spec for Time data (People, folders, Library) | `Design-System/HANDOFF.md` section 21 |
| Platform rules | `Kraig/docs/UI-PLATFORM-RULES.md`, `ARCHITECTURE-RESPONSIVE.md` |
| Previous kit | `Design-System/archive/BUILD-KIT-2026-11-14.md` |

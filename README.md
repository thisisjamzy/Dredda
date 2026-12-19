# Dredda

Expense management for everyday people, on the way to a fully digital bank.

- **Start here:** `CLAUDE.md`
- **Specification:** `design/dredda-project-handover.md`
- **Motion:** `docs/MOTION.md`
- **Reused from Dreda:** `reference/dreda/`

The design file (`design/Dredda v1.3.figcraft`), the brand guidelines PDF and the photos in `design/IMages/` are kept out of git because of their size. They stay in this folder on the Mac.

## Getting started

```sh
npm install
cp .env.local.example .env.local   # then fill in the Firebase values
npm run dev                        # http://localhost:3000
npm test                           # the money tests ported from Dreda
```

How the code is organised: `docs/ARCHITECTURE.md`.

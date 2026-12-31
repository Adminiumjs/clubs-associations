# Clubs & Associations

An app for [Adminium](https://adminium.dev) for clubs and associations run by volunteers: sports clubs, music clubs, friends of a school. It runs on your own database.

- **On the members' page:** join, see what the family owes, change address and account, say a child cannot come, sign up to help, give notice.
- **In the office:** members and households, applications, who gives notice, offices and their terms, and the hand-over when a board changes.
- **Money:** a fee sheet by age, household and department; a run that shows every bill before anybody is told; direct debits as a bank file; what came back; who is behind.
- **Departments:** a trainer sees their own group, ticks who came, and sees no address and no account.
- **The general meeting:** the agenda, invitations in time, who was there, votes as they were counted, minutes that nobody changes once they are signed.
- **Gifts and the book:** receipts, a cash book in the four areas a German club needs, a year the auditors read and the club closes.

Training, helping hours, meetings, gifts and the book are parts a club can switch off. Payments are an add-on it works with and does not need.

The legal texts, letters and forms that come with it are drafts. A club has its own read before it uses them.

## Try it

```sh
npm install
npm run dev
```

The address it prints opens the members' page. `/today?side=staff` is the office of a made-up club, and `&as=murat` signs in somebody else who works there: `petra` (board), `murat` (treasurer), `lena` (secretary), `ines` (head of a department), `tobias` (trainer), `goran` (child protection), `ruth` (auditor), `nils` (set-up). `/?parts` shows every shared part on one page. Nothing is kept: a reload is the club as it was.

## Where things are

| | |
|---|---|
| `src/manifest/` | The tables with their rules, the states, roles, messages and public doors. `npm run manifest` writes `manifest.json` from it |
| `src/manifest/pending.ts` | What waits for a later Adminium, and the exact place where each goes in |
| `src/fees/` | Who owes what: the fee sheet, households, ages, part years. Plain sums without the page |
| `src/sepa/`, `src/bank-list/` | The bank file, and reading the bank's list back in |
| `src/app/`, `src/components/` | The frame, the addresses, and the parts every screen is drawn from |
| `src/screens/<part>/` | The screens: `office`, `money`, `meetings`, `book`, `sport`, `import`, `member` |
| `src/staff/ports/<part>.ts` | What a part reads and writes, over the one port in `src/staff/port.ts` |
| `src/data/public/` | The one port of the members' page, live and on the sample |
| `src/data/sample/` | The made-up club. `npm run sample` writes the file an owner can add from Adminium |
| `src/data/world.ts` | The app's own rules in memory, so a screen on the sample is refused what a real club would be refused |
| `translations/<part>/` | The words, in eight languages. One that is not written yet shows English |
| `src/contract/` | The app on a real Adminium, on SQLite, PostgreSQL and MySQL, as each person at each door |

## Updating to 0.1.2

It updates a club in place, changes no table and keeps every row.

- **One currency.** The club's settings started with the euro, whatever currency your Adminium is set to. The members' page
  showed Adminium's, and an online payment asked for the one in the settings. A new club now starts with Adminium's.
- **If the two differ in your club,** the office says so on top, and members cannot pay online until the board has chosen
  one. The numbers stay as they are. Bank debits need the euro.
- **Does Bookings use the same database, with memberships that run?** Then choose only the currency Adminium already has.
  The other choice changes Adminium's too, and Bookings' next membership payments would be taken but not written down. If
  your fees are not in Adminium's, choose neither for now.
- **Choose when nobody is paying.** A payment begun before the choice and finished after it is taken, but not written down in
  the club. It stands under Payments › Activity in Adminium, and you can give it back there.
- **What was really charged** stands in the currency column of Payments › Activity.

## Checks

```sh
npm run build        # the manifest, the types and the pages
npm test             # without a server; the contract tests skip themselves
npm run visual       # the pages in a real browser: nothing wider than the screen, nothing axe finds
npm run e2e          # whole days of a club in real browsers on a real Adminium; `npm run build:surface` first
npm run contract     # with an Adminium: see src/contract/README.md
```

MIT, see `LICENSE`.

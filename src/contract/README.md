# The contract tests

They install this app on a built Adminium and act as each person at each door. `ADMINIUM_REPO` names a built checkout of the release in `.github/workflows/contract.yml`, `ADD_ONS_REPO` one of the add-ons; `TEST_POSTGRES_URL` and `TEST_MYSQL_URL` add the other two databases. Without them the files are skipped; `ADMINIUM_REQUIRE_CONTRACT=1` makes that a failure.

Each file opens a club of its own with `clubOn(engine, file)` from `src/testing/club.ts`, and takes its ports, a few a database, from its place in `src/testing/files.ts`. A new file goes last in that list.

| File | What it holds |
|---|---|
| `base` | The app installs whole and lists its public doors |
| `install` | The sample is added with every sum as the sample in memory says it, and taken away again |
| `first-day` | An empty install set up by each role and used for a first day, through the calls their pages make |
| `blockers` | Money never taken twice, no child shown without a yes, no line of the book changed after the fact |
| `doors`, `roles` | Who reads and writes what: at every public door, and in every role |
| `keeping` | What the night deletes, and what it leaves alone |
| `large` | A year's fees for two thousand members. Only with `CONTRACT_LARGE=1` |
| `large-meeting` | Two thousand four hundred members invited to one meeting, with a stop in the middle. Only with `CONTRACT_LARGE=1` |
| `emptied` | The sample taken out again beside a club's own first words: nothing made up stays |
| `mails` | Every mail the app can send, sent once by Adminium about real rows, with no word of it left open |
| `office`, `money`, `meetings`, `book`, `sport`, `member`, `import` | One a part of the app, with its screens |
| `transfers` | Transfers on the bank's list: what books itself, who paid twice, and a file the bank refused whole |
| `settling` | Money that goes an odd way: cash, a lost answer, a paid bill, a sum raised after it was told |
| `cash`, `year` | The book: the box, receipts, New Year on a server in another zone, years closed in order |
| `billing` | A fee run worked out twice, two treasurers at once, and who still pays after going |
| `silent-mail` | A mail server that does not answer, or none at all: nobody is debited who was told nothing |
| `switched-off` | The suggested add-ons used, switched off and taken away again |
| `needed-again` | Somebody the club had let go comes back, or pays: the nights leave them alone. What ends with a membership |
| `parents` | Whom a parent reaches and for how long, and a no to photos against the other's yes |
| `to-whom` | No mail to the dead or to whoever wants none |
| `reach` | Past one's own: the tables by hand, former members, days somebody makes up, one's data taken along |
| `currency` | What members are asked to pay stands in the currency their page shows; where Adminium and the club name two, nothing is paid until one is chosen; the last release updated in place |
| `sample-out` | The sample taken out after somebody real was named in it |

| Variable | |
|---|---|
| `CONTRACT_ENGINES=sqlite` | Runs one database only |
| `CONTRACT_DB_SUFFIX` | Keeps two runs on one machine apart |
| `CONTRACT_PORT_BASE` | The first port (7241) |
| `CONTRACT_PAGES=1` | Packs the built pages (`npm run build:surface` first), for a walk in a browser |
| `CONTRACT_WAITING=all` | Also runs what waits for a later Adminium (`src/manifest/pending.ts`) |
| `CONTRACT_LAST_TARBALL` | The last release as published (`downloads.adminium.dev/apps/clubs/clubs-<version>.tgz`): `currency` updates it in place |

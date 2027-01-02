# ICAA 2027 QR, Meal & Attendance System Guide

How the participant QR system works end to end: from the master CSV to printed
QR codes, the volunteer scanner, the admin dashboard, the attendance gate and
certificates. Read it top to bottom once and you should be able to run and
maintain the whole thing.

For the project as a whole see [README.md](./README.md); for the workflow and
launching a new year see [CONTRIBUTING.md](./CONTRIBUTING.md).

| I want to… | Read |
|---|---|
| Understand the system | §1 to §3 |
| Set it up, or add participants | §4 to §7 |
| Run meals and attendance | §8 to §11, and the checklist in §18 |
| Print, replace or restyle QR codes | §12, §13 |
| Publish certificates | §14 |
| Change the code | §3, §16, §17, §21 |
| Move to a new edition | §20 |
| Fix a problem | §19, §22 |

---

## 1. The idea in one minute

- Every participant is **one record** in MongoDB with **one secret code**: a
  random 32-character hex string (the record's `_id`, e.g. `da679afec8…`).
- A participant has one or more **PIDs** (participant IDs) such as
  `ICAA27_ORG_002`. The middle part is the **category** (AUT, CMC, CPC, GPC,
  ORG, REV, SSC, SPC, VLT, KNS, MISC; see `constants/2027/categories.ts`).
- Every PID gets its **own printed QR**, but all of a person's QRs contain the
  **same secret code**. Pallavi Joshi (`ICAA27_ORG_002` and `ICAA27_REV_002`)
  has two cards, both carrying her one code.
- The QR holds a link: `${SITE_URL}/certificates/<secret code>`. Nothing else
  (no name, no meals) is inside it.
- **Everything is decided on the server at scan time**: who the code belongs
  to, which meals they may have, whether they already ate, whether they are
  marked present. So you can change meals, switches and attendance after the
  cards are printed, without reprinting.
- A meal is recorded **once per person per meal**, so a person with two cards
  still eats each meal only once: the second card shows "Already served".

What happens when the QR is scanned:

| Who scans | Where | What happens |
|---|---|---|
| The participant, with their phone camera | Opens `/certificates/<code>` | Their certificate page: name, roles, one download per PID (once released) |
| A volunteer, in the staff scanner | `/<SCANNER_SLUG>` | **Meals mode**: approve or refuse the live meal. **Attendance mode**: mark them present for today |

---

## 2. Words used in this guide

| Term | Meaning |
|---|---|
| **PID** | `ICAA27_<CAT>_<3 digits>`, e.g. `ICAA27_AUT_001` or `ICAA27_MISC_001`. Printed under the QR. Never in the URL. |
| **Category** | The `<CAT>` part (2–4 capital letters). Defined in `constants/2027/categories.ts` with a role name and a certificate title. **MISC** (buffer passes) has `certificate: null`: food only, no certificate. **KNS** (keynote speakers) has `certificate: null, thanks: true`: no certificate, their QR opens a thank-you page. |
| **Secret code** | The participant's `_id` (32 hex). Inside every QR of that person. Created once, never changes (unless you reissue, see §13). |
| **Slot / meal** | One meal: `D1_LUNCH`, `D2_LUNCH`, `D2_DINNER`, `D3_LUNCH` (`constants/2027/mealSlots.ts`). There are no fixed hours: the admin switches each one on and off. |
| **Day** | `D1`, `D2`, `D3`. A day opens all of its slots (Day 2 = lunch **and** dinner). |
| **Live meal** | The one slot volunteers scan for right now. Set by the admin. |
| **Attendance gate** | Optional rule: one chosen category must be marked present each day before they can eat that day. See §10. |

---

## 3. Where things live

```
data/master.csv                   participant list (input)
constants/2027/categories.ts      categories, PID prefix, role names
constants/2027/mealSlots.ts       meals and their dates
constants/2027/qrStyle.ts         QR look: colours per category, logo, font
public/ICAA Logo.png              logo in the middle of every QR

scripts/validate-master.ts        checks the CSV
scripts/seed-users.ts             CSV -> MongoDB, writes out/token_map.csv
scripts/generate-qrs.ts           token map -> out/qrs/<CAT>/<PID>.png (one per PID)
scripts/verify-qrs.ts             decodes every PNG and checks it
scripts/make-contact-sheet.ts     A4 test print of all QRs
scripts/split-certificates.ts     data/certificates/<CAT>.pdf -> out/certificates/<CAT>/<PID>.pdf
scripts/sync-certificates.ts      Google Drive <PID>.pdf -> participants
scripts/admin.ts                  CLI: report, find, undo, release, reissue, export
scripts/preflight.ts              pre-event health check
scripts/test-data.cjs             300 fake participants for staging (up/down)

lib/qrImage.ts                    draws one QR image
lib/tokenmap.ts                   writes the token map
lib/scan.ts                       the meal decision (OK / refused, and why)
lib/mealAccess.ts                 on/off rules: manual switches + attendance gate
lib/auth.ts, lib/http.ts          volunteer and admin sessions
lib/volunteers.ts                 invites, disable, reset, sign out
lib/ratelimit.ts                  login limits
lib/adminLog.ts                   records what admins do
lib/reissue.ts                    lost card: new code, everything moved to it
lib/scannerSlug.ts                matches the secret staff URL
lib/xlsx.ts                       writes the Excel export
lib/flags.ts                      reads the settings (live meal, certificates, Member Login)
lib/db.ts, lib/models/            database connection and indexes
lib/types.ts                      shape of every database document and API answer

app/[scannerSlug]/                staff app: Scanner.tsx, login/, admin/
app/[scannerSlug]/admin/          the dashboard, one file per section (§21)
app/api/admin/*                   scan, undo, search, stats, logs, meal-access, export, login
app/api/attendance/route.ts       attendance info + mark present
app/api/member-link/route.ts      tells the footer whether to show Member Login
app/certificates/[id]/            public certificate page
app/manifest.webmanifest/, public/sw.js   make the staff app installable on phones
tests/unit, tests/e2e             automated tests
out/                              generated files (git-ignored, keep it safe)
```

---

## 4. Configuration (`.env`)

All scripts read `.env` in the project root (`tsx --env-file=.env`).

| Variable | What it is | Example |
|---|---|---|
| `MONGODB_URI` | MongoDB connection string | `mongodb+srv://user:pass@cluster.mongodb.net/` |
| `MONGODB_DB` | Database name | `icaa` |
| `SITE_URL` | Base URL written into every QR. **Set the real one before generating QRs to print.** | `https://icaa.co.in` |
| `SCANNER_SLUG` | Secret path of the staff app. Letters, digits and `-` are safest (characters like `=` must be URL-encoded; the app handles it, but avoid them). | `vol-x7Kp2m` → scanner `/vol-x7Kp2m`, admin `/vol-x7Kp2m/admin` |
| `AUTH_SECRET` | Signs the session cookies (32+ random chars) | `openssl rand -hex 32` |
| `ADMIN_MASTER_KEY` | The one password for the admin dashboard | long random string |
| `DRIVE_FOLDER_ID` | Google Drive folder with `<PID>.pdf` certificates | `1AbC…` |
| `GOOGLE_SA_KEY` | Google service account JSON, on one line | `{"type":"service_account",…}` |

Changing `SCANNER_SLUG` changes the staff URLs immediately; restart `next dev`
if it does not pick it up. Never commit `.env`.

---

## 5. The master CSV

`data/master.csv`, header exactly `name,pids,food_slots`:

```csv
name,pids,food_slots
Rahul XYZ,ICAA27_AUT_001;ICAA27_ORG_001,ALL
Pallavi Joshi,ICAA27_ORG_002;ICAA27_REV_002,D1_LUNCH;D2_LUNCH
Anita Sharma,ICAA27_AUT_002,NONE
```

- **pids**: one or more, separated by `;`. The first is the "primary" PID.
  A PID may appear on only one row.
- **food_slots**: `ALL`, `NONE`, or a `;` list of slot ids.
- Check it before seeding: `npm run validate-master` (errors stop the seed;
  warnings, e.g. two PIDs in one category, are allowed).

---

## 6. From scratch: first run

```bash
npm run validate-master                 # 1. check the CSV
npm run seed                            # 2. CSV -> database, writes out/token_map.csv
npm run generate-qrs                    # 3. one QR per PID -> out/qrs/<CAT>/<PID>.png
npm run verify-qrs                      # 4. decode every QR and check it
npm run contact-sheet                   # 5. optional: A4 test print, out/contact_sheet.pdf
npm run dev                             # 6. start the app
```

Then sign in as admin at `/<SCANNER_SLUG>/login`, invite the volunteers (see §8)
and pick the live meal.

Files produced in `out/` (git-ignored):

| File | Contents | Who gets it |
|---|---|---|
| `token_map.csv` | `id,primary_pid,pids,name,roles,url`: **contains every secret code** | Nobody. Keep it safe; it can always be rebuilt by `npm run seed`. |
| `qrs/<CAT>/<PID>.png` | One QR per PID, in one folder per category (e.g. `qrs/AUT/ICAA27_AUT_001.png`) | Badge printers |
| `cards_for_designer.csv` | `pid,name,roles,qr_file,same_person_as` (no secrets) | Badge designer |
| `certificates/<CAT>/<PID>.pdf` | One certificate per PID (§14) | Google Drive |
| `contact_sheet.pdf` | All QRs on A4 | You, for test printing |

---

## 7. Adding people later, and what re-running does

The CSV will grow (10 names, then 5 more…). Just edit the CSV and run again:

```bash
npm run seed && npm run generate-qrs && npm run verify-qrs
```

What `seed` does for each row (matched by PID):

| Case | Result |
|---|---|
| New person (none of their PIDs in the database) | New record with a **new** secret code |
| Existing person | **Secret code kept.** Name and meal list are **replaced** by the CSV; new PIDs are **added** (never removed) |
| Row's PIDs belong to two different people | Skipped and reported as a conflict |

So:

- **Old QRs never change.** `generate-qrs` rebuilds every file, and an
  existing person's files come out identical (same code, same colour, same
  pattern). Printed cards stay valid.
- **Adding a role later is fine**: add the PID to the row; the person keeps
  their code and gets one more QR with the same code.
- **Changing meals**: edit the CSV and re-seed; the next scan follows the new
  list. The CSV is the source of truth for meals, so changes made elsewhere
  are overwritten by the next seed. Meals already served stay recorded.
- **Do not replace someone's only PID** with a different one: seed would treat
  it as a new person with a new code.
- **Removing a row does not delete the person**: they stay in the database and
  keep eating. Use the admin tools to switch them off.

---

## 8. Staff sign-in: two kinds only

There are no roles inside the volunteer accounts any more. Exactly two ways in,
both from `/<SCANNER_SLUG>/login`:

| Mode | Signs in with | Gets | Session |
|---|---|---|---|
| **Volunteer** | name + password (set through an invite link, see below) | the scanner `/<SCANNER_SLUG>` | cookie `icaa_vol`, 12 h |
| **Admin** | `ADMIN_MASTER_KEY` | the dashboard `/<SCANNER_SLUG>/admin` | cookie `icaa_admin`, 24 h |

- **Login limits**, per 10 minutes: 5 tries for one volunteer from one address,
  30 for one volunteer from all addresses together, and 100 from one address.
  The master key allows 5 from one address. Counters are in `login_attempts`.
- A volunteer who is locked out can be let in at once with **Reset** (below).
  Phones already signed in are not affected.
- A volunteer session can never act as admin, and undo is admin-only.
- Any other path (`/admin`, a wrong slug) is a 404.

**Adding a volunteer.** An invite link is the only way. No admin can set or see
a volunteer's password.

1. Dashboard → **Volunteers** → enter a name → **Create invite link**. The name
   becomes their username.
2. Copy or share the link and send it yourself, for example on WhatsApp. The site
   sends no email and stores no email address or phone number.
3. They open it and choose a password (8 or more characters, with an
   uppercase letter, a lowercase letter, a number and a special character). The scanner opens, and their status becomes **Active**.

The link works **once**, expires after **24 hours**, and is shown to the admin
only once; the database keeps only a hash of it. Whoever opens it first gets the
account, so send it privately, never to a group. If it is lost, has expired, or
the wrong person used it, press **New link** or **Reset**.

**Cutting off access** (same tab). Each takes effect on the volunteer's next
request, because the account is checked every time:

| Button | Signed out everywhere | Can sign in again |
|---|---|---|
| **Sign out** | Yes | Yes, with the same password |
| **Reset** / **New link** | Yes | Only after using the new link. The old password and old link stop working |
| **Disable** | Yes | No, until you press **Enable**. The old password then works again |

**Lost phone:** press **Reset**. **Someone should no longer have access:** press
**Disable**. Meals they recorded are kept either way.

---

## 9. Meals: how a scan is decided

The admin switches **one meal on** when serving starts and **off** when it ends
(dashboard → Overview). At most one is on; switching another on turns the first
off. With **all of them off**, every scan is refused. Nothing switches by the
clock, so **remember to do both**. Phones follow within 10 seconds.

Volunteers scan; the server checks, in this
order (`lib/scan.ts`):

| Check | Result shown | Colour |
|---|---|---|
| Not a valid code / unknown person | `INVALID` "Invalid code" | red |
| All meals are switched off | `MEAL_OFF` "No meal is live; Do not serve" | red |
| The phone still had the previous meal | `MEAL_CHANGED` "Live meal changed; Scan again" | amber |
| Not registered for this meal | `NOT_ELIGIBLE` | red |
| Switched off by the admin for this meal | `BLOCKED` "Meal turned off by admin" | red |
| In the attendance-gate category and not marked present today | `NO_ATTENDANCE` "Attendance not marked" | red |
| Already had this meal | `ALREADY_CLAIMED` with time and volunteer | amber |
| Otherwise | `OK` "Approved · Serve meal", recorded | green |

- Recording is atomic: `meal_claims` has a unique index on (person, meal), created
  by `npm run seed`, so
  two volunteers scanning the same person at the same moment still record one
  meal. Because both cards of a person carry one code, the second card is
  "Already served".
- Every scan, approved or refused, is written to the audit trail (`scan_log`).
- The scanner also has a **search** tab (name or PID) to serve someone without
  their card, and works with sound and vibration feedback. When the phone is
  offline, scanning is disabled and a banner says so.

---

## 10. Meal Access and the attendance gate

Admin dashboard → **Meal Access** tab. Rules (`lib/mealAccess.ts`), from
strongest to weakest:

1. **Registered** for the meal (CSV `food_slots`) is the starting point.
2. **Manual OFF** (`meal_blocks`) always wins: the admin switched this person
   off for this meal.
3. **Attendance gate**: the admin may pick **one category** (or Off). Anyone
   holding that category in **any** of their PIDs is **off** for a day's meals
   until a volunteer marks them **present that day**, or the admin switches
   them **on by hand** (`meal_allows`).
4. Everyone else registered is **on**.

### 10.1 Attendance is per day

| Marked present for | Opens |
|---|---|
| Day 1 | Day 1 · Lunch |
| Day 2 | Day 2 · Lunch **and** Day 2 · Dinner |
| Day 3 | Day 3 · Lunch |

The category setting stays the same for the whole conference, but attendance
does not carry over: an Author marked on Day 1 is off again on Day 2 until
marked on Day 2.

### 10.2 Which day a scan marks

The server decides, never the phone (`attendanceDay` in `lib/mealAccess.ts`):

1. **During the conference: today's date in IST.** On 7 Jan 2027 every
   attendance scan is Day 2, whatever meal is live. You cannot mark tomorrow
   today.
2. **On any other date** (before the event, testing on staging): the day of
   the **live meal**. Set Day 2 · Dinner live to test Day 2.

The scanner shows the day in its header ("Day 2 · Author present 4/38") and
refreshes it every 20 seconds.

### 10.3 Marking attendance (volunteer scanner → Attendance mode)

| Result | Meaning |
|---|---|
| `PRESENT` "Marked present · Meals on for today" | recorded |
| `ALREADY_PRESENT` | already marked today, with time and volunteer |
| `NOT_GATED` | this person is not in the gate category; nothing to mark |
| `NO_MEAL_DAY` "No meal on Day 1 · Meals on Day 2" | in the category but has **no meal that day**: refused and **not recorded** |
| `NO_GATE` | the admin has not switched the gate on |

In the scanner's search, people with no meal that day show red text and a
disabled **Mark present** button.

### 10.4 Admin controls on the Meal Access tab

- **Gate dropdown**: Off, or one category. Turning it on or moving it to
  another category asks for confirmation (it switches many people off at
  once). Attendance already marked is kept when the gate is turned off.
- **Per-person switch** for the selected meal: off (manual block) or on
  (manual allow, which lets an absent person eat).
- **Undo manual offs**: clears the manual blocks for that meal only. People
  waiting for attendance stay off.
- Expected / present counts per day for the gate category.

---

## 11. Admin dashboard tour

`/<SCANNER_SLUG>/admin`. Refreshes every 10 s. On phones the sections sit in a
bottom tab bar (Overview, Roster, Access, Activity, Team); on desktop the
overview is always on top with tabs below. Tab switches animate (and respect
the system "reduce motion" setting).

| Section | What you can do |
|---|---|
| **Overview** | Registered, volunteers, meals served, per-category counts. **Certificates** release/lock. Per-meal headcount bars and an **on/off switch** for each meal (§9). |
| **Member Login on the website** (in Overview) | Switch that shows or hides a small **Member Login** link in the footer's bottom bar, for staff who can't use the secret address. On: it opens `/<SCANNER_SLUG>` (sign-in still needed; the Admin tab takes the master key). Off: the link is gone. The secret address works either way. Off by default; changes show within about 30 s. |
| **Meal Roster** | Who is served / remaining for a meal, filtered by category, status, name or PID, with an **Export CSV** button. **Undo** on served rows (admin only, asks for confirmation, logged as `UNDONE` by `admin`). |
| **Meal Access** | §10. |
| **Audit Trail** | Every scan and attendance mark, live, loads more on scroll; filter by meal, result and name. **Admin actions** in the same tab lists sign-ins with the master key, wrong keys, exports and every change made in the dashboard. Everyone shares one master key, so it shows the address, not the person. |
| **Volunteers** | Invite volunteers by link; sign out, reset or disable them (§8). |
| **Export** | Header link **Export all meals (Excel)** (just "Export" on phones): an `.xlsx` with a Summary sheet (registered / served / remaining per meal) and one sheet per meal. Roster tab **Export CSV**: just the current meal and filters, as CSV that opens cleanly in Excel. Columns: Name, PID, Categories, Roles, Served, Served at (IST), Served by. No secret codes. |

Feedback uses toasts (bottom-right; above the tab bar on phones), and risky
actions (undo, lock certificates, gate changes) use a confirmation dialog where
**Cancel** is focused and Esc cancels.

---

## 12. The QR image

Generated by `lib/qrImage.ts`, styled from `constants/2027/qrStyle.ts`:

- Perfect square PNG (about 1300 × 1300 px), white background, no border:
  the same white margin (`quietZone`, 3 dots) on all four sides, with the PID
  centred inside the bottom margin, so it fits square frames edge to edge.
- **Round dots and the three corner squares in one colour: the PID's category
  colour.** No mixing, no gradients.
- The ICAA wordmark (`public/ICAA Logo.png`) in a white area in the centre. The
  empty edges of the logo are trimmed and the cleared area follows its shape.
- The **PID only**, bold monospace, sized from the bottom margin
  (`pidScale`). Raise `quietZone` to 4 for a larger PID.
- Error correction level H (30%), so the logo does not stop it scanning.
- The small alignment squares are drawn solid (not as dots): scanners use
  them to line up the grid, and solid ones read far more reliably.

Each category's colour is set in `categoryColors` in
`constants/2027/qrStyle.ts`.

**The colours are the 2027 brand colours, and they change every year.** For a new
edition, replace every value in that year's `qrStyle.ts` (§20).

**Adding a category** takes two files: a line in `categories.ts` (role name and
certificate title, or `null` for none) and a colour in `qrStyle.ts`. Forgetting
the colour fails `npm run typecheck`. Food never depends on the category, only
on `food_slots`; the category affects the QR colour, role names, admin filters,
certificates and the attendance gate.

Rules enforced by the generator (it refuses to run otherwise):

- every colour must be `#RRGGBB` and have a contrast of at least **4** against
  white (phones struggle with light dots);
- the logo file must exist; `logoWidth` must stay at or below 0.45.

`verify-qrs` reads each PNG at three sizes. A QR passes when at least 2 reads
give the right URL, and fails at once if any read gives a different person's
URL. (The jsQR reader occasionally misses a round-dot code at one exact size;
that is a quirk of the reader, not a damaged code.)

The label font list starts with the site's fonts (Roboto Mono, Spline Sans
Mono); if they are not installed on the PC that generates, Consolas is used.

---

## 13. Lost card / reissue

```bash
npm run admin reissue ICAA27_ORG_002
```

Gives the person a **new secret code** and moves everything recorded for them to
it: meals served, attendance, manual on/off switches and scan history. It either
completes fully or changes nothing (`lib/reissue.ts`). Because all of a person's cards share one code, **every card of that
person stops working** (both ORG and REV for Pallavi). Re-run
`npm run seed && npm run generate-qrs` and reprint all of their cards.

---

## 14. Certificates

1. **Split.** Get one merged PDF per category, one page per person, **in PID
   order**, and save each as `data/certificates/<CAT>.pdf` (`AUT.pdf`,
   `ORG.pdf`…). Then:

   ```bash
   npm run split-certs          # every PDF in that folder
   npm run split-certs ORG      # only one category
   ```

   Page 1 of `ORG.pdf` becomes `out/certificates/ORG/ICAA27_ORG_001.pdf`, page 2
   the next ORG PID in the CSV, and so on. If a category's pages and PIDs differ
   in number, that category is reported and skipped; the others are still split.
   It prints page, PID and name: **compare these with the PDFs**, because it
   cannot tell if two pages are swapped. Running it again replaces the old files.
2. **Upload.** Open the Drive folder (`DRIVE_FOLDER_ID`) in a browser and drag in
   the category folders from `out/certificates/`. The folder must be shared with
   the service account as Viewer. The site only reads from Drive: a service
   account has no storage of its own, so it cannot upload. To replace a
   certificate, delete the old file in Drive first.
3. **Link.** `npm run sync-certs` (add `--dry` to preview). It matches each file to the
   person who owns that PID and stores it under that PID. It reports
   `MATCHED`, `ORPHAN` (no such PID), `DUPLICATE` and `MISSING` (PID with no PDF).
4. **Release.** Dashboard → Certificates → Release, or `npm run admin release on`.

**Keynote speakers (KNS):** their QR opens a **thank-you page** (in
`app/certificates/[id]/ThankYou.tsx`) thanking them by name for their keynote
and their contribution to ICAA 2027. KNS has no certificate. If a keynote
speaker also holds another role (e.g. Session Chair), the thank-you note shows
first and that role's certificate below it. Any category can get this page by
adding `thanks: true` in `categories.ts`.

**Categories without certificates (MISC):** a person whose PIDs are all MISC
gets a **404** when their QR is opened, and their download links are 404 too.
If someone holds MISC plus another category, only the other certificate is
shown. `sync-certs` skips MISC PDFs and never reports MISC PIDs as missing.

**Proceedings:** put the PDF in the Drive folder, next to the
category folders, named exactly `ICAA 2027 Proceedings.pdf`. There is
no command to run: the site looks for it there by itself, within about a minute.
Two places then offer it:

- **The public page** `/2027/proceedings`, to everyone.
  The volume's details are in `constants/2027/proceedings.ts`.
- **An author's certificate page** (anyone holding an **AUT** PID), above the
  certificates, once certificates are released. Other people's certificate pages
  show nothing, and that link gives them the same 404 as any wrong link.

The wording on the certificate page is in
`constants/2027/proceedingsBook.ts`; the categories that get it have
`proceedings: true` in `categories.ts`. To withdraw it from both, delete the file in Drive.

The page a QR opens is per **person**: it lists every PID's certificate.
Either of Pallavi's cards shows both her Organizer and Reviewer certificates.
Before release, the page says "Not yet available".

---

## 15. Command-line admin

```bash
npm run admin report                       # served vs remaining per meal
npm run admin find "Rahul"                 # search by name or PID
npm run admin undo ICAA27_AUT_001 D1_LUNCH # undo a meal
npm run admin release on|off               # certificates
npm run admin reissue <PID|code>           # lost card (see §13)
npm run admin export-claims                # out/claims.csv for the caterer
npm run preflight                          # health check before the event
```

---

## 16. Database collections

| Collection | One document per | Notes |
|---|---|---|
| `users` | participant | `_id` = secret code, `name`, `PIDs`, `foodSlots`, `certs.<PID>` |
| `volunteers` | volunteer login | hashed password (bcrypt), `active`, `sessionVersion`, `inviteHash`, `inviteExpires` |
| `meal_claims` | meal served | unique on (userId, slot) |
| `scan_log` | scan / attendance mark / undo | the audit trail |
| `settings` | one doc `_id: "flags"` | `activeMealSlot` (`null` = all meals off), `certificatesReleased`, `attendanceCategory`, `adminLinkVisible` |
| `meal_blocks` | manual OFF | `_id` = `<slot>:<userId>` |
| `meal_allows` | manual ON | `_id` = `<slot>:<userId>` |
| `attendance` | person present on a day | `_id` = `<day>:<userId>` |
| `login_attempts` | rate-limit window | `_id` = what is being limited |
| `admin_log` | admin action | `at`, `action`, `detail`, `ip` |

`users`, `volunteers`, `scan_log` and `login_attempts` also hold the indexes
listed in `lib/models/`. They are created by `npm run seed`. Starting over on staging = drop the
database, then follow §6 again (everyone gets **new** codes, so old test
prints stop working; recreate a volunteer and set the live meal again).

---

## 17. Testing

```bash
npm test             # unit tests: scan decisions, access rules (no server needed)
npm run test:e2e     # end-to-end: needs `npm run dev` running and the .env database
npm run typecheck
npm run lint
```

The e2e suite (sign-in, scanning, meal access, attendance gate, dashboard,
exports, reissue, invites, login limits) creates its own temporary participants (`_id` prefix `0e2e`), restores
the settings it changed and deletes everything it made. Point it elsewhere with
`E2E_BASE_URL`.

Staging demo data:

```bash
node scripts/test-data.cjs . up     # add 300 fake participants with meals served
node scripts/test-data.cjs . down   # remove exactly that fake data
```

Fake data uses `_id` prefix `00ee5eed` and volunteers `test-vol-*`; `down`
touches nothing else. Remove it before generating QRs for print, or the fake
people get QRs too.

---

## 18. Event-day checklist

1. `.env` on the server: production `MONGODB_URI`, `SITE_URL=https://icaa.co.in`,
   strong `AUTH_SECRET` and `ADMIN_MASTER_KEY`.
2. `npm run validate-master`, `npm run seed`, `npm run generate-qrs`,
   `npm run verify-qrs`. Send `out/qrs/` and `out/cards_for_designer.csv` to
   the printers. Back up `out/token_map.csv` privately.
3. Invite the volunteers and check that each shows **Active**; test one scan per category on a real phone.
4. `npm run preflight`.
5. Each meal: the admin switches it **on** when serving starts and **off** when it ends. If the attendance gate is on, the
   attendance desk marks the gated category before the meal opens.
6. If some staff cannot use the secret address, switch on **Member Login on the
   website** (§11) for the event days.
7. After the event: split, upload and sync the certificates, then release them (§14). Switch
   Member Login off, and change `SCANNER_SLUG` (§19).

---

## 19. Security notes

- **The secret address is only a convenience.** It keeps the staff pages out of
  sight, but the logins are what protect them. Use a strong `ADMIN_MASTER_KEY`
  and send invite links privately.
- **The address can be found.** `/manifest.webmanifest`, which makes the staff
  app installable, is public and contains it. It is also given out while
  **Member Login on the website** is on. Change `SCANNER_SLUG` after each event,
  then redeploy.
- **Changing `SCANNER_SLUG`** does not affect printed QR codes. Staff need the new
  address, and anyone who installed the app must install it again.
- **A lost volunteer phone:** Reset or Disable that volunteer (§8).
- **A lost admin phone, or a leaked master key:** change `ADMIN_MASTER_KEY` and
  `AUTH_SECRET`, then redeploy. Changing `AUTH_SECRET` signs everyone out.
- **`out/token_map.csv` is the most sensitive file.** Anyone holding a secret code
  can open that person's certificate page.
- **Search engines:** the staff and certificate pages are marked `noindex` and are
  not in the sitemap. Do not list the secret address in `robots.txt`, because
  that file is public.
- **Every admin endpoint checks the session on the server.** Keep it that way when
  adding one (§21).

---

## 20. Moving to a new edition

The system serves **one edition at a time**. After these steps, QR codes and
certificate pages from the old edition open a 404, so agree the date with the
organisers first. The website moves separately: see
[CONTRIBUTING.md, section 5](./CONTRIBUTING.md#5-launching-a-new-year). Its
stage A creates the `constants/2028/` folder used below.

This example moves from 2027 to 2028. Use Git Bash on Windows.

1. **Keep the old data.** Back up the 2027 database, `data/master.csv` and `out/`.
2. **Set up `constants/2028/`:**
   - `categories.ts`: `PID_PREFIX = "ICAA28"`, and any category changes.
   - `mealSlots.ts`: the new meals and dates. Slot ids must look like
     `D1_LUNCH`, because the part before `_` is the day.
   - `qrStyle.ts`: the new brand colours, and `logoPath` if the logo changed.
3. **Point the shared code at 2028:**

   ```bash
   grep -rlE "(constants|components)/2027" app lib scripts --include=*.ts --include=*.tsx \
     | grep -v "^app/20" \
     | xargs sed -i -E 's#(constants|components)/2027#\1/2028#g'
   ```

   Then run `npm run typecheck`.
4. **If the meal slots changed,** update the slot ids written out in
   `app/api/admin/stats/route.ts`, `lib/models/`, and `AdminDashboard.tsx` and
   `format.ts` in `app/[scannerSlug]/admin/`. Find them with
   `grep -rn "D2_DINNER" app lib scripts`. The tests in `tests/` also use slot
   ids, dates and `ICAA27` IDs, so update those too.
5. **Replace the year in visible text and file names:**

   ```bash
   grep -rnE "2027|ICAA27" app lib scripts public/sw.js | grep -v "^app/20"
   ```

   This covers the certificate page, the thank-you page and its dates, the login
   page, the app name, and the names of exported files.
6. **Use a new, empty database.** Set a new `MONGODB_DB`, a new
   `DRIVE_FOLDER_ID`, and new values for `ADMIN_MASTER_KEY`, `AUTH_SECRET` and
   `SCANNER_SLUG`, locally and in Vercel.
7. **Start again from §6** with the new `data/master.csv`. Clear `out/` first
   (after the backup), so old QR images are not sent to print.
8. **Test before printing:** `npm run verify-qrs`, then scan one card per category
   with a real phone.

---

## 21. For developers: how the parts fit

### Scanning a meal

```text
Scanner.tsx  →  POST /api/admin/scan  →  lib/scan.ts decides  →  meal_claims, scan_log
                                         (rules: lib/mealAccess.ts)
```

The phone only sends the code and shows the answer. Change the rules in `lib/`,
never in `Scanner.tsx`.

### The dashboard

`admin/page.tsx` checks the admin session, then shows `AdminDashboard.tsx`. That
loads everything from `GET /api/admin/stats` every 10 seconds, and sends changes
as `POST /api/admin/stats` with an `action`.

| File in `app/[scannerSlug]/admin/` | Part |
|---|---|
| `AdminDashboard.tsx` | Page, overview, roster |
| `Volunteers.tsx` | Invites and cutting off access |
| `MealAccess.tsx` | Meal switches and the attendance gate |
| `AuditLog.tsx`, `AdminLog.tsx` | Scans, and admin actions |
| `Switch.tsx`, `Dropdown.tsx`, `ScrollArea.tsx` | Shared controls |
| `Toasts.tsx`, `Confirm.tsx` | Messages, and "Are you sure?" dialogs |

### API endpoints

| Endpoint | Who may call it | Purpose |
|---|---|---|
| `POST /api/admin/login`, `/logout` | Anyone | Volunteer sign-in and sign-out |
| `POST`, `DELETE /api/admin/auth` | Anyone | Admin sign-in (master key) and sign-out |
| `POST /api/admin/scan` | Volunteer | Record a meal |
| `GET /api/admin/search`, `/me` | Volunteer | Find a participant; who is signed in |
| `GET /api/scan/stats` | Volunteer | Counts for the scanner |
| `GET`, `POST /api/attendance` | Volunteer | Attendance counts; mark present |
| `GET`, `POST /api/admin/stats` | Admin | Dashboard data; change settings |
| `POST /api/admin/volunteers` | Admin | Invite, reset, sign out, disable, enable |
| `GET /api/admin/activity` | Admin | Admin actions |
| `POST /api/invite` | Anyone with an invite link | Check the link; set the password |
| `GET`, `POST /api/admin/meal-access` | Admin | Meal switches |
| `POST /api/admin/undo` | Admin | Undo a meal |
| `GET /api/admin/logs`, `/export-claims` | Admin | Audit trail; Excel and CSV exports |
| `GET /api/member-link` | Anyone | The staff address while Member Login is on, otherwise `null` |
| `GET /api/certificates/<code>/<n>/download` | Anyone with the code | One certificate, once released (`<n>` = `proceedings`: authors only) |
| `GET /api/proceedings/download` | Anyone | The proceedings PDF, once it is in Drive (100 an hour per network) |

"Volunteer" endpoints need the volunteer login. An admin who wants to scan signs
in as a volunteer too.

### Adding a setting to the dashboard

Settings are fields on one document, `settings` / `flags`. `adminLinkVisible`
(Member Login) is a small example to copy:

1. Add the field to `SettingsDoc` and `AdminStatsData` in `lib/types.ts`, and to
   `lib/models/Settings.ts`.
2. Add a function that reads it to `lib/flags.ts`. A missing value must mean the
   safe choice.
3. In `app/api/admin/stats/route.ts`, return it from `GET` and add an `action` to
   `POST` that checks the value and calls `logAdmin()`.
4. Add the control to `AdminDashboard.tsx`. Ask for confirmation if the change
   affects the public.
5. Add a test to `tests/e2e/05-admin-dashboard.test.ts`, and update this guide.

### The installable staff app

`public/sw.js` keeps static files so the staff app opens quickly, and shows an
offline page when there is no connection. It never stores `/api/` answers.
Raise `CACHE_VERSION` when you change that file, so phones drop their old copies.

---

## 22. Troubleshooting

| Symptom | Likely cause |
|---|---|
| Staff page is 404 | Wrong slug, or `SCANNER_SLUG` changed: check `.env` and restart `next dev`. |
| Everyone gets "No meal is live" | All meals are off. Switch one on: dashboard → Overview. |
| A gated person is refused with "Attendance not marked" | Not marked present **today**; mark them, or switch them on by hand for that meal. |
| Attendance says "No meal on Day N" | They have no meal that day, so there is nothing to open. Correct. |
| Scanning either of a person's cards gives "Already served" | Correct: one meal per person, whichever card. |
| `generate-qrs` refuses a colour | Too light against white; pick a darker shade (contrast ≥ 4). |
| A printed card stopped working | The person was reissued (§13) or the database was reset. Regenerate and reprint. |
| Volunteer cannot sign in | Wrong password, too many tries, or disabled. Check their status in the Volunteers tab, and press **Reset** or **Enable**. |
| Member Login does not appear in the footer | The switch is off, or it was changed less than 30 seconds ago. Reload the page. |
| Old code or hydration errors on localhost | The service worker had old files. Reload twice, or clear the site data in DevTools. |

**Still stuck?** For any assistance, contact **Aryan Ghosh** (CSE '27, HITK).

- Phone: 9830070661
- Email: [ghosharyan05@gmail.com](mailto:ghosharyan05@gmail.com)

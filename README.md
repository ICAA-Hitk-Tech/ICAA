# ICAA

The website and event system of the **International Conference on Applied
Algorithms (ICAA)**, organised by the Department of Computer Science and
Engineering, Heritage Institute of Technology, Kolkata.

Live site: [icaa.co.in](https://icaa.co.in)

One Next.js app does two jobs:

1. **The public website**: programme, speakers, registration, venue and so on,
   with a separate set of pages for each year.
2. **The event system**: a QR code for every participant, a meal and attendance
   scanner for volunteers, an admin dashboard, and certificate downloads.

## Which guide to read

| Guide | Read it when you want to |
|---|---|
| **README.md** (this file) | Understand the project, run it, and find your way around |
| [**CONTRIBUTING.md**](./CONTRIBUTING.md) | Change content or code, deploy, **launch a new year**, or hand the project over |
| [**QR_SYSTEM_GUIDE.md**](./QR_SYSTEM_GUIDE.md) | Work on or operate QR codes, meals, attendance, the admin dashboard or certificates |

---

## Quick start

You need **Node.js 20.9 or newer** and npm.

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. It redirects to the current year.

The public pages run without any configuration. The scanner, dashboard and
certificates need a `.env` file with a database and secrets: see
[Environment variables](#environment-variables).

---

## How the years work

Every edition from **2027 onwards lives in this repository**, side by side, each
with its own pages, components, content and design. Older editions were built
elsewhere, and the site only links to them.

| Edition | Where it lives |
|---|---|
| 2014, 2025, 2026 | Outside this repository. Links are in `YEAR_LINKS` in `lib/config.ts` |
| **2027** | This repository, at `/2027`. **Current edition** |
| 2028, 2029, … | This repository, at `/2028`, `/2029`, … |

An edition is the same folder name in up to six places:

| Folder | Holds |
|---|---|
| `app/<year>/` | Pages: `app/2027/program/page.tsx` is `/2027/program` |
| `components/<year>/` | Components, including that year's navbar and footer |
| `constants/<year>/` | **Content**: dates, speakers, committees, fees, programme. Most updates happen here |
| `styles/<year>/` | Colours and fonts |
| `utils/<year>/` | Small helpers |
| `public/<year>/` | Files to download, such as the schedule PDF |

`lib/config.ts` says which edition is current:

- `ACTIVE_YEAR`: `/` redirects to this year.
- `PREVIOUS_YEARS`: years listed in the navbar's year menu.
- `YEAR_LINKS`: addresses of editions hosted elsewhere. A year without an entry
  opens `/<year>` on this site.

> **Two things to know**
>
> - **The event system is shared, not per year.** It serves one edition at a
>   time, and moving it to a new year stops the old year's QR codes and
>   certificate pages from working.
> - **Changing `ACTIVE_YEAR` alone does not launch a new year.** The 2027 pages
>   read it too, so they must be fixed to 2027 first.
>
> Both are covered in
> [Launching a new year](./CONTRIBUTING.md#5-launching-a-new-year).

---

## Project layout

```text
app/
  page.tsx                 "/" -> the current year
  layout.tsx               root layout: fonts, colours, default SEO and link preview
  sitemap.ts, robots.ts    search engines
  2027/                    the 2027 website, one folder per page
  [scannerSlug]/           staff app at a secret address: scanner, login, admin/
  certificates/[id]/       the page a participant's QR opens
  api/                     server endpoints for the event system
  manifest.webmanifest/    lets staff install the app on a phone
components/2027/           UI for the 2027 website
constants/2027/            content, meal slots, participant categories, QR colours
styles/2027/globals.css    design tokens (Tailwind v4)
utils/2027/                helpers
lib/                       shared code: config, database, auth, scan and meal rules
scripts/                   command-line tools: seed, QR codes, certificates, admin
public/                    static files, app icons, service worker (sw.js)
tests/                     unit/ and e2e/
```

These folders are **git-ignored**, so a fresh clone does not have them. Get them
from the previous maintainer:

| Folder | Holds |
|---|---|
| `data/` | `master.csv`, the participant list (personal data) |
| `out/` | Generated QR codes and `token_map.csv` (**contains every secret code**) |
| `docs/` | Design sources for banners, certificates and ID cards |

---

## Tech stack

| Area | Used |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS v4 |
| Database | MongoDB |
| Images | Cloudinary, listed in `constants/<year>/cloudinary_images.ts` |
| Certificates | Google Drive, read through a service account |
| Tests | Vitest |
| Hosting | Vercel |

Next.js 16 differs from older versions. Check the guides in
`node_modules/next/dist/docs/` before relying on memory or older tutorials.

---

## Environment variables

Create `.env` in the project root. **Never commit it.** The deployed site needs
the same variables in the Vercel project settings.

| Variable | Needed for | What it is |
|---|---|---|
| `SITE_URL` | Everything | Address of the site, with no slash at the end. It is printed inside every QR code |
| `GOOGLE_SITE_VERIFICATION_TOKEN` | Website | Google Search Console verification |
| `NEXT_PUBLIC_SUBMISSION_URL` | Website | Link opened by the paper submission button |
| `MONGODB_URI`, `MONGODB_DB` | Event system | Database connection and name |
| `AUTH_SECRET` | Event system | Signs staff logins. 32 or more random characters |
| `ADMIN_MASTER_KEY` | Event system | Password for the admin dashboard |
| `SCANNER_SLUG` | Event system | Secret address of the staff app |
| `DRIVE_FOLDER_ID`, `GOOGLE_SA_KEY` | Certificates | Google Drive folder and service account key |
| `SCAN_IGNORE_WINDOW` | Testing | `1` accepts scans outside meal times. Use `0` for the real event |

Examples and details are in
[QR_SYSTEM_GUIDE.md, section 4](./QR_SYSTEM_GUIDE.md#4-configuration-env).

---

## Commands

**Website**

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build, then run it |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm test` | Unit tests |
| `npm run test:e2e` | End-to-end tests. Needs the dev server and the database in `.env` |

**Event system** (these use the database in `.env`, so check which one it is first)

| Command | What it does |
|---|---|
| `npm run validate-master` | Check `data/master.csv` |
| `npm run seed` | Load participants into the database |
| `npm run generate-qrs` | Make the QR images in `out/qrs/` |
| `npm run verify-qrs` | Read every QR image back and check it |
| `npm run contact-sheet` | A4 test print of all QR codes |
| `npm run split-certs` | Split the merged PDFs in `data/certificates/` into one certificate per person |
| `npm run sync-certs` | Match certificate PDFs in Google Drive to participants |
| `npm run admin report` | Meal counts. More commands are in the [guide](./QR_SYSTEM_GUIDE.md#15-command-line-admin) |
| `npm run preflight` | Health check before the event |

**Volunteers** have no command. An admin creates a one-time invite link in the
dashboard and sends it to them, and they choose their own password. See
[QR_SYSTEM_GUIDE.md, section 8](./QR_SYSTEM_GUIDE.md#8-staff-sign-in-two-kinds-only).

---

## Deployment

The site is hosted on Vercel. `main` is the live site, and `feat--staging` is
where work is tested first. See
[CONTRIBUTING.md](./CONTRIBUTING.md#4-workflow-and-deployment).

## Contact

For any assistance, contact **Aryan Ghosh** (CSE'27, HITK).

- Phone: 9830070661
- Email: [ghosharyan05@gmail.com](mailto:ghosharyan05@gmail.com)

## Licence

[MIT](./LICENSE)

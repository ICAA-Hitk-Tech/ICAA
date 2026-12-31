# Contributing to ICAA

How to change, check, deploy and hand over the ICAA website. Read
[README.md](./README.md) first for the overview. For QR codes, meals, the admin
dashboard and certificates, read [QR_SYSTEM_GUIDE.md](./QR_SYSTEM_GUIDE.md).

1. [Setting up](#1-setting-up)
2. [Updating content](#2-updating-content)
3. [Code conventions](#3-code-conventions)
4. [Workflow and deployment](#4-workflow-and-deployment)
5. [Launching a new year](#5-launching-a-new-year)
6. [Handing the project over](#6-handing-the-project-over)

---

## 1. Setting up

You need **Node.js 20.9 or newer**, npm and Git.

```bash
git clone https://github.com/ICAA-Hitk-Tech/ICAA.git
cd ICAA
npm install
npm run dev
```

That is enough for the public pages. For the scanner, dashboard and
certificates, create a `.env` file as described in the
[README](./README.md#environment-variables).

> **Use a staging database on your computer, never the live one.** Scripts such
> as `npm run seed`, and the end-to-end tests, write to whichever database is in
> `.env`.

---

## 2. Updating content

Most changes need no new code. Text and data are in `constants/<year>/`:

| To change | Edit in `constants/2027/` |
|---|---|
| Announcements on the home page | `announcements.ts` |
| Important dates | `importantDates.ts` |
| Invited speakers | `keynoteSpeakers.ts` |
| Organisers and program committee | `organisers.ts`, `programComm.ts` |
| Programme schedule | `program.ts` |
| Accepted papers and proceedings | `acceptedPapers.ts`, `proceedings.ts` |
| Call for papers and submission rules | `callForPapers.ts`, `paperSubmission.ts` |
| Registration fees | `registrationFees.ts` |
| Venue, hotels, travel and sights | `venue.ts`, `hotels.ts`, `relocation.ts`, `attractions.ts` |
| Navbar and footer links | `navItems.ts` |
| Image addresses, including the link preview (`og_image`) | `cloudinary_images.ts` |
| Meals and their dates, participant categories, QR colours | `mealSlots.ts`, `categories.ts`, `qrStyle.ts`. Read the [QR guide](./QR_SYSTEM_GUIDE.md) first |

Some text is written in the pages themselves, such as the dates in
`components/2027/home/HeroSection.tsx`. If it is not in the constants, search
the year's folders for it.

### Common tasks

**Add an image.** Upload it to Cloudinary, add its link to
`cloudinary_images.ts`, and use `images.<name>`. For a large image, let
Cloudinary shrink it by adding options after `/upload/`, for example
`c_fill,w_1200,h_630,q_auto,f_jpg`. Link previews should be 1200 × 630.

**Add a page.** Create `app/2027/<name>/page.tsx` with its own `metadata`, link
it in `navItems.ts`, and add it to `app/sitemap.ts`. Do not add staff or private
pages to the sitemap.

**Update a page's date in the sitemap.** Change its `lastModified` in
`app/sitemap.ts`. It is not automatic.

**Open or close paper submission.** Set `IS_LIVE` and `IS_CLOSED` at the top of
`app/2027/papersubmission/page.tsx`. `IS_CLOSED` wins over `IS_LIVE`. The link
itself is `NEXT_PUBLIC_SUBMISSION_URL`; redeploy after changing it.

**Change the schedule.** The page comes from `program.ts`, but the PDFs are
separate files made by hand, so **update both**. A download button appears only
if its file exists in `public/2027/schedule/` with exactly this name, capital
letters included:

- `ICAA-2027-Program-Schedule.pdf`
- `ICAA-2027-Day-1-Schedule.pdf`, and the same for days 2 and 3

The check happens when the site is built, so redeploy after adding a file.

**Mark a talk as online.** Add `mode: "Online"` to it in `program.ts`. For the
speaker cards, set `isOnline: true` in `keynoteSpeakers.ts`.

---

## 3. Code conventions

- **Check the Next.js version.** This is Next.js 16. Read the relevant guide in
  `node_modules/next/dist/docs/` before using an API you know from an older
  version. `AGENTS.md` tells AI coding tools the same.
- **Server components by default.** Add `"use client"` only for state, effects
  or event handlers.
- **Keep each year separate.** Code in a `2027` folder must not import from
  another year's folder. Code for every year goes in `lib/`.
- **Content goes in `constants/`**, not in components.
- **Use the design tokens** in `styles/<year>/globals.css` (`bg-paper`,
  `text-ink`, `bg-grove-600`) instead of hex values.
- **Images** use `<Image>` from `next/image` with an `alt` text. New image hosts
  must be allowed in `next.config.ts`, and so must a new Cloudinary account.
- **Check phone, tablet and laptop widths.** The navbar shows its full menu from
  1280 px and the hamburger menu below that.
- **Every admin endpoint must check the session** on the server with
  `getAdminSession()`. Hiding a button is not protection.
- **Never commit** `.env`, `data/`, `out/`, participant details, passwords or
  the staff address.

---

## 4. Workflow and deployment

| Branch | Purpose |
|---|---|
| `main` | The live site, `icaa.co.in` |
| `feat--staging` | Work is tested here before it goes live |

1. Start from an up-to-date `feat--staging`.
2. Make the change, and check it in the browser.
3. Run the checks:

   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```

   All of them should pass. If you changed the event system, also run
   `npm run test:e2e` with the dev server running.
4. Commit and push to `feat--staging`. Keep one logical change per commit: a
   small change is one commit, and unrelated changes are separate ones. Every
   push can start a Vercel build, so push once when the work is ready.
5. Check the staging deployment.
6. Open a pull request from `feat--staging` to `main`. Merging it updates the
   live site.

**Changed an environment variable?** Update it in Vercel and redeploy.

**Build fails with a `next/font/google` error?** Fonts are downloaded during the
build, and that sometimes fails. Run the build again.

**Seeing old code or hydration errors on localhost?** Reload twice. If it
continues, open DevTools → Application → Storage → **Clear site data**, and
restart `npm run dev`.

---

## 5. Launching a new year

This example creates **2028**. Use Git Bash on Windows for the commands. Work on
a branch, and commit after each stage.

There are two separate switches, and they do not have to happen together:

| | Stage A to C: the website | Stage D: the event system |
|---|---|---|
| Moves | Public pages | QR codes, scanner, dashboard, certificates |
| When | When the 2028 site is ready to announce | When 2027 certificate downloads can end, and before 2028 QR codes are made |
| Effect on 2027 | Its pages stay online at `/2027` | **2027 QR codes and certificate pages stop working** |

### Stage A: create the 2028 folders

**1. Copy the folders and point them at 2028.**

```bash
for d in app components constants styles utils; do
  cp -r $d/2027 $d/2028
done

grep -rl "/2027" app/2028 components/2028 constants/2028 styles/2028 utils/2028 \
  | xargs sed -i 's#/2027#/2028#g'

mkdir -p public/2028/schedule
```

**2. Fix each edition to its own year.** These five files read `ACTIVE_YEAR`:

- `app/<year>/layout.tsx`
- `app/<year>/page.tsx`
- `components/<year>/layout/Navbar.tsx`
- `components/<year>/layout/Footer.tsx`
- `constants/<year>/navItems.ts`

If they are left as they are, the 2027 site will call itself 2028 and its menu
will open 2028 pages. In **both** 2027 and 2028:

- Create `constants/<year>/year.ts` containing `export const YEAR = 2027;` (or
  `2028`).
- In the five files, use `YEAR` from there instead of `ACTIVE_YEAR` from
  `@/lib/config`.

You only do this once per edition. For 2029, 2028 is already fixed: copy it and
change the number in `year.ts`.

**3. Give the 2027 pages their own title.** The root layout adds
`ICAA <ACTIVE_YEAR>` to every page title. Add this to `metadata` in
`app/2027/layout.tsx`, and the same with 2028 in `app/2028/layout.tsx`:

```ts
title: { default: "ICAA 2027", template: "ICAA 2027 %s" },
```

**4. Check.** `npm run typecheck` should pass, and both `/2027` and `/2028`
should open.

### Stage B: fill in 2028

- [ ] Replace the content in `constants/2028/`. Clear the lists that are not
      known yet, such as speakers, papers, committees and the schedule.
- [ ] Find dates and names that are still from 2027:

      ```bash
      grep -rnE "2027|ICAA ?27" app/2028 components/2028 constants/2028
      ```

      The home page dates are in `HeroSection.tsx`, and the dates given to
      search engines (`startDate`, `endDate`) are in `app/2028/page.tsx`.
- [ ] Set the new colours in `styles/2028/globals.css`, and the new images in
      `constants/2028/cloudinary_images.ts`, including `og_image`.
- [ ] Set `IS_LIVE` and `IS_CLOSED` for paper submission, and get the new
      submission link.
- [ ] If the schedule PDF will be in `public/2028/schedule/`, add a rule for it
      in `next.config.ts` next to the 2027 one, and rename the files in
      `constants/2028/program.ts`.

### Stage C: make 2028 the current year

- [ ] `lib/config.ts`: set `ACTIVE_YEAR = 2028`, and add 2027 to the front of
      `PREVIOUS_YEARS`. Do not add 2027 to `YEAR_LINKS`: without an entry, it
      opens `/2027` on this site.
- [ ] `app/layout.tsx`: import the styles and images from 2028.
- [ ] `components/2027/layout/Navbar.tsx`: the year menu lists only
      `PREVIOUS_YEARS`, in two places (laptop and phone). Add `ACTIVE_YEAR` to
      both lists, so visitors on 2027 can get to 2028.
- [ ] `app/sitemap.ts`: it lists the pages of `ACTIVE_YEAR`. Remove pages 2028
      does not have, update the dates, and add the 2027 pages if they should
      stay in the sitemap.
- [ ] `public/sw.js`: add `/2028` to `isPublicPage`, next to `/2027`.
- [ ] Update `NEXT_PUBLIC_SUBMISSION_URL` in Vercel.
- [ ] Check `/`, `/2028` and `/2027` at phone and laptop widths. Look at the
      colours of **both** years: the root layout loads the current year's styles
      on every page, and each older layout loads its own on top.
- [ ] Run all the checks in [section 4](#4-workflow-and-deployment), test on
      staging, then merge to `main`.
- [ ] Submit the sitemap again in Google Search Console.
- [ ] Update the edition table in `README.md`.

### Stage D: move the event system to 2028

**Before you start**, agree with the organisers when 2027 certificate downloads
end. The app understands one participant ID prefix (`ICAA27`) and one database at
a time, so after this stage a 2027 QR code opens a 404. To keep both years
working, the certificate pages would first need code to support two editions.

The steps are in
[QR_SYSTEM_GUIDE.md, section 20](./QR_SYSTEM_GUIDE.md#20-moving-to-a-new-edition).

---

## 6. Handing the project over

For any assistance, or for access to anything below, contact **Aryan Ghosh** (CSE '27, HITK).

- Phone: 9830070661
- Email: [ghosharyan05@gmail.com](mailto:ghosharyan05@gmail.com)

These are not in the repository. Pass them on privately, never by commit, issue
or group chat.

**Access**

- [ ] GitHub organisation `ICAA-Hitk-Tech`
- [ ] Vercel project, and the `icaa.co.in` domain
- [ ] MongoDB, both the staging and live databases
- [ ] Cloudinary. Images are in **two** accounts, `dbazcvqyt` and `dvapbwk7l`
- [ ] Google Drive certificate folder and the Google Cloud service account
- [ ] Google Search Console

**Files**

- [ ] `.env` values for staging and live
- [ ] `data/master.csv`
- [ ] `out/`, or at least `token_map.csv`
- [ ] `docs/design/`: sources for banners, certificates and ID cards

**After the handover**, change `ADMIN_MASTER_KEY`, `AUTH_SECRET`, `SCANNER_SLUG`
and the database password, so people who have left no longer have access.

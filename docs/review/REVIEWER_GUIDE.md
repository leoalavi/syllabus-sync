# University review environment: reviewer guide

Prepared 1 December 2026, updated 2 December 2026, for Macquarie University's internal review (Macquarie Commercialisation, ref 2026-067).

This is a private environment that only invited reviewers can open. Every account, unit, assessment, timetable, event and profile in it is **synthetic**. It holds no real student data, no production credentials and no administrative access.

> Syllabus Sync, Sylla and Campus Navigation are independently developed and are not officially affiliated with, endorsed by, or operated by Macquarie University.

## Getting in

| Product                 | Address                                       |
| ----------------------- | --------------------------------------------- |
| Syllabus Sync           | `https://review.syllabus-sync.app`            |
| Sylla                   | `https://sylla-review.syllabus-sync.app`      |
| Campus Navigation (web) | `https://navigation-review.syllabus-sync.app` |

1. **Open any address.** Cloudflare Access asks for your University email address and sends a one-time code. Only invited addresses are accepted.
2. **Sign in to Syllabus Sync** with one of the three reviewer accounts. Their passwords are sent to you separately.

   | Account                              | Persona (fictional)                         |
   | ------------------------------------ | ------------------------------------------- |
   | `reviewer1@review.syllabus-sync.app` | Alex Morgan, Information Technology, Year 2 |
   | `reviewer2@review.syllabus-sync.app` | Priya Nair, Commerce, Year 1                |
   | `reviewer3@review.syllabus-sync.app` | Sam Okafor, Arts, Year 3                    |

3. **Use Sylla.** It shares the Syllabus Sync sign-in, so no second sign-in is needed.
4. **Use Campus Navigation.** It needs no account.

A banner on every page marks the environment and links the three products. The guide is also at `https://review.syllabus-sync.app/review`.

You can add, edit and delete data in the reviewer accounts. A reset restores them.

## Product functionality and review-environment limitations

The products are complete as described in sections 1 to 3. A few things are **deliberately switched off or replaced in this review environment only**. They are limits of the review setup, not of the products:

| Limitation in this environment                       | Why                                                                               | What you see instead                                                                                                                           |
| ---------------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sylla AI preview mode**                            | Live AI (Google Gemini) stays off until its terms and cost controls are confirmed | Fixed sample replies, labelled as such on every Sylla screen. Chat, study tools, usage limits and data handling work as they will with live AI |
| **University campus map withheld**                   | University permission pending                                                     | Google Maps with OpenStreetMap building locations, in Syllabus Sync and Campus Navigation                                                      |
| **Some campus photos replaced**                      | Photographer still being confirmed; some show University signage                  | A neutral background. The team's 360° panoramas are included                                                                                   |
| **Fictional academic data**                          | Course Handbook and key-dates permission pending; no real student data            | Fictional units, assessments, timetables, key dates, events and profiles                                                                       |
| **Live transport departures unavailable**            | No Transport for NSW key is configured for the review                             | Campus Navigation's departure card says so; directions still work                                                                              |
| **Registration, email, push and scheduled jobs off** | Private review; no messages leave the environment                                 | Use the three reviewer accounts                                                                                                                |

---

## 1. Syllabus Sync

**What it is:** a web planner for students. It covers units, a weekly class timetable, deadlines, to-dos, a calendar, a campus events feed and basic campus support. It also has light gamification (XP and streaks).

**What to try:**

- **Home:** today's classes, next deadline, workload and the week at a glance.
- **Calendar:** month, week, day and agenda views of classes, assessments and events.
- **Feed:** campus events, which you can add to the calendar.
- **Campus:** building search with the Google map.
- **Settings:** theme, 35 languages and notification preferences.

**Data in this environment:**

- **Synthetic.** Each account has four fictional units, and their codes use subject prefixes the University doesn't use (for example `CODE2140`). There are 8–12 assessments, a weekly timetable, to-dos, personal events, notifications and 12 fictional campus events. Dates move with the current week, so the calendar is always populated.
- **Unit search** offers only the 12 fictional units. The production app's Course Handbook unit list (code, title, credit points, level, school and a link) is **removed from this build**.
- **Calendar key dates** are a fictional session. The University's published academic dates are **removed from this build**.
- **Campus page:** this environment shows the Google map only. The University's campus map and the overlays derived from it are **withheld** until the University confirms they may be included (see section 4).

**Data sources in production** (for reference):

- the student's own entries;
- Course Handbook unit facts (code, title, credit points, level, school, unit type, link);
- the University's published key dates;
- building locations from OpenStreetMap;
- Google Maps Platform;
- weather from Google Weather and Open-Meteo.

## 2. Sylla

**What it is:** an AI study assistant. It helps break down tasks, plan study time and explain concepts. It's available inside Syllabus Sync (sidebar panel) and at its own address.

**What to try:**

- **AI preview mode:** while live AI is switched off, Sylla's replies are fixed sample text, not AI-generated. Every Sylla screen says so, and so do the banner and `/review` page. Live AI (Google Gemini) is switched on only after its terms are confirmed.
- **Update, 16 December 2026:** the AI provider now proposed for production is Cloudflare Workers AI (Gemma, an open model), not Google Gemini. It is also switched off. This review environment hasn't changed since 2 December, so its screens still name Gemini.
- Ask it to plan the week or break down an upcoming assessment. It uses the signed-in account's synthetic units, deadlines and to-dos.
- Attach a short PDF or text file of your own and ask for a summary.

**How it works:**

| Aspect       | Detail                                                                                                                                              |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Context      | Only the signed-in student's own Syllabus Sync units (max 12), upcoming deadlines (15) and open to-dos (10), read under that student's own session. |
| Files        | One PDF or text file per message. The text is extracted in memory and sent once. **The file is not stored.**                                        |
| Chat history | Kept in the browser only, per account.                                                                                                              |
| Model        | Google Gemini, through server-side calls only; the key is never sent to the browser. **In this environment: AI preview mode (sample replies).**     |
| Limits       | Each account: 5 messages a minute, 20 a day, 200 a month. The whole environment is capped at 100 requests a day, and replies are length-capped.     |

> **Sylla does not scrape, index or ingest University Unit Guides or Course Handbook content.** It has no web access and no retrieval over University material. Retrieval over University content is switched off in code, not by a setting, and a test fails if anything that could do it is added. It stays off unless the University gives written permission.

## 3. Campus Navigation

**What it is:** a campus wayfinding companion for Open Day visitors, new students and anyone finding their way around campus. It's a mobile app (iOS and Android, not yet released). A web build is provided here **for private review only**; it is not a public web product.

**What to try:**

- building search and categories (student services, faculties, food, parking);
- off-campus place search (Google Places), which opens the chosen place in Google Maps;
- walking, driving and transit directions (Google Routes);
- 360° panoramas of selected buildings;
- saved buildings;
- Settings, including accessibility options.

**Data:**

- **Building list and locations:** the app's own dataset; coordinates are from OpenStreetMap.
- **360° panoramas:** captured by the team.
- **Map:** OpenStreetMap, or Google Maps when a key is configured.
- **Live transport:** Transport for NSW Open Data in production. **Unavailable in this environment** (no key configured); the departure card says so.
- **Home and building photos:** photos whose photographer is still being confirmed, or that show University signage, are **replaced with a neutral background** in this build.
- **No account** is needed or used.
- **University campus map and overlays:** withheld in this build, as in Syllabus Sync. Only the Google/OpenStreetMap map is offered, and onboarding doesn't mention the campus map.

## 4. Outstanding University permissions

Nothing in this environment should be read as an assumption that permission has been given. Attribution is shown where appropriate, but it is **not** treated as a substitute for permission.

| Item                                                                             | Status             | In this environment                                     |
| -------------------------------------------------------------------------------- | ------------------ | ------------------------------------------------------- |
| Course Handbook unit facts and handbook links                                    | Pending            | Removed; replaced by fictional units                    |
| Unit Guides (referencing; any retrieval)                                         | Pending            | Not used; retrieval disabled in code                    |
| Key academic dates                                                               | Pending            | Removed; fictional session dates                        |
| Campus map, its derived overlays, and the crest and wordmark it contains         | Pending            | Withheld; Google/OpenStreetMap only                     |
| Map credit wording                                                               | Pending            | No University credit is shown while the map is withheld |
| Building names, codes and addresses                                              | Pending (data use) | Used for location search                                |
| Campus photos showing University signage (photographer being confirmed)          | Being confirmed    | Replaced with a neutral background                      |
| Use of the University's name in product descriptions and independence statements | Pending            | Independence statement shown throughout                 |
| Distribution (app stores), promotion, adding further users                       | On hold            | No public release; no new registrations                 |

Questions or issues: `leo@leoalavi.dev`.

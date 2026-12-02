/**
 * The three products as linked from the private University review
 * environment. URLs come from the deployment's existing public variables, so
 * the review build points at the review hosts and nothing here is hard-coded.
 */

function httpUrl(value: string | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null;
  } catch {
    return null;
  }
}

export interface ReviewProduct {
  id: 'syllabus-sync' | 'sylla' | 'campus-navigation';
  name: string;
  url: string | null;
  summary: string;
  /** Full disclaimer, adapted from Macquarie Commercialisation's suggested wording. */
  disclaimer: string;
}

/**
 * Disclaimers adapted (1 Dec 2026) from the wording Macquarie
 * Commercialisation suggested for Campus Navigation, to match what each
 * product actually shows. They state independence and ownership; they are NOT
 * a statement that University material may be reproduced.
 */
export const DISCLAIMERS = {
  syllabusSync:
    'Syllabus Sync is an independent project created to help students plan their studies. It is not affiliated with, endorsed by, sponsored by, or officially connected to Macquarie University or any of its subsidiaries. Macquarie University names, building names, unit information and associated trademarks remain the property of Macquarie University. Building locations © OpenStreetMap contributors; maps © Google.',
  sylla:
    'Sylla is an independent AI study assistant. It is not affiliated with, endorsed by, sponsored by, or officially connected to Macquarie University or any of its subsidiaries. It does not scrape, index or ingest University Unit Guides or Course Handbook content.',
  campusNavigation:
    'Campus Navigation is an independent project created to assist students, staff and visitors with campus navigation. It is not affiliated with, endorsed by, sponsored by, or officially connected to Macquarie University or any of its subsidiaries. Building names and associated trademarks remain the property of Macquarie University. Map data © OpenStreetMap contributors; map imagery © Google, where shown.',
} as const;

/** Approved independence wording (provisional pending written confirmation). */
export const REVIEW_INDEPENDENCE_STATEMENT =
  'Syllabus Sync, Sylla and Campus Navigation are independently developed and are not officially affiliated with, endorsed by, or operated by Macquarie University.';

export const REVIEW_PRODUCTS: readonly ReviewProduct[] = [
  {
    id: 'syllabus-sync',
    name: 'Syllabus Sync',
    url: httpUrl(process.env.NEXT_PUBLIC_APP_URL),
    summary:
      'Student planner: units, class timetable, deadlines, to-dos, calendar, events feed and basic campus support.',
    disclaimer: DISCLAIMERS.syllabusSync,
  },
  {
    id: 'sylla',
    name: 'Sylla',
    url: httpUrl(process.env.NEXT_PUBLIC_SYLLA_URL),
    summary:
      "AI study assistant that uses only the signed-in student's own Syllabus Sync data and files they attach. It does not scrape, index or ingest University Unit Guides or Course Handbook content.",
    disclaimer: DISCLAIMERS.sylla,
  },
  {
    id: 'campus-navigation',
    name: 'Campus Navigation',
    url: httpUrl(process.env.NEXT_PUBLIC_CAMPUS_NAV_WEB_URL),
    summary:
      'Campus wayfinding companion: buildings, services, routes and 360° building panoramas. No sign-in needed.',
    disclaimer: DISCLAIMERS.campusNavigation,
  },
];

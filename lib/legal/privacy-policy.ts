import { APP_CONFIG, UNIVERSITY_CONFIG } from '@/lib/config';
import type { LegalDocumentContent } from '@/lib/legal/types';

/**
 * Ecosystem privacy policy (DRAFT).
 *
 * Every factual statement here was checked against the code on 2026-11-30.
 * docs/legal/REVIEW_NOTES.md lists the evidence and the items that must be
 * confirmed or switched on before this is published. Do not add claims such as
 * "we never store X" without verifying them in all three codebases.
 */
const contact = APP_CONFIG.contactEmail;
const uni = UNIVERSITY_CONFIG.name;

export const PRIVACY_POLICY: LegalDocumentContent = {
  title: 'Privacy Policy',
  lastUpdated: '2026-12-01',
  status: 'draft',
  draftNotice:
    'Draft for review. This policy has not yet been reviewed by a lawyer and may change before the products are publicly launched. The English version is the authoritative version; translations will follow.',
  intro: [
    `This policy explains what personal information the Syllabus Sync ecosystem collects, why, where it goes and how long it is kept. The ecosystem has three products, which handle data differently: Syllabus Sync (academic planning), Sylla (an AI study assistant) and Campus Navigation (a campus wayfinding app). Sections 2 to 4 describe each product separately.`,
    `The products are developed by Leo Alavi and Mohammad Raouf Abedini (Perky Coders). They are independently developed and are not officially affiliated with, endorsed by, or operated by ${uni}. ${uni} does not receive your data from us.`,
    `We aim to handle personal information in line with the Australian Privacy Principles in the Privacy Act 1988 (Cth).`,
  ],
  sections: [
    {
      id: 'summary',
      title: '1. Summary',
      blocks: [
        {
          type: 'ul',
          items: [
            'We collect what each product needs to work: your account and planning data in Syllabus Sync, your questions to Sylla, and your location while you navigate in Campus Navigation.',
            'We do not sell personal information, show advertising or use advertising trackers.',
            'Sylla sends your questions, and the Syllabus Sync data needed to answer them, to Google’s Gemini AI service.',
            'Location is used only when you allow it, and only for maps, directions, weather and nearby transport.',
            'You can export your Syllabus Sync data and delete your account at any time from Settings.',
          ],
        },
      ],
    },

    // ---------------------------------------------------------------- Syllabus Sync
    {
      id: 'syllabus-sync',
      product: 'Syllabus Sync',
      title: '2. Syllabus Sync',
      blocks: [
        { type: 'p', text: 'What we collect, and why:' },
        {
          type: 'table',
          head: ['Information', 'Why', 'Where it is stored'],
          rows: [
            [
              'Account: email address, name, password (stored only as a secure hash by our authentication provider), and if you choose them, Google sign-in, passkeys and two-factor authentication details',
              'To create and secure your account',
              'Supabase (authentication)',
            ],
            [
              'Profile: optional course, faculty, year of study and profile photo',
              'To personalise the app',
              'Supabase (database; profile photos in Supabase Storage, readable by anyone with the link)',
            ],
            [
              'Academic planning data you enter: units, deadlines, assessments, class times, events, to-dos, notes and progress (XP)',
              'To provide the planner, calendar, reminders and dashboard',
              'Supabase (database), visible only to you through access controls on every table',
            ],
            [
              'Preferences: language, theme, notification and reminder settings',
              'To remember your settings',
              'Supabase (database) and your browser',
            ],
            [
              'Push notification subscription (a browser-generated address and keys) if you turn on push notifications',
              'To send the reminders you ask for',
              'Supabase (database)',
            ],
            [
              'Security information: IP address, browser and device details, sign-in events and security-relevant actions',
              'To protect accounts, detect abuse and investigate incidents',
              'Supabase (database); IP-based rate-limit counters in Upstash',
            ],
            [
              'Sign-in sessions: our authentication provider records the IP address and browser of each active session',
              'To keep you signed in and let you sign out other devices',
              'Supabase (authentication)',
            ],
            [
              'Approximate location (rounded to about 1 km) if you allow location for the weather widget; your current position if you request directions on the Campus page',
              'To show local weather and walking directions',
              'Not stored by us; sent to the providers in section 5',
            ],
          ],
        },
        {
          type: 'p',
          text: `The unit list you pick from is a public list of ${uni} units (code, title, school and a link to the official Course Handbook). Choosing a unit saves only its code and title to your account.`,
        },
        {
          type: 'p',
          text: 'Syllabus Sync uses essential cookies only: cookies that keep you signed in (shared with Sylla on syllabus-sync.app so you sign in once), a security cookie that protects forms, and small settings stored in your browser. We do not use advertising or cross-site tracking cookies.',
        },
      ],
    },

    // ---------------------------------------------------------------- Sylla
    {
      id: 'sylla',
      product: 'Sylla',
      title: '3. Sylla (AI study assistant)',
      blocks: [
        {
          type: 'ul',
          items: [
            'Your messages: what you type is sent to our server and then to Google’s Gemini API to generate a reply. We do not store the text of your messages or Sylla’s replies on our servers.',
            'Your Syllabus Sync context: when you are signed in, Sylla loads your own units, upcoming deadlines and open to-dos (titles, unit codes and due dates) using your own session, and includes them with your message so answers can be personalised. Another student’s data cannot be loaded.',
            'Uploaded documents: signed-in students may attach a PDF or text file. Its text is extracted in memory on our server and sent to Gemini with your message. The file and its text are not stored by us after the reply.',
            'Chat history: saved conversations, flashcards and quizzes are stored only in your browser (local storage), separately for each account on that device. They are not uploaded to our servers. Clearing your browser data deletes them.',
            'Usage records: to enforce fair-use limits and control costs we record, for each request, the time, request type, AI model, message length, token counts and outcome. For signed-in students the record is linked to your account; for visitors who are not signed in it is linked to a random cookie identifier and a salted, one-way hash of your IP address (we do not store the IP address itself). Usage records are deleted after 45 days.',
          ],
        },
        {
          type: 'p',
          text: 'Google processes your messages under the Gemini API Additional Terms of Service. Those terms treat free (“unpaid”) and billed (“paid”) use differently. Under the unpaid terms, Google may use the content sent to it, including your messages, Syllabus Sync context and document text, to improve its products, and human reviewers may read it after Google separates it from our account. Under the paid terms, Google does not use the content to improve its products and keeps it for a limited period only to detect misuse, under its data processing terms. Until we confirm here that Sylla runs on Google’s paid service, assume the unpaid terms apply.',
        },
        {
          type: 'p',
          text: 'AI answers can be wrong or incomplete. Do not enter sensitive personal information (for example health details, passwords or other people’s information) into Sylla, and check important academic information against official university sources. Google’s terms require people using Sylla to be 18 or older.',
        },
        {
          type: 'p',
          text: `Sylla does not look up ${uni} websites or Unit Guides and does not have access to official university records.`,
        },
      ],
    },

    // ---------------------------------------------------------------- Campus Navigation
    {
      id: 'campus-navigation',
      product: 'Campus Navigation',
      title: '4. Campus Navigation',
      blocks: [
        {
          type: 'ul',
          items: [
            'No account: Campus Navigation does not ask you to sign up and does not collect your name or email address.',
            'Location: with your permission, the app uses your device location to show where you are, guide you to a destination and detect arrival. Location is used while the app is open; the app does not request background location. When you ask for directions, your starting coordinates and destination are sent to our routing service, which passes them to Google (Routes API) or OpenRouteService to calculate the route. When you view nearby transport, coordinates may be sent to Transport for NSW to find the closest stop.',
            'Camera: used only on your device to scan Open Day QR codes. Images are not uploaded.',
            'Stored on your device only: settings, favourites, onboarding progress and Open Day selections.',
            'Notifications: reminders you set (for example for Open Day sessions) are scheduled locally on your device. No push-notification address is sent to us.',
            'Maps: map tiles and data are loaded from Google Maps, or from OpenStreetMap when Google Maps is unavailable. These providers receive your IP address and device information when tiles load.',
            'Service logs: our routing and transport services record your IP address briefly to prevent abuse (rate limiting).',
          ],
        },
      ],
    },

    // ---------------------------------------------------------------- shared
    {
      id: 'providers',
      title: '5. Service providers',
      blocks: [
        {
          type: 'p',
          text: 'We use these providers to run the products. They process data on our behalf or under their own terms, and some are located outside Australia, so your information may be stored or processed overseas (including in the United States).',
        },
        {
          type: 'table',
          head: ['Provider', 'Used for', 'Products'],
          rows: [
            ['Supabase', 'Database, authentication, file storage, backend functions', 'All three'],
            [
              'Cloudflare',
              'Hosting, content delivery and security for the websites',
              'Syllabus Sync, Sylla',
            ],
            ['Vercel', 'Hosting for Sylla while it moves to Cloudflare', 'Sylla'],
            ['Google (Gemini API)', 'Generating Sylla’s answers', 'Sylla'],
            [
              'Google (Maps Platform)',
              'Maps, place search, place details and directions',
              'Syllabus Sync, Campus Navigation',
            ],
            ['Google Sign-In', 'Optional sign-in with a Google account', 'Syllabus Sync, Sylla'],
            ['OpenRouteService (HeiGIT)', 'Walking routes', 'Syllabus Sync, Campus Navigation'],
            [
              'OpenStreetMap',
              'Fallback map tiles and building coordinates',
              'Syllabus Sync, Campus Navigation',
            ],
            [
              'Transport for NSW Open Data',
              'Nearby stops and live departures',
              'Campus Navigation',
            ],
            [
              'Google Weather API and Open-Meteo',
              'Weather forecasts (approximate location only)',
              'Syllabus Sync',
            ],
            ['Resend', 'Sending account emails (verification, password reset)', 'Syllabus Sync'],
            ['Upstash', 'Rate-limit counters', 'Syllabus Sync'],
            ['Sentry', 'Error monitoring (see section 6)', 'All three, when enabled'],
            [
              'Cloudflare Web Analytics',
              'Privacy-friendly page statistics (see section 6)',
              'Websites, when enabled',
            ],
          ],
        },
      ],
    },
    {
      id: 'monitoring',
      title: '6. Error monitoring and analytics',
      blocks: [
        {
          type: 'p',
          text: 'To find and fix bugs we may use Sentry to receive error reports. Reports are configured to exclude passwords, sign-in tokens, API keys, form and request contents, Sylla messages and uploaded documents, academic data and precise location, and we do not use session recording.',
        },
        {
          type: 'p',
          text: 'To understand overall usage we may use Cloudflare Web Analytics on our websites. It does not use cookies, does not track you across sites and reports only aggregated statistics such as page views and country.',
        },
      ],
    },
    {
      id: 'retention',
      title: '7. How long we keep information',
      blocks: [
        {
          type: 'table',
          head: ['Information', 'Kept for'],
          rows: [
            [
              'Account, profile and academic planning data',
              'Until you delete it or delete your account',
            ],
            ['Security and audit logs', '90 days, then deleted automatically (see section 11)'],
            ['Sylla usage records', '45 days, then deleted automatically (see section 11)'],
            [
              'Sign-in sessions and sign-in records held by our authentication provider',
              'Until you sign out or the session expires; Supabase’s own sign-in records follow its retention schedule',
            ],
            [
              'Email verification and password reset codes; rate-limit counters',
              'Until they expire; expired entries are removed daily',
            ],
            [
              'Sylla chat history, Campus Navigation settings and favourites',
              'On your device until you delete them',
            ],
            [
              'Backups kept by our database provider',
              'Overwritten according to the provider’s backup schedule',
            ],
          ],
        },
      ],
    },
    {
      id: 'your-rights',
      title: '8. Your choices and rights',
      blocks: [
        {
          type: 'ul',
          items: [
            'Access and correction: view and edit your information in Syllabus Sync, or ask us for a copy.',
            'Export: download your Syllabus Sync data from Settings.',
            'Deletion: delete your account from Settings. This removes your account, profile, academic planning data, notification subscriptions and Sylla usage records linked to your account, and your profile photos (see section 11). Security logs keep the email address recorded at the time for up to 90 days as described above. If you own a shared schedule, deleting your account also deletes that schedule for its other members.',
            'Location and notifications: you can turn these off at any time in your browser or device settings.',
            'Sylla history: delete saved conversations in Sylla, or clear your browser data.',
          ],
        },
        {
          type: 'p',
          text: `To make a request or a complaint, email ${contact}. We aim to respond within 30 days. If you are not satisfied with our response, you can contact the Office of the Australian Information Commissioner (oaic.gov.au).`,
        },
      ],
    },
    {
      id: 'security',
      title: '9. Security',
      blocks: [
        {
          type: 'p',
          text: 'We use encryption in transit (HTTPS), access controls that limit each student to their own records, rate limiting, optional passkeys and two-factor authentication, and keep secret keys on our servers only. No system is perfectly secure; if we become aware of a data breach that is likely to cause serious harm, we will notify affected users and the regulator as required by law.',
        },
      ],
    },
    {
      id: 'children',
      title: '10. Age',
      blocks: [
        {
          type: 'p',
          text: 'The products are designed for university students and visitors. Sylla may only be used by people aged 18 or older, because its AI provider requires this. If you are under 18, you may use Syllabus Sync and Campus Navigation with the knowledge of a parent or guardian.',
        },
      ],
    },
    {
      id: 'status',
      title: '11. What is in place today, and what is still being switched on',
      blocks: [
        {
          type: 'p',
          text: 'We describe our intended practices above. Some of them depend on changes that are built and tested but not yet live. Until each item below is marked as in place, the previous behaviour applies.',
        },
        {
          type: 'table',
          head: ['Practice', 'Status'],
          rows: [
            ['Access controls limiting each student to their own records', 'In place'],
            ['Account deletion and data export from Settings', 'In place'],
            [
              'Weather location rounded to about 1 km',
              'Pending release; until then your precise location is sent to the weather provider',
            ],
            [
              'Profile photos removed when you delete your account',
              'Pending release; until then photos may remain at their link',
            ],
            [
              'Automatic deletion of security logs after 90 days',
              'Pending release; until then security logs are kept',
            ],
            [
              'Automatic deletion of Sylla usage records after 45 days',
              'Pending release; until then usage records are kept',
            ],
            [
              'Sylla on Google’s paid Gemini service',
              'Not confirmed; the unpaid terms in section 3 apply',
            ],
            [
              'Error monitoring (Sentry) and Cloudflare Web Analytics',
              'Not in use yet; when switched on, they follow section 6',
            ],
          ],
        },
      ],
    },
    {
      id: 'changes',
      title: '12. Changes and contact',
      blocks: [
        {
          type: 'p',
          text: `We will update this policy when our products or data practices change and show the date of the last update at the top. For significant changes we will notify signed-in users. Questions: ${contact}.`,
        },
      ],
    },
  ],
};

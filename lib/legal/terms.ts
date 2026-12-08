import { APP_CONFIG, UNIVERSITY_CONFIG } from '@/lib/config';
import type { LegalDocumentContent } from '@/lib/legal/types';

/**
 * Ecosystem terms of use (DRAFT). See docs/legal/REVIEW_NOTES.md.
 *
 * Australian Consumer Law guarantees cannot be excluded, so the disclaimer and
 * liability clauses are expressly subject to them (the previous terms tried to
 * exclude all warranties outright).
 */
const contact = APP_CONFIG.contactEmail;
const uni = UNIVERSITY_CONFIG.name;

export const TERMS: LegalDocumentContent = {
  title: 'Terms of Use',
  lastUpdated: '2026-12-08',
  status: 'draft',
  draftNotice:
    'Draft for review. These terms have not yet been reviewed by a lawyer and may change before the products are publicly launched. The English version is the authoritative version.',
  intro: [
    'These terms apply to Syllabus Sync, Sylla and Campus Navigation (together, the “products”), developed by Leo Alavi and Mohammad Raouf Abedini (Perky Coders, “we”). By using a product you agree to these terms and to our Privacy Policy.',
  ],
  sections: [
    {
      id: 'independence',
      title: '1. Independent products',
      blocks: [
        {
          type: 'p',
          text: `The products are independently developed and are not officially affiliated with, endorsed by, or operated by ${uni}. They are not official sources of university information. Always confirm enrolment, assessment, timetable, exam, academic-date and campus information with official ${uni} sources.`,
        },
      ],
    },
    {
      id: 'products',
      title: '2. The products',
      blocks: [
        {
          type: 'ul',
          items: [
            'Syllabus Sync helps you plan units, deadlines, classes and events. The information in it is what you enter, plus public unit and date information that may be incomplete or out of date.',
            'Sylla is an AI study assistant. Its answers are generated automatically, can be wrong, incomplete or out of date, and are not academic, professional or official advice. You are responsible for how you use them, including complying with your university’s academic integrity rules. You must be 18 or older, and agree to the notice shown in Sylla, to use its live AI. Live AI may be limited, or switched off at any time.',
            'Campus Navigation provides campus maps and walking directions. Directions and locations may be inaccurate; follow signage, safety instructions and directions from campus staff, and stay aware of your surroundings while walking.',
          ],
        },
      ],
    },
    {
      id: 'accounts',
      title: '3. Accounts',
      blocks: [
        {
          type: 'p',
          text: 'You are responsible for keeping your sign-in details secure and for activity in your account. Tell us promptly at the address below if you think your account has been used without permission. You can delete your account at any time from Settings.',
        },
      ],
    },
    {
      id: 'acceptable-use',
      title: '4. Acceptable use',
      blocks: [
        { type: 'p', text: 'You must not:' },
        {
          type: 'ul',
          items: [
            'use the products unlawfully, or to harass or harm others;',
            'try to access another person’s account or data, or parts of the service you are not permitted to use;',
            'interfere with, overload, scrape or probe the service, or bypass rate limits, usage limits or security controls;',
            'use Sylla to try to obtain secrets, other users’ data, or instructions to cause harm, or to get around its safeguards;',
            'use Sylla to produce work you hand in as your own where your unit does not allow it, to get answers during a test or exam, or to hide the use of AI; you must acknowledge AI use where your university requires it;',
            'upload malicious files or content you do not have the right to use.',
          ],
        },
        {
          type: 'p',
          text: 'We may limit, suspend or close access that breaches these terms or puts the service or other users at risk.',
        },
      ],
    },
    {
      id: 'content',
      title: '5. Your content',
      blocks: [
        {
          type: 'p',
          text: 'You keep ownership of what you enter or upload. You give us permission to store and process it only as needed to provide the products to you, as described in the Privacy Policy.',
        },
      ],
    },
    {
      id: 'third-party',
      title: '6. Third-party content and services',
      blocks: [
        {
          type: 'p',
          text: `The products show content and use services from others, including ${uni} published information and campus maps, Google Maps, OpenStreetMap contributors and Transport for NSW. That content belongs to its owners and is subject to their terms. Its inclusion does not mean the owner endorses the products.`,
        },
      ],
    },
    {
      id: 'ip',
      title: '7. Our software',
      blocks: [
        {
          type: 'p',
          text: 'The products’ source code is published under the licence stated in each project’s repository. Nothing in these terms transfers ownership of the products, their names or their designs to you.',
        },
      ],
    },
    {
      id: 'availability',
      title: '8. Availability and changes',
      blocks: [
        {
          type: 'p',
          text: 'The products are provided free of charge. We may change, pause or discontinue features at any time. We try to keep them available and accurate but cannot promise that they will be uninterrupted or error-free.',
        },
      ],
    },
    {
      id: 'liability',
      title: '9. Consumer guarantees and liability',
      blocks: [
        {
          type: 'p',
          text: 'Nothing in these terms excludes, restricts or modifies any right or remedy you have under the Australian Consumer Law or any other law that cannot be excluded.',
        },
        {
          type: 'p',
          text: 'Subject to that, and to the extent permitted by law, we are not liable for indirect or consequential loss, or for loss arising from relying on information shown in the products (including AI-generated answers, unit and date information, and directions) without checking it against official sources.',
        },
      ],
    },
    {
      id: 'changes',
      title: '10. Changes to these terms',
      blocks: [
        {
          type: 'p',
          text: 'We may update these terms. We will show the date of the last update at the top and notify signed-in users of significant changes. If you keep using the products after a change, the updated terms apply.',
        },
      ],
    },
    {
      id: 'law',
      title: '11. Governing law and contact',
      blocks: [
        {
          type: 'p',
          text: `These terms are governed by the laws of New South Wales, Australia. Questions: ${contact}.`,
        },
      ],
    },
  ],
};

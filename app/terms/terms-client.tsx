'use client';

import LegalDocument from '@/components/legal/LegalDocument';
import { TERMS } from '@/lib/legal/terms';

/**
 * Ecosystem terms of use (Syllabus Sync, Sylla, Campus Navigation).
 * Content lives in lib/legal/terms.ts; review notes in docs/legal/REVIEW_NOTES.md.
 */
export default function TermsClient() {
  return (
    <LegalDocument
      doc={TERMS}
      related={{ href: '/privacy', label: 'Privacy Policy' }}
      icon="/images/shield-icon.svg"
    />
  );
}

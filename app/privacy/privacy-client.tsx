'use client';

import LegalDocument from '@/components/legal/LegalDocument';
import { PRIVACY_POLICY } from '@/lib/legal/privacy-policy';

/**
 * Ecosystem privacy policy (Syllabus Sync, Sylla, Campus Navigation).
 * Content lives in lib/legal/privacy-policy.ts; review notes in
 * docs/legal/REVIEW_NOTES.md.
 */
export default function PrivacyPolicyClient() {
  return <LegalDocument doc={PRIVACY_POLICY} related={{ href: '/terms', label: 'Terms of Use' }} />;
}

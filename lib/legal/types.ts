/**
 * Structured legal documents (privacy policy, terms of use) for the whole
 * Syllabus Sync ecosystem: Syllabus Sync, Sylla and Campus Navigation.
 *
 * The documents are authored in English in lib/legal/*.ts and rendered by
 * components/legal/LegalDocument.tsx. They are DRAFTS pending founder review
 * and any legal review; see docs/legal/REVIEW_NOTES.md before publishing.
 */
export type LegalBlock =
  | { type: 'p'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'table'; head: string[]; rows: string[][] };

export interface LegalSection {
  id: string;
  title: string;
  /** Optional label shown above the title, e.g. the product the section covers. */
  product?: 'Syllabus Sync' | 'Sylla' | 'Campus Navigation';
  blocks: LegalBlock[];
}

export interface LegalDocumentContent {
  title: string;
  /** ISO date (YYYY-MM-DD) of the last substantive change. */
  lastUpdated: string;
  status: 'draft' | 'published';
  /** Shown in a banner while status is 'draft'. */
  draftNotice: string;
  intro: string[];
  sections: LegalSection[];
}

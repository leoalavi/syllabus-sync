import { describe, expect, it } from 'vitest';
import { PRIVACY_POLICY } from '@/lib/legal/privacy-policy';
import { TERMS } from '@/lib/legal/terms';
import type { LegalDocumentContent } from '@/lib/legal/types';

function fullText(doc: LegalDocumentContent): string {
  const parts = [...doc.intro];
  for (const s of doc.sections) {
    parts.push(s.title);
    for (const b of s.blocks) {
      if (b.type === 'p') parts.push(b.text);
      else if (b.type === 'ul') parts.push(...b.items);
      else parts.push(...b.head, ...b.rows.flat());
    }
  }
  return parts.join('\n');
}

describe('ecosystem privacy policy', () => {
  const text = fullText(PRIVACY_POLICY);

  it('stays a draft until founders approve publishing (docs/legal/REVIEW_NOTES.md)', () => {
    expect(PRIVACY_POLICY.status).toBe('draft');
    expect(PRIVACY_POLICY.draftNotice).toMatch(/not yet been reviewed by a lawyer/);
  });

  it('has a separate section for each product', () => {
    const products = PRIVACY_POLICY.sections.map((s) => s.product).filter(Boolean);
    expect(products).toEqual(['Syllabus Sync', 'Sylla', 'Campus Navigation']);
  });

  it.each([
    'Supabase',
    'Cloudflare',
    'Cloudflare Workers AI',
    'GitHub',
    'Google (Maps Platform)',
    'Transport for NSW',
    'Open-Meteo',
    'OpenRouteService',
    'Sentry',
    'Cloudflare Web Analytics',
    'local storage',
    'Uploaded documents',
    'delete your account',
    '90 days',
    '45 days',
    'Office of the Australian Information Commissioner',
  ])('discloses %s', (topic) => {
    expect(text).toContain(topic);
  });

  it('states independence from the university', () => {
    expect(text).toMatch(/not officially affiliated with, endorsed by, or operated by/);
  });

  it('says what is live, and that live AI is off', () => {
    expect(text).toContain('What is in place today');
    expect(text).toMatch(/Live AI in Sylla\nSwitched off/);
    expect(text).toMatch(/Automatic encrypted backups\nIn place/);
  });

  it('no longer names services that are not used', () => {
    // Vercel may appear only in the dated note that it hosted the sites until
    // 9 December 2026 (a historical disclosure), never as a current provider.
    const vercelNote =
      /Until 9 December 2026 the Syllabus Sync and Sylla websites were hosted on Vercel[^\n]*/;
    expect(text).toMatch(vercelNote);
    for (const doc of [text.replace(vercelNote, ''), fullText(TERMS)])
      expect(doc).not.toMatch(/Gemini|Upstash|Vercel/);
  });

  it('states our 18+ rule for live AI', () => {
    expect(text).toContain('Sylla’s live AI may only be used by people aged 18 or older');
    expect(fullText(TERMS)).toContain('You must be 18 or older, and agree to the notice');
  });

  it('does not claim the products sell data or show advertising', () => {
    expect(text).toContain('We do not sell personal information');
  });
});

describe('ecosystem terms of use', () => {
  const text = fullText(TERMS);

  it('stays a draft and preserves Australian Consumer Law rights', () => {
    expect(TERMS.status).toBe('draft');
    expect(text).toContain('Australian Consumer Law');
  });

  it('warns that AI answers and directions can be wrong', () => {
    expect(text).toMatch(/can be wrong/);
    expect(text).toMatch(/Directions and locations may be inaccurate/);
  });
});

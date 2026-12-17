import { describe, it, expect } from 'vitest';
import sitemap from '@/app/sitemap';
import { metadata as about } from '@/app/about/page';
import { metadata as contact } from '@/app/contact/page';
import { metadata as privacy } from '@/app/privacy/page';
import { metadata as terms } from '@/app/terms/page';
import { PRIVACY_POLICY } from '@/lib/legal/privacy-policy';
import { TERMS } from '@/lib/legal/terms';

const paths = () => sitemap().map((entry) => new URL(entry.url).pathname);

describe('public page indexing', () => {
  it.each([
    ['/about', about],
    ['/contact', contact],
    ['/privacy', privacy],
    ['/terms', terms],
  ])('%s is its own canonical page', (path, metadata) => {
    expect(metadata.alternates?.canonical).toBe(path);
  });

  it.each([
    ['/privacy', privacy, PRIVACY_POLICY],
    ['/terms', terms, TERMS],
  ])('%s is excluded from search while it is a draft', (path, metadata, doc) => {
    const draft = doc.status === 'draft';
    expect(metadata.robots).toEqual(draft ? { index: false, follow: true } : undefined);
    expect(paths().includes(path)).toBe(!draft);
  });
});

'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { APP_CONFIG } from '@/lib/config';
import { useTypedTranslation } from '@/lib/hooks/useTypedTranslation';
import type { LegalBlock, LegalDocumentContent } from '@/lib/legal/types';

interface LegalDocumentProps {
  doc: LegalDocumentContent;
  /** The other legal page, linked at the bottom. */
  related: { href: string; label: string };
  icon?: string;
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-AU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function Block({ block }: { block: LegalBlock }) {
  if (block.type === 'p') {
    return <p className="text-sm leading-relaxed text-mq-content-secondary">{block.text}</p>;
  }
  if (block.type === 'ul') {
    return (
      <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-mq-content-secondary marker:text-mq-primary/60">
        {block.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    );
  }
  return (
    // Tables scroll sideways inside their own box on narrow phones instead of
    // widening the page.
    <div className="-mx-1 overflow-x-auto rounded-mq-lg border border-mq-border" tabIndex={0}>
      <table className="w-full min-w-[520px] border-collapse text-left text-sm">
        <thead className="bg-mq-background-secondary">
          <tr>
            {block.head.map((h) => (
              <th key={h} scope="col" className="px-3 py-2 font-semibold text-mq-content">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((row) => (
            <tr key={row[0]} className="border-t border-mq-border align-top">
              {row.map((cell, i) => (
                <td
                  key={`${row[0]}-${i}`}
                  className={
                    i === 0 ? 'px-3 py-2 text-mq-content' : 'px-3 py-2 text-mq-content-secondary'
                  }
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function LegalDocument({
  doc,
  related,
  icon = '/images/lock-icon.svg',
}: LegalDocumentProps) {
  const { t } = useTypedTranslation();

  return (
    <div className="min-h-screen bg-mq-background">
      <div className="border-b border-white/10 bg-gradient-to-r from-mq-red-deep via-mq-primary to-mq-red-deep">
        <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
          <Link
            href="/home"
            className="mb-6 inline-flex items-center gap-1.5 rounded-mq-lg border border-white/20 bg-white/10 px-3.5 py-1.5 text-sm font-medium text-white backdrop-blur-sm transition-all duration-200 hover:border-white/35 hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            {t('privacy_back_to', { appName: APP_CONFIG.name })}
          </Link>
          {/* The document is English-only until reviewed translations exist;
              lang="en" makes screen readers use an English voice for it. */}
          <div lang="en" className="flex items-start justify-between gap-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-mq-warning">
                Syllabus Sync · Sylla · Campus Navigation
              </p>
              <h1 className="text-3xl font-bold leading-tight text-white sm:text-4xl">
                {doc.title}
              </h1>
              <p className="text-sm text-white/70">Last updated: {formatDate(doc.lastUpdated)}</p>
            </div>
            <div className="hidden h-14 w-14 flex-shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 sm:flex">
              <Image src={icon} alt="" width={28} height={28} aria-hidden="true" />
            </div>
          </div>
        </div>
      </div>

      <div lang="en" className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        {doc.status === 'draft' && (
          <div
            role="note"
            data-testid="legal-draft-notice"
            className="mb-8 rounded-mq-lg border border-mq-warning/40 bg-mq-warning/10 px-4 py-3 text-sm text-mq-content"
          >
            {doc.draftNotice}
          </div>
        )}

        <div className="lg:grid lg:grid-cols-[220px_1fr] lg:gap-12">
          <nav aria-label="Contents" className="mb-8 lg:mb-0">
            <div className="lg:sticky lg:top-8">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-mq-content-secondary">
                Contents
              </p>
              <ol className="space-y-1">
                {doc.sections.map((s) => (
                  <li key={s.id}>
                    <a
                      href={`#${s.id}`}
                      className="block rounded-lg px-2 py-1 text-sm text-mq-content-secondary transition-colors hover:bg-mq-border/30 hover:text-mq-content"
                    >
                      {s.title}
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </nav>

          <div className="min-w-0 space-y-8">
            <div className="space-y-3">
              {doc.intro.map((p) => (
                <p key={p} className="text-sm leading-relaxed text-mq-content-secondary">
                  {p}
                </p>
              ))}
            </div>

            {doc.sections.map((s) => (
              <section
                key={s.id}
                id={s.id}
                aria-labelledby={`${s.id}-heading`}
                className="scroll-mt-8 space-y-3 border-l-2 border-mq-border/40 pl-4 sm:pl-5"
              >
                {s.product && (
                  <p className="text-xs font-semibold uppercase tracking-[0.15em] text-mq-primary">
                    {s.product}
                  </p>
                )}
                <h2 id={`${s.id}-heading`} className="text-lg font-bold text-mq-content">
                  {s.title}
                </h2>
                {s.blocks.map((b, i) => (
                  <Block key={`${s.id}-${i}`} block={b} />
                ))}
              </section>
            ))}

            <p className="border-t border-mq-border pt-6 text-sm text-mq-content-secondary">
              See also:{' '}
              <Link href={related.href} className="text-mq-primary hover:underline">
                {related.label}
              </Link>
              {' · '}
              <a
                href={`mailto:${APP_CONFIG.contactEmail}`}
                className="text-mq-primary hover:underline"
              >
                {APP_CONFIG.contactEmail}
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

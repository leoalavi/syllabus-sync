import { ArrowRight, ShieldCheck } from 'lucide-react';
import { isReviewEnvironment } from '@/lib/review/flags';
import { REVIEW_INDEPENDENCE_STATEMENT, REVIEW_PRODUCTS } from '@/lib/review/products';

/**
 * Banner shown on every page of the private University review deployment
 * (NEXT_PUBLIC_REVIEW_ENVIRONMENT=true) and nowhere else.
 *
 * Rendered by ClientLayout inside the app shell's content column (not above
 * the shell), so it scrolls with the page, never adds a second scrollbar and
 * starts to the right of the fixed sidebar rail. Inside the signed-in shell
 * (.layout-main) on mobile it leaves room for the fixed hamburger button. Uses the product's own design tokens.
 * English-only on purpose (lang="en"): its audience is the University's
 * reviewers.
 */
export function ReviewEnvironmentBanner() {
  if (!isReviewEnvironment()) return null;

  return (
    <aside
      lang="en"
      aria-label="University review environment"
      data-testid="review-environment-banner"
      className="shrink-0 border-b border-mq-border bg-mq-card-background"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5 text-xs md:px-6 lg:flex-nowrap max-md:[.layout-main_&]:pl-16">
        <div className="flex min-w-0 basis-full flex-wrap items-center gap-x-3 gap-y-1 lg:basis-auto lg:flex-1">
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-mq-primary/10 px-2.5 py-1 font-semibold text-mq-primary">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            University review
          </span>
          <p className="min-w-0 text-mq-content-secondary">
            <span className="font-medium text-mq-content">Synthetic data only.</span>{' '}
            {REVIEW_INDEPENDENCE_STATEMENT}
          </p>
        </div>
        <nav aria-label="Review products" className="flex shrink-0 flex-wrap items-center gap-1.5">
          {REVIEW_PRODUCTS.filter((product) => product.url).map((product) => (
            <a
              key={product.id}
              href={product.url!}
              aria-current={product.id === 'syllabus-sync' ? 'page' : undefined}
              className="rounded-full border border-mq-border px-2.5 py-1 font-medium text-mq-content transition-colors hover:bg-mq-hover-background aria-[current=page]:border-mq-primary/40 aria-[current=page]:text-mq-primary"
            >
              {product.name}
            </a>
          ))}
          <a
            href="/review"
            className="inline-flex items-center gap-1 rounded-full bg-mq-primary px-3 py-1 font-semibold text-white transition-colors hover:bg-mq-primary/90"
          >
            Reviewer guide
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </a>
        </nav>
      </div>
    </aside>
  );
}

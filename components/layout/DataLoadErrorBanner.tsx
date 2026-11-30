'use client';

import { useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useUnitsStore } from '@/lib/store/unitsStore';
import { useDeadlinesStore } from '@/lib/store/deadlinesStore';
import { useTodosStore } from '@/lib/store/todosStore';
import { useEventsStore } from '@/lib/store/eventsStore';
import { useTypedTranslation } from '@/lib/hooks/useTypedTranslation';

/**
 * Shown on signed-in pages when units, deadlines, to-dos or events failed to
 * load from the server. Without it an empty widget reads as "All caught up!",
 * which could make a student think nothing is due when the data simply
 * didn't arrive. Retry refetches only the stores that failed.
 */
export default function DataLoadErrorBanner() {
  const { t } = useTypedTranslation();
  const [retrying, setRetrying] = useState(false);
  const units = useUnitsStore((s) => s.loadFailed);
  const deadlines = useDeadlinesStore((s) => s.loadFailed);
  const todos = useTodosStore((s) => s.loadFailed);
  const events = useEventsStore((s) => s.loadFailed);

  if (!units && !deadlines && !todos && !events) return null;

  const retry = async () => {
    setRetrying(true);
    try {
      await Promise.all([
        units && useUnitsStore.getState().revalidate(),
        deadlines && useDeadlinesStore.getState().revalidate(),
        todos && useTodosStore.getState().revalidate(),
        events && useEventsStore.getState().revalidate(),
      ]);
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div
      role="alert"
      data-testid="data-load-error"
      className="mx-4 mt-3 flex items-start gap-3 rounded-mq-lg border border-mq-error/40 bg-mq-error/5 px-4 py-3 text-mq-sm text-mq-content sm:mx-6 lg:mx-8"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-mq-error" aria-hidden="true" />
      <p className="flex-1">{t('dataLoadFailed')}</p>
      <button
        type="button"
        onClick={retry}
        disabled={retrying}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-mq-md border border-mq-border bg-mq-card-background px-3 py-1 font-medium hover:bg-mq-hover-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mq-primary disabled:opacity-60"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} aria-hidden="true" />
        {t('retry')}
      </button>
    </div>
  );
}

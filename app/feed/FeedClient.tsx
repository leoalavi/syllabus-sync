'use client';

import { memo } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/mq/button';
import { Plus, Trash2, Rss, Info } from 'lucide-react';
import { UNIVERSITY_CONFIG } from '@/lib/config';
import type { TranslationKey } from '@/lib/i18n/translations';
import { cn } from '@/lib/utils';
import { ScrollReveal } from '@/components/ui/ScrollReveal';
import { toastUtils } from '@/lib/utils/toast';
import dynamic from 'next/dynamic';
import LoadingPlaceholder from '@/components/ui/LoadingPlaceholder';
import { FeedFilters } from '@/features/feed/components/FeedFilters';
import { FeedEventCard } from '@/features/feed/components/FeedEventCard';
import { FeedSidebar } from '@/features/feed/components/FeedSidebar';
import { useFeedLogic } from '@/features/feed/hooks/useFeedLogic';

// Dynamically import EventForm for code splitting
const EventForm = dynamic(() => import('@/components/events/EventForm'), {
  loading: () => <LoadingPlaceholder />,
});

const FeedClient = memo(() => {
  const {
    t,
    activeFilter,
    setActiveFilter,
    searchQuery,
    setSearchQuery,
    timeRange,
    setTimeRange,
    sortMode,
    setSortMode,
    remindedEvents,
    loadingEvents,
    highlightedEvent,
    eventFormOpen,
    setEventFormOpen,
    editingEvent,
    setEditingEvent,
    deleteConfirmOpen,
    setDeleteConfirmOpen,
    eventToDelete,
    setEventToDelete,
    eventRefs,
    removeEvent,
    handleRemindMe,
    getLocaleString,
    filteredEvents,
    filterCounts,
    stats,
    categoryStats,
    handleCategoryClick,
  } = useFeedLogic();

  return (
    <section
      className="container mx-auto p-4 sm:p-6 max-w-7xl feed-page"
      aria-label={t('campusFeedLabel')}
    >
      {/* Header */}
      <ScrollReveal>
        <header className="mb-8 flex items-center justify-between flex-wrap gap-4">
          <div className="flex-1 min-w-0">
            <h1 className="text-mq-3xl font-bold text-mq-content mb-2">{t('campusFeed')}</h1>
            <p className="text-mq-content-secondary">
              {t('campusFeedDesc', { uniName: UNIVERSITY_CONFIG.name })}
            </p>
          </div>
          <Button
            onClick={() => {
              setEditingEvent(null);
              setEventFormOpen(true);
            }}
            className="gap-2"
          >
            <Plus className="h-4 w-4" />
            {t('addEvent')}
          </Button>
        </header>
      </ScrollReveal>

      {/* Info Banner */}
      <ScrollReveal delay={0.1}>
        <div
          className="mb-6 p-4 bg-mq-background-secondary border border-mq-border rounded-mq-lg flex items-start gap-3 stay-connected-banner"
          role="region"
          aria-label={t('stayConnected')}
        >
          <Info
            className="h-5 w-5 text-mq-content-secondary flex-shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="flex-1">
            <p className="text-mq-sm text-mq-content">
              <strong>{t('stayConnected')}</strong> {t('stayConnectedDesc')}
            </p>
          </div>
        </div>
      </ScrollReveal>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 relative">
        {/* Main Feed - 2 columns */}
        <div className="lg:col-span-2 space-y-6">
          <FeedFilters
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            activeFilter={activeFilter}
            onFilterChange={setActiveFilter}
            timeRange={timeRange}
            onTimeRangeChange={setTimeRange}
            sortMode={sortMode}
            onSortModeChange={setSortMode}
            counts={filterCounts}
          />

          {/* Events Grid/List */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {filteredEvents.length > 0 ? (
              filteredEvents.map((event, index) => {
                // Limit sticky stacking to first 10 elements to prevent "infinite top" issues
                // and z-index/overflow bugs with dropdowns on lower cards
                const isSticky = index < 10;

                return (
                  <article
                    key={event.id}
                    className={cn(
                      'transition-transform duration-300',
                      // Both sticky and non-sticky need to be positioned (relative vs sticky)
                      // and have z-0 to maintain correct stacking context (later covers earlier)
                      isSticky ? 'sticky' : 'relative',
                      'z-0',
                    )}
                    style={{
                      // Stacking effect calculation only for top cards
                      top: isSticky ? `${140 + index * 10}px` : undefined,
                      // Add slight margin bottom to create spacing when stacked
                      marginBottom: '2rem',
                    }}
                    ref={(el) => {
                      if (el) eventRefs.current.set(event.id, el);
                    }}
                  >
                    <ScrollReveal delay={0.1}>
                      <FeedEventCard
                        event={event}
                        isReminded={remindedEvents.has(event.id)}
                        isLoading={loadingEvents.has(event.id)}
                        isHighlighted={highlightedEvent === event.id}
                        onRemind={() =>
                          handleRemindMe(
                            event.id,
                            t((event.translationKey || event.title) as TranslationKey),
                            event.startAt,
                            event.location || '',
                          )
                        }
                        onEdit={() => {
                          setEditingEvent(event);
                          setEventFormOpen(true);
                        }}
                        onDelete={() => {
                          setEventToDelete(event);
                          setDeleteConfirmOpen(true);
                        }}
                        getLocaleString={getLocaleString}
                      />
                    </ScrollReveal>
                  </article>
                );
              })
            ) : (
              <div className="col-span-full py-12 text-center bg-mq-surface rounded-2xl border border-mq-border border-dashed">
                <Rss className="h-12 w-12 mx-auto mb-4 text-mq-content-tertiary" />
                <h3 className="text-lg font-semibold text-mq-content mb-2">{t('noEventsFound')}</h3>
                <p className="text-sm text-mq-content-secondary max-w-sm mx-auto mb-6">
                  {t('noEventsFoundDesc')}
                </p>
                <div className="flex justify-center gap-3">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setActiveFilter('All');
                      setSearchQuery('');
                      setTimeRange('upcoming');
                    }}
                  >
                    {t('clearFilters')}
                  </Button>
                  <Button
                    onClick={() => {
                      setEditingEvent(null);
                      setEventFormOpen(true);
                    }}
                  >
                    {t('createFirstEvent')}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sidebar - 1 column */}
        <FeedSidebar
          stats={stats}
          categoryStats={categoryStats}
          onCategoryClick={handleCategoryClick}
        />
      </div>

      {/* Event Form Dialog */}
      <EventForm open={eventFormOpen} onOpenChange={setEventFormOpen} editEvent={editingEvent} />

      {/* Delete Confirmation Modal — portaled to body to prevent scroll-jump */}
      {deleteConfirmOpen &&
        eventToDelete &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
            <div className="bg-mq-surface border border-mq-border rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
              <div className="flex items-center gap-3 mb-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-mq-error/10 ring-2 ring-mq-error/20">
                  <Trash2 className="h-6 w-6 text-mq-error" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-mq-content">
                    {t('deleteEventConfirm')}
                  </h3>
                  <p className="text-sm text-mq-content-secondary">{eventToDelete.title}</p>
                </div>
              </div>
              <p className="text-sm text-mq-content-secondary mb-6">
                {t('deleteEventConfirmDesc')}
              </p>
              <div className="flex justify-end gap-3">
                <Button
                  variant="outline"
                  onClick={() => {
                    setDeleteConfirmOpen(false);
                    setEventToDelete(null);
                  }}
                >
                  {t('cancelAction')}
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => {
                    if (eventToDelete) {
                      removeEvent(eventToDelete.id);
                      setDeleteConfirmOpen(false);
                      setEventToDelete(null);
                      toastUtils.success(t('eventDeleted'), t('eventDeletedDesc'));
                    }
                  }}
                  className="bg-mq-error-solid hover:bg-mq-error-solid/90 text-white"
                >
                  {t('confirmDelete')}
                </Button>
              </div>
            </div>
          </div>,
          typeof document === 'undefined' ? null! : document.body,
        )}
    </section>
  );
});

FeedClient.displayName = 'FeedClient';

export default FeedClient;

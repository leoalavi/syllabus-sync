'use client';

import { useMemo, useState } from 'react';
import { Unit, Deadline } from '@/lib/types';
import { useDeadlinesStore } from '@/lib/store/deadlinesStore';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/mq/badge';
import {
  BookOpen,
  FileText,
  Clock,
  MapPin,
  CheckCircle2,
  Circle,
  AlertCircle,
  Navigation,
} from 'lucide-react';
import { format, isPast, isFuture, differenceInDays } from 'date-fns';
import { cn } from '@/lib/utils';
import { CardOverlayButton, CARD_CONTROL } from '@/components/ui/card-overlay-button';
import { useTypedTranslation } from '@/lib/hooks/useTypedTranslation';
import type { TranslationKey } from '@/lib/i18n/translations';
import { formatScheduleTime, formatLocation } from '@/lib/utils/locale';
import ItemActionButtons from '@/features/calendar/components/ItemActionButtons';
import { NavigationPreferenceDialog } from '@/components/ui/NavigationPreferenceDialog';

interface UnitDetailPanelProps {
  unit: Unit | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called when a deadline is clicked - opens detail panel for that deadline */
  onEditDeadline?: (deadline: Deadline) => void;
  onEditUnit?: () => void;
  onDeleteUnit?: () => void;
}

export default function UnitDetailPanel({
  unit,
  open,
  onOpenChange,
  onEditDeadline,
  onEditUnit,
  onDeleteUnit,
}: UnitDetailPanelProps) {
  const deadlines = useDeadlinesStore((state) => state.deadlines);
  const toggleComplete = useDeadlinesStore((state) => state.toggleComplete);
  const { t, language } = useTypedTranslation();

  // Navigation dialog state
  const [navDialogOpen, setNavDialogOpen] = useState(false);
  const [navBuildingId, setNavBuildingId] = useState('');
  const [navRoom, setNavRoom] = useState<string | undefined>(undefined);

  // Filter deadlines for this unit
  const unitDeadlines = useMemo(() => {
    if (!unit)
      return {
        assignments: [],
        exams: [],
        quizzes: [],
        presentations: [],
        all: [],
      };

    const filtered = deadlines.filter((d) => d.unitCode === unit.code);

    return {
      assignments: filtered.filter((d) => d.type === 'Assignment'),
      exams: filtered.filter((d) => d.type === 'Exam'),
      quizzes: filtered.filter((d) => d.type === 'Quiz'),
      presentations: filtered.filter((d) => d.type === 'Presentation'),
      all: filtered.sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()),
    };
  }, [deadlines, unit]);

  // Stats
  const stats = useMemo(() => {
    if (!unit) return { total: 0, completed: 0, upcoming: 0, overdue: 0 };

    const all = unitDeadlines.all;
    // Note: we use date-fns isFuture/isPast which compare against current time internally

    return {
      total: all.length,
      completed: all.filter((d) => d.completed).length,
      upcoming: all.filter((d) => !d.completed && isFuture(new Date(d.dueDate))).length,
      overdue: all.filter((d) => !d.completed && isPast(new Date(d.dueDate))).length,
    };
  }, [unitDeadlines.all, unit]);

  const handleNavigationClick = (buildingId: string, room?: string) => {
    setNavBuildingId(buildingId);
    setNavRoom(room);
    setNavDialogOpen(true);
  };

  if (!unit) return null;

  const getDeadlineStatus = (deadline: Deadline) => {
    if (deadline.completed) return 'completed';
    const dueDate = new Date(deadline.dueDate);
    if (isPast(dueDate)) return 'overdue';
    const daysUntil = differenceInDays(dueDate, new Date());
    if (daysUntil <= 3) return 'urgent';
    return 'upcoming';
  };

  const formatDueDate = (date: Date) => {
    const d = new Date(date);
    const daysUntil = differenceInDays(d, new Date());

    if (daysUntil === 0) return t('dueToday');
    if (daysUntil === 1) return t('dueTomorrow' as TranslationKey);
    if (daysUntil < 0) return t('daysOverdue' as TranslationKey, { count: Math.abs(daysUntil) });
    if (daysUntil <= 7) return t('dueInDays' as TranslationKey, { count: daysUntil });

    return format(d, 'MMM d, yyyy');
  };

  const DeadlineItem = ({ deadline }: { deadline: Deadline }) => {
    const status = getDeadlineStatus(deadline);

    return (
      <div
        className={cn(
          'relative flex items-center gap-3 p-3 rounded-lg border border-mq-border bg-mq-background-secondary transition-all hover:border-opacity-80',
          status === 'completed' && 'opacity-60',
          status === 'upcoming' && 'hover:border-mq-primary/30',
        )}
        style={{ borderLeftColor: unit.color, borderLeftWidth: '4px' }}
      >
        {onEditDeadline && (
          <CardOverlayButton
            label={`${t('editDeadline')}: ${unit.code} – ${deadline.title}`}
            onClick={() => onEditDeadline(deadline)}
          />
        )}
        <button
          type="button"
          aria-label={deadline.completed ? t('markIncomplete') : t('markComplete')}
          aria-pressed={Boolean(deadline.completed)}
          onClick={(e) => {
            e.stopPropagation();
            toggleComplete(deadline.id);
          }}
          className={cn(CARD_CONTROL, 'shrink-0')}
        >
          {deadline.completed ? (
            <CheckCircle2 className="h-5 w-5 text-green-600 dark:text-green-400" />
          ) : status === 'overdue' ? (
            <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400" />
          ) : (
            <Circle className="h-5 w-5 text-mq-content-secondary hover:text-mq-primary" />
          )}
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h4
              className={cn('font-medium text-sm truncate', deadline.completed && 'line-through')}
            >
              {unit.code} – {deadline.title}
            </h4>
            <Badge
              variant="neutral"
              className="text-[10px] px-1.5 py-0.5 border font-medium"
              style={{
                backgroundColor: `${unit.color}25`,
                color: unit.color,
                borderColor: `${unit.color}50`,
                textShadow: 'none',
              }}
            >
              {t(`type_${deadline.type}` as TranslationKey)}
            </Badge>
          </div>
          <p
            className={cn(
              'text-xs mt-0.5',
              status === 'overdue' && 'text-red-600',
              status === 'urgent' && 'text-amber-600',
              (status === 'upcoming' || status === 'completed') && 'text-mq-content-secondary',
            )}
          >
            {formatDueDate(deadline.dueDate)} • {format(new Date(deadline.dueDate), 'h:mm a')}
          </p>
        </div>

        <Badge
          variant="neutral"
          className={cn(
            'text-[10px]',
            deadline.priority === 'Urgent' &&
              'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300',
            deadline.priority === 'High' &&
              'bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300',
            deadline.priority === 'Medium' &&
              'bg-yellow-100 dark:bg-yellow-900/40 text-yellow-700 dark:text-yellow-300',
            deadline.priority === 'Low' &&
              'bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300',
          )}
        >
          {t(`priority_${deadline.priority}` as TranslationKey)}
        </Badge>
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-2xl overflow-hidden flex flex-col">
        <DialogHeader className="flex-shrink-0">
          <div className="flex flex-wrap items-start gap-2 sm:gap-3">
            <div
              className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg flex items-center justify-center"
              style={{ backgroundColor: `${unit.color}20` }}
            >
              <BookOpen className="h-5 w-5 sm:h-6 sm:w-6" style={{ color: unit.color }} />
            </div>
            <div>
              <DialogTitle className="text-lg sm:text-xl">{unit.code}</DialogTitle>
              <p className="text-sm text-mq-content-secondary">{unit.name}</p>
            </div>
            <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
              <ItemActionButtons
                itemType="unit"
                itemId={unit.id}
                itemTitle={unit.code}
                unitCode={unit.code}
                itemColor={unit.color}
                unitSchedule={unit.schedule}
                building={unit.location?.building}
                room={unit.location?.room}
                onEdit={onEditUnit}
                onDelete={onDeleteUnit}
                variant="detail"
                stopPropagation={false}
              />
              <div
                className="w-6 h-6 rounded-full border-2"
                style={{ backgroundColor: unit.color, borderColor: unit.color }}
                title={t('unitColor')}
              />
            </div>
          </div>
        </DialogHeader>

        {/* Unit Info Summary */}
        <div className="flex flex-wrap gap-4 py-3 border-b border-mq-border">
          <div className="flex items-center gap-2 text-sm text-mq-content-secondary">
            <MapPin className="h-4 w-4 text-mq-content-secondary" />
            <span>{formatLocation(unit.location.building, unit.location.room, t('room'))}</span>
          </div>
          <div className="flex items-center gap-2 text-sm text-mq-content-secondary">
            <Clock className="h-4 w-4 text-mq-content-secondary" />
            <span>
              {unit.schedule.length} {t('classesPerWeek')}
            </span>
          </div>
        </div>

        {/* Dedicated Location Section */}
        {unit.location?.building && (
          <div className="p-4 rounded-lg border border-mq-border bg-mq-card-background">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 text-mq-content-secondary text-xs">
                <MapPin className="h-3.5 w-3.5" />
                {t('unitLocation' as TranslationKey)}
              </div>
              <button
                type="button"
                onClick={() => handleNavigationClick(unit.location!.building!, unit.location!.room)}
                className="p-2 rounded-lg text-mq-content-secondary hover:text-emerald-600 hover:bg-emerald-500/10 dark:hover:bg-emerald-500/20 transition-colors"
                aria-label={t('navigateToBuildingAria', { building: unit.location.building })}
              >
                <Navigation className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-4 h-4 rounded shrink-0" style={{ backgroundColor: unit.color }} />
              <div>
                <p className="font-semibold text-sm">{unit.location.building}</p>
                {unit.location.room && (
                  <p className="text-xs text-mq-content-secondary">
                    {t('room')} {unit.location.room}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Stats Summary */}
        <div className="grid grid-cols-2 gap-3 py-3 sm:grid-cols-4">
          <div className="text-center p-2 rounded-lg bg-mq-background-secondary border border-mq-border">
            <div className="text-2xl font-bold" style={{ color: unit.color }}>
              {stats.total}
            </div>
            <div className="text-xs text-mq-content-secondary">{t('totalLabel')}</div>
          </div>
          <div className="text-center p-2 rounded-lg bg-mq-background-secondary border border-mq-border">
            <div className="text-2xl font-bold text-green-600 dark:text-green-400">
              {stats.completed}
            </div>
            <div className="text-xs text-mq-content-secondary">{t('completed')}</div>
          </div>
          <div className="text-center p-2 rounded-lg bg-mq-background-secondary border border-mq-border">
            <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
              {stats.upcoming}
            </div>
            <div className="text-xs text-mq-content-secondary">{t('upcomingLabel')}</div>
          </div>
          <div className="text-center p-2 rounded-lg bg-mq-background-secondary border border-mq-border">
            <div className="text-2xl font-bold text-red-600 dark:text-red-400">{stats.overdue}</div>
            <div className="text-xs text-mq-content-secondary">{t('overdueLabel')}</div>
          </div>
        </div>

        {/* Deadlines List */}
        <div className="flex-1 overflow-y-auto space-y-3 sm:space-y-4 py-1 sm:py-2">
          {unitDeadlines.all.length === 0 ? (
            <div className="text-center py-8">
              <div className="text-mq-content-tertiary">
                <FileText className="h-12 w-12 mx-auto mb-3" />
              </div>
              <p className="text-mq-content-secondary">{t('noUnitsForDeadline')}</p>
              <p className="text-xs text-mq-content-tertiary mt-1">{t('noUnitsForDeadlineDesc')}</p>
            </div>
          ) : (
            <>
              {/* Assignments Section */}
              {unitDeadlines.assignments.length > 0 && (
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-medium mb-2">
                    <FileText className="h-4 w-4" />
                    {t('assignments')} ({unitDeadlines.assignments.length})
                  </h3>
                  <div className="space-y-2">
                    {unitDeadlines.assignments.map((d) => (
                      <DeadlineItem key={d.id} deadline={d} />
                    ))}
                  </div>
                </div>
              )}

              {/* Exams Section */}
              {unitDeadlines.exams.length > 0 && (
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-medium mb-2">
                    <BookOpen className="h-4 w-4" />
                    {t('exams')} ({unitDeadlines.exams.length})
                  </h3>
                  <div className="space-y-2">
                    {unitDeadlines.exams.map((d) => (
                      <DeadlineItem key={d.id} deadline={d} />
                    ))}
                  </div>
                </div>
              )}

              {/* Quizzes Section */}
              {unitDeadlines.quizzes.length > 0 && (
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-medium mb-2">
                    <AlertCircle className="h-4 w-4 text-amber-500" />
                    {t('quizzes')} ({unitDeadlines.quizzes.length})
                  </h3>
                  <div className="space-y-2">
                    {unitDeadlines.quizzes.map((d) => (
                      <DeadlineItem key={d.id} deadline={d} />
                    ))}
                  </div>
                </div>
              )}

              {/* Presentations Section */}
              {unitDeadlines.presentations.length > 0 && (
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-medium mb-2">
                    <Clock className="h-4 w-4 text-mq-content" />
                    {t('presentations')} ({unitDeadlines.presentations.length})
                  </h3>
                  <div className="space-y-2">
                    {unitDeadlines.presentations.map((d) => (
                      <DeadlineItem key={d.id} deadline={d} />
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Schedule Preview */}
        {unit.schedule.length > 0 && (
          <div className="flex-shrink-0 pt-3 border-t border-mq-border">
            <h3 className="text-sm font-medium mb-2">{t('weeklySchedule')}</h3>
            <div className="flex flex-wrap gap-2">
              {unit.schedule.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs"
                  style={{
                    backgroundColor: `${unit.color}15`,
                    color: unit.color,
                  }}
                >
                  <span className="font-medium">{s.day.slice(0, 3)}</span>
                  <span>
                    {formatScheduleTime(s.startTime, language)} -{' '}
                    {formatScheduleTime(s.endTime, language)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </DialogContent>

      {/* Navigation Preference Dialog */}
      <NavigationPreferenceDialog
        open={navDialogOpen}
        onOpenChange={setNavDialogOpen}
        buildingId={navBuildingId}
        room={navRoom}
      />
    </Dialog>
  );
}

import { cn } from '@/lib/utils';

/**
 * Makes a whole card clickable without nesting interactive controls inside a
 * `role="button"` element (axe `nested-interactive`, WCAG 4.1.2). Screen
 * readers can't expose a button's children as separate controls, so a card
 * that was itself a button hid its inner checkboxes, links and actions.
 *
 * Pattern:
 *   <div className="relative ...">                    // the card: no role, tabIndex or onClick
 *     <CardOverlayButton label="Open X" onClick={open} />
 *     ...plain content...                             // paints under the overlay, so clicks reach it
 *     <button className={CARD_CONTROL}>               // inner controls sit above the overlay
 *   </div>
 *
 * The overlay is a real <button>, so Tab, Enter and Space work natively and it
 * gets a visible focus ring. A click anywhere on the card except an inner
 * control activates the card, as before.
 *
 * Use `pointerOnly` when the card's action is already available from a real
 * control inside it (for example a settings row whose switch does the same
 * thing): the overlay then only widens the click target for mouse and touch,
 * and is hidden from screen readers and the Tab order to avoid a duplicate.
 *
 * If a content layer already has its own z-index (it would cover the overlay),
 * give it CARD_CONTENT_PASSTHROUGH so pointer events fall through to the
 * overlay while links, buttons and form controls inside stay clickable.
 */
export function CardOverlayButton({
  label,
  onClick,
  className,
  pointerOnly = false,
}: {
  label?: string;
  onClick: () => void;
  className?: string;
  pointerOnly?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={pointerOnly ? undefined : label}
      aria-hidden={pointerOnly || undefined}
      tabIndex={pointerOnly ? -1 : undefined}
      onClick={onClick}
      data-card-overlay=""
      className={cn(
        'absolute inset-0 z-[1] h-full w-full cursor-pointer rounded-[inherit]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mq-primary',
        'focus-visible:ring-offset-2 focus-visible:ring-offset-mq-card-background',
        className,
      )}
    />
  );
}

/** For links, buttons and inputs inside the card, so they sit above the overlay. */
export const CARD_CONTROL = 'relative z-[2]';

/** For content layers that already have a z-index above the overlay. */
export const CARD_CONTENT_PASSTHROUGH =
  'pointer-events-none [&_a]:pointer-events-auto [&_button]:pointer-events-auto [&_input]:pointer-events-auto [&_[role=checkbox]]:pointer-events-auto';

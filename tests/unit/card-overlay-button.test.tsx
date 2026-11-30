import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CardOverlayButton, CARD_CONTROL } from '@/components/ui/card-overlay-button';

function Card({ onOpen, onToggle }: { onOpen: () => void; onToggle: () => void }) {
  return (
    <div className="relative" data-testid="card">
      <CardOverlayButton label="View Essay" onClick={onOpen} />
      <h4>Essay</h4>
      <button type="button" className={CARD_CONTROL} onClick={onToggle}>
        Mark as complete
      </button>
    </div>
  );
}

describe('CardOverlayButton (nested-interactive fix)', () => {
  it('exposes the card action as a real, named button with no nested controls', () => {
    render(<Card onOpen={vi.fn()} onToggle={vi.fn()} />);
    const open = screen.getByRole('button', { name: 'View Essay' });
    const toggle = screen.getByRole('button', { name: 'Mark as complete' });
    expect(open.contains(toggle)).toBe(false); // siblings, not nested
    expect(screen.getByTestId('card')).not.toHaveAttribute('role');
    expect(screen.getByTestId('card')).not.toHaveAttribute('tabindex');
  });

  it('opens the card with a click, Enter or Space, and keeps the inner control separate', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const onToggle = vi.fn();
    render(<Card onOpen={onOpen} onToggle={onToggle} />);

    await user.tab();
    expect(screen.getByRole('button', { name: 'View Essay' })).toHaveFocus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    await user.click(screen.getByRole('button', { name: 'View Essay' }));
    expect(onOpen).toHaveBeenCalledTimes(3);

    await user.tab();
    expect(screen.getByRole('button', { name: 'Mark as complete' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledTimes(3); // toggling never opens the card
  });

  it('pointerOnly overlays are hidden from assistive tech and the tab order', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <div className="relative">
        <CardOverlayButton pointerOnly onClick={onClick} />
        <button type="button" role="switch" aria-checked="false" aria-label="Biometric login" />
      </div>,
    );
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByRole('switch', { name: 'Biometric login' })).toBeInTheDocument();
    await user.tab();
    expect(screen.getByRole('switch')).toHaveFocus();
  });
});

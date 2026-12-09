import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import RegistrationClosedNotice from '@/app/signup/RegistrationClosedNotice';

vi.mock('@/lib/hooks/useTypedTranslation', () => ({
  useTypedTranslation: () => ({ t: (key: string) => key }),
}));

describe('RegistrationClosedNotice', () => {
  // client-layout already renders the page's <main>; a second one gave /signup
  // two main landmarks while registration was closed (found 9 Dec 2026).
  it('does not add its own main landmark', () => {
    const { container } = render(<RegistrationClosedNotice />);
    expect(container.querySelector('main')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('registrationClosedTitle');
    expect(screen.getByRole('link', { name: 'signIn' })).toHaveAttribute('href', '/login');
  });
});

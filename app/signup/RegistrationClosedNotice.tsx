'use client';

import Link from 'next/link';
import { Lock } from 'lucide-react';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { Button } from '@/components/ui/mq/button';
import { useTypedTranslation } from '@/lib/hooks/useTypedTranslation';

/**
 * Shown on /signup instead of the form while registration is closed
 * (NEXT_PUBLIC_REGISTRATION_OPEN=false). Existing users are sent to sign in.
 * A div, not <main>: client-layout already wraps every page in the main landmark.
 */
export default function RegistrationClosedNotice() {
  const { t } = useTypedTranslation();

  return (
    <div className="min-h-screen flex items-center justify-center bg-mq-background px-4">
      <div
        className="w-full max-w-md rounded-mq-xl border border-mq-border bg-mq-card-background p-8 text-center shadow-sm"
        data-testid="registration-closed"
      >
        <div className="mb-6 flex justify-center">
          <BrandLogo />
        </div>
        <div className="mb-4 flex justify-center">
          <Lock className="h-8 w-8 text-mq-content-secondary" aria-hidden="true" />
        </div>
        <h1 className="mb-2 text-mq-2xl font-bold text-mq-content">
          {t('registrationClosedTitle')}
        </h1>
        <p className="mb-6 text-sm text-mq-content-secondary">{t('registrationClosedBody')}</p>
        <Button asChild className="w-full rounded-full font-bold">
          <Link href="/login">{t('signIn')}</Link>
        </Button>
      </div>
    </div>
  );
}

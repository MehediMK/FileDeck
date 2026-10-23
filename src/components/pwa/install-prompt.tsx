'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { InstallIcon } from '@/components/icons';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

/**
 * Chromium fires `beforeinstallprompt` only when the manifest, icons and
 * service worker all qualify. Until then the button is hidden, so unsupported
 * browsers and already-installed apps never see a dead control.
 */
export function InstallPrompt() {
  const t = useTranslations('Chrome');
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setPromptEvent(null);

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (!promptEvent) return null;

  const install = async () => {
    const event = promptEvent;
    setPromptEvent(null);
    await event.prompt();
    await event.userChoice;
  };

  return (
    <button
      type="button"
      onClick={() => void install()}
      aria-label={t('installApp')}
      title={t('installApp')}
      data-testid="install-app"
      className="inline-flex size-11 items-center justify-center rounded-control text-muted-foreground transition-colors hover:bg-surface-strong hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <InstallIcon className="size-5" />
    </button>
  );
}

'use client';

import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';

const WIDGET_SRC = 'https://www.supportkori.com/widget.js';

/**
 * The vendor widget connects to its backend as soon as its script runs. Load it
 * only after the visitor chooses "Support Me", then open the vendor panel and
 * keep its duplicate floating button out of the way.
 */
export function SupportWidget() {
  const [requested, setRequested] = useState(false);
  const loaded = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);

  // A payment return URL must reopen the panel without another click.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('sk_payment')) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-off external URL check
      setRequested(true);
    }
  }, []);

  useEffect(() => {
    if (!requested) return;

    const sync = () => {
      const vendor = document.querySelector<HTMLElement>('.sk-widget-btn');
      const container = document.querySelector<HTMLElement>('.sk-widget-iframe-container');
      const frame = container?.querySelector('iframe');
      const open = container?.classList.contains('open') ?? false;

      if (frame && !frame.title) {
        frame.title = 'Support FilePolish';
      }

      if (container) {
        container.id ||= 'support-widget-panel';
        if (open) container.removeAttribute('aria-hidden');
        else container.setAttribute('aria-hidden', 'true');
      }

      if (vendor) vendor.style.display = 'none';
      trigger.current?.setAttribute('aria-expanded', open ? 'true' : 'false');
    };

    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, [requested]);

  const handleClick = () => {
    if (loaded.current) {
      document.querySelector<HTMLElement>('.sk-widget-btn')?.click();
      return;
    }
    setRequested(true);
  };

  const handleLoad = () => {
    loaded.current = true;
    const container = document.querySelector<HTMLElement>('.sk-widget-iframe-container');
    const vendor = document.querySelector<HTMLElement>('.sk-widget-btn');
    if (!container?.classList.contains('open')) vendor?.click();
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={handleClick}
        aria-expanded="false"
        className="fixed bottom-5 left-5 z-[999998] inline-flex min-h-11 items-center gap-2 rounded-full bg-[#ffdd00] px-4 py-2.5 text-sm font-bold text-black shadow-lg transition-transform hover:scale-105"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-5"
        >
          <path d="M18 8h1a4 4 0 0 1 0 8h-1" />
          <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
          <line x1="6" y1="1" x2="6" y2="4" />
          <line x1="10" y1="1" x2="10" y2="4" />
          <line x1="14" y1="1" x2="14" y2="4" />
        </svg>
        <span>Support Me</span>
      </button>
      {requested ? (
        <Script
          src={WIDGET_SRC}
          data-id="mehedimk"
          data-message="Support Me"
          data-color="#FFDD00"
          data-position="left"
          strategy="afterInteractive"
          onLoad={handleLoad}
        />
      ) : null}
    </>
  );
}

'use client';

import Script from 'next/script';
import { useEffect } from 'react';

const WIDGET_SRC = 'https://www.supportkori.com/widget.js';

/**
 * SupportKori injects a `div` button and an untitled iframe. Patch the generated
 * nodes so keyboard users and screen readers get the same control as pointer
 * users, and so the frame has a name before audits or assistive tech see it.
 */
export function SupportWidget() {
  useEffect(() => {
    const sync = () => {
      const button = document.querySelector<HTMLElement>('.sk-widget-btn');
      const container = document.querySelector<HTMLElement>('.sk-widget-iframe-container');
      const frame = container?.querySelector('iframe');
      const open = container?.classList.contains('open') ?? false;

      if (frame && !frame.title) {
        frame.title = 'Support FilePolish';
      }

      if (container) {
        if (open) container.removeAttribute('aria-hidden');
        else container.setAttribute('aria-hidden', 'true');
      }

      if (button) {
        if (!button.hasAttribute('role')) {
          button.setAttribute('role', 'button');
          button.tabIndex = 0;
        }
        button.setAttribute('aria-label', 'Support FilePolish');
        button.setAttribute('aria-expanded', open ? 'true' : 'false');

        if (button.dataset.keyboard !== 'true') {
          button.dataset.keyboard = 'true';
          button.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              button.click();
            }
          });
        }
      }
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
  }, []);

  return (
    <Script
      src={WIDGET_SRC}
      data-id="mehedimk"
      data-message="Support Me"
      data-color="#FFDD00"
      data-position="left"
      strategy="lazyOnload"
    />
  );
}

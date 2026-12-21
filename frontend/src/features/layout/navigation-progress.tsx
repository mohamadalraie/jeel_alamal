'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

function NavigationProgressInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [active, setActive] = useState(false);
  const [progress, setProgress] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const safetyRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentUrlRef = useRef('');

  const clearTimers = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (safetyRef.current) {
      clearTimeout(safetyRef.current);
      safetyRef.current = null;
    }
  };

  const start = () => {
    clearTimers();
    setActive(true);
    setProgress(22);
    timerRef.current = setInterval(() => {
      setProgress((prev) => (prev >= 88 ? prev : prev + (90 - prev) * 0.14));
    }, 140);
    safetyRef.current = setTimeout(() => {
      clearTimers();
      setActive(false);
      setProgress(0);
    }, 8000);
  };

  const complete = () => {
    clearTimers();
    setProgress(100);
    const doneTimer = setTimeout(() => {
      setActive(false);
      setProgress(0);
    }, 200);
    return () => clearTimeout(doneTimer);
  };

  useEffect(() => {
    const nextUrl = `${pathname}?${searchParams?.toString() ?? ''}`;
    if (currentUrlRef.current && currentUrlRef.current !== nextUrl) {
      return complete();
    }
    currentUrlRef.current = nextUrl;
  }, [pathname, searchParams]);

  useEffect(() => {
    const onDocumentClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const anchor = (e.target as HTMLElement | null)?.closest('a[href]');
      if (!anchor) return;
      const href = anchor.getAttribute('href');
      if (
        !href ||
        href.startsWith('#') ||
        href.startsWith('mailto:') ||
        href.startsWith('tel:') ||
        anchor.getAttribute('target') === '_blank'
      ) {
        return;
      }
      try {
        const target = new URL(href, window.location.origin);
        if (
          target.origin === window.location.origin &&
          target.pathname + target.search !== window.location.pathname + window.location.search
        ) {
          start();
        }
      } catch {
        // Ignore malformed URLs
      }
    };

    const origPushState = window.history.pushState.bind(window.history);
    window.history.pushState = (...args) => {
      const nextUrl = args[2] ? String(args[2]) : '';
      if (nextUrl && nextUrl !== window.location.pathname + window.location.search) {
        queueMicrotask(start);
      }
      return origPushState(...args);
    };

    document.addEventListener('click', onDocumentClick, true);
    return () => {
      document.removeEventListener('click', onDocumentClick, true);
      window.history.pushState = origPushState;
      clearTimers();
    };
  }, []);

  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-transparent"
    >
      <div
        className="bg-primary h-full shadow-[0_0_8px_var(--primary)] transition-all duration-150 ease-out"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}

/** Top navigation progress bar shown immediately on link clicks and router.push. */
export function NavigationProgress() {
  return (
    <Suspense fallback={null}>
      <NavigationProgressInner />
    </Suspense>
  );
}


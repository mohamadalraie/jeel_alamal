'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getMe, listInstitutes } from '@/lib/api';
import { qk } from '@/lib/queries';
import { useRouter } from '@/i18n/navigation';
import { InstituteProvider } from './institute-context';
import { Topbar } from './topbar';
import { SidebarNav } from './sidebar-nav';

import { registerPushSubscription } from '@/features/notifications/device-notifications';
import { ActiveLessonFloatingBar } from '@/features/lessons/active-lesson-floating-bar';

const PUSH_SYNC_INTERVAL_MS = 5 * 60_000;

/**
 * Authenticated app shell: loads the current user and institutes concurrently
 * via React Query (redirecting to /login if unauthenticated), then renders the
 * topbar + persistent sidebar.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const tc = useTranslations('common');
  const router = useRouter();
  const qc = useQueryClient();
  const lastPushSyncRef = useRef<number>(0);

  const { data, isError } = useQuery({
    queryKey: qk.me,
    queryFn: getMe,
    staleTime: 5 * 60_000,
    retry: false,
  });

  // Prefetch institutes immediately in parallel with getMe() to avoid a waterfall.
  useEffect(() => {
    void qc.prefetchQuery({
      queryKey: qk.institutes,
      queryFn: listInstitutes,
    });
  }, [qc]);

  useEffect(() => {
    if (isError) {
      router.replace('/login');
    }
  }, [isError, router]);

  const user = data?.user ?? null;

  useEffect(() => {
    if (!user) return;

    const syncPush = () => {
      const now = Date.now();
      if (now - lastPushSyncRef.current < PUSH_SYNC_INTERVAL_MS) return;
      lastPushSyncRef.current = now;
      registerPushSubscription();
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((reg) => {
          reg.update().catch(() => {});
        })
        .catch(console.warn);
    }

    syncPush();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncPush();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user]);

  if (!user) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <p className="text-muted-foreground">{tc('loading')}</p>
      </div>
    );
  }

  return (
    <InstituteProvider user={user}>
      <div className="flex min-h-dvh flex-col">
        <Topbar />
        <div className="flex flex-1">
          <aside className="bg-sidebar border-border hidden w-64 shrink-0 border-e lg:block">
            <SidebarNav />
          </aside>
          <main className="min-w-0 flex-1 px-4 py-6 sm:px-6">{children}</main>
        </div>
        <ActiveLessonFloatingBar />
      </div>
    </InstituteProvider>
  );
}

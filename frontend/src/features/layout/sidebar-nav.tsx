'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { GraduationCap, Users, BookOpen, Building2, BarChart3, UserCircle, ShieldCheck, CalendarClock, CalendarRange, Coins, Trophy, LayoutDashboard, Megaphone, Settings, Loader2 } from 'lucide-react';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { useInstitute } from './institute-context';

import { PwaInstallButton } from '@/components/pwa/pwa-install-button';

interface NavItem {
  href: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  superAdminOnly?: boolean;
  studentOnly?: boolean;
  hideForStudent?: boolean;
  hideForTeacher?: boolean;
  /** Visible only to managers and the super admin. */
  managersOnly?: boolean;
  /** Visible only to teachers. */
  teacherOnly?: boolean;
  requiresIntensiveTrack?: boolean;
}

const ITEMS: NavItem[] = [
  { href: '/dashboard/announcements', labelKey: 'announcements', icon: Megaphone },
  { href: '/dashboard/teacher-dashboard', labelKey: 'teacherDashboard', icon: LayoutDashboard, hideForStudent: true },
  { href: '/dashboard/my-schedule', labelKey: 'weeklySchedule', icon: CalendarClock, studentOnly: true },
  { href: '/dashboard/my-profile', labelKey: 'myProfile', icon: UserCircle, studentOnly: true },
  { href: '/dashboard/statistics', labelKey: 'statistics', icon: BarChart3, hideForStudent: true, hideForTeacher: true },
  { href: '/dashboard/institutes', labelKey: 'instituteSettings', icon: Building2, managersOnly: true },
  { href: '/dashboard/managers', labelKey: 'managers', icon: ShieldCheck, managersOnly: true },
  { href: '/dashboard/my-lessons', labelKey: 'myLessons', icon: CalendarClock, hideForStudent: true },
  { href: '/dashboard/teachers', labelKey: 'teachers', icon: GraduationCap, hideForStudent: true },
  { href: '/dashboard/students', labelKey: 'students', icon: Users, hideForStudent: true },
  { href: '/dashboard/classes', labelKey: 'classes', icon: BookOpen, hideForStudent: true },
  { href: '/dashboard/intensive', labelKey: 'intensiveTrack', icon: BookOpen, requiresIntensiveTrack: true, hideForStudent: true },
  { href: '/dashboard/lessons', labelKey: 'lessons', icon: CalendarRange, managersOnly: true },
  { href: '/dashboard/lessons/settings', labelKey: 'lessonSettings', icon: Settings, managersOnly: true },
  { href: '/dashboard/dinars/leaderboard', labelKey: 'dinarsLeaderboard', icon: Trophy, hideForStudent: true },
  { href: '/dashboard/dinars/settings', labelKey: 'dinarsSettings', icon: Coins, managersOnly: true },
];

/**
 * Navigation links shared by the desktop sidebar and the mobile drawer.
 * `onNavigate` lets the mobile drawer close itself on selection.
 */
export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const t = useTranslations('dashboard');
  const pathname = usePathname();
  const { user, selected } = useInstitute();
  const isStudent = user.role === 'student';
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  const items = ITEMS.filter((i) => {
    if (i.superAdminOnly && user.role !== 'super_admin') return false;
    if (i.studentOnly && !isStudent) return false;
    if (i.hideForStudent && isStudent) return false;
    if (i.hideForTeacher && user.role === 'teacher') return false;
    if (i.managersOnly && user.role !== 'super_admin' && user.role !== 'institute_manager')
      return false;
    if (i.teacherOnly && user.role !== 'teacher') return false;
    if (i.requiresIntensiveTrack && !selected?.intensiveTrackEnabled) return false;
    return true;
  });

  return (
    <nav className="flex flex-col gap-1 p-3">
      {items.map(({ href, labelKey, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        const isPending = pendingHref === href && !active;
        return (
          <Link
            key={href}
            href={href}
            onClick={() => {
              if (!active) setPendingHref(href);
              onNavigate?.();
            }}
            className={cn(
              'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-150 active:scale-[0.98]',
              active
                ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                : isPending
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                  : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
            )}
          >
            <Icon className="size-4 shrink-0" />
            <span>{t(labelKey)}</span>
            {isPending && <Loader2 className="ms-auto size-3.5 shrink-0 animate-spin opacity-70" />}
          </Link>
        );
      })}

      <div className="pt-3 mt-2 border-t border-border/50">
        <PwaInstallButton
          variant="outline"
          className="w-full justify-start py-2.5 bg-background text-foreground hover:bg-accent"
        />
      </div>
    </nav>
  );
}

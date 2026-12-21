'use client';

import { use, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { resetTeacherPassword, updateTeacherBasic } from '@/lib/api';
import {
  useTeacherProfile,
  useTeacherLessons,
  useQueryClient,
  qk,
} from '@/lib/queries';
import { useRouter } from '@/i18n/navigation';
import { useInstitute } from '@/features/layout/institute-context';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { CardsSkeleton } from '@/features/shared/skeletons';
import { BasicInfoCard } from '@/features/profiles/basic-info-card';
import { TeacherExtendedCard } from '@/features/profiles/teacher-extended-card';
import { ProfileHeader } from '@/features/profiles/profile-header';
import { ResetPasswordDialog } from '@/features/profiles/reset-password-dialog';
import { TeacherLessonsCard } from '@/features/profiles/teacher-lessons-card';

export default function TeacherProfilePage({
  params,
}: {
  params: Promise<{ teacherId: string }>;
}) {
  const { teacherId } = use(params);
  const t = useTranslations('dashboard');
  const tc = useTranslations('common');
  const router = useRouter();
  const qc = useQueryClient();
  const { selected, user } = useInstitute();
  const instituteId = selected?.id ?? '';

  const canManage =
    user.role === 'super_admin' || user.role === 'institute_manager';

  const { data: profile, isError } = useTeacherProfile(instituteId, teacherId);
  const { data: lessonsData } = useTeacherLessons(instituteId, teacherId, !!selected);

  const load = () => {
    if (!selected) return;
    qc.invalidateQueries({ queryKey: qk.teacherProfile(selected.id, teacherId) });
    qc.invalidateQueries({ queryKey: qk.teacherLessons(selected.id, teacherId) });
  };

  useEffect(() => {
    if (isError) router.replace('/dashboard/teachers');
  }, [isError, router]);

  if (!selected) {
    return (
      <p className="text-muted-foreground">{t('selectInstituteFirst')}</p>
    );
  }
  if (isError) return null;
  if (!profile) return <CardsSkeleton />;

  const { teacher, classes } = profile;

  return (
    <div className="flex flex-col gap-5">
      <ProfileHeader
        name={`${teacher.firstName} ${teacher.lastName}`}
        username={teacher.username}
        badge={t('teachers')}
        backHref="/dashboard/teachers"
      />

      <BasicInfoCard
        user={teacher}
        canEdit={canManage}
        onSave={async (input) => {
          await updateTeacherBasic(selected.id, teacherId, input);
          load();
        }}
      />

      {canManage && (
        <ResetPasswordDialog
          targetName={`${teacher.firstName} ${teacher.lastName}`}
          onResetPassword={(newPassword) =>
            resetTeacherPassword(selected.id, teacherId, newPassword)
          }
        />
      )}

      {/* Extended details — visible to manager/super_admin only */}
      {teacher.teacherDetails ? (
        <TeacherExtendedCard
          instituteId={selected.id}
          teacherId={teacherId}
          details={teacher.teacherDetails}
          certifications={profile.certifications}
          onChanged={load}
        />
      ) : (
        <p className="text-muted-foreground text-sm">
          {t('detailsRestricted')}
        </p>
      )}

      {/* Assigned classes */}
      <Card>
        <CardHeader>
          <CardTitle>{t('teacherClasses')}</CardTitle>
        </CardHeader>
        <CardContent>
          {classes.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              {t('notInAnyClass')}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {classes.map((c) => (
                <Badge key={c.id} variant="outline">
                  {c.name}
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Lessons stats + history — shown when data is available */}
      {lessonsData && (
        <Card>
          <CardHeader>
            <CardTitle>إحصائيات الدروس وسجلها</CardTitle>
          </CardHeader>
          <CardContent>
            <TeacherLessonsCard data={lessonsData} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

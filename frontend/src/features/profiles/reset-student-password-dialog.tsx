'use client';

import { resetStudentPassword } from '@/lib/api';
import { ResetPasswordDialog } from './reset-password-dialog';

export function ResetStudentPasswordDialog({
  instituteId,
  studentId,
  studentName,
  onDone,
  trigger,
}: {
  instituteId: string;
  studentId: string;
  studentName: string;
  onDone?: () => void;
  trigger?: React.ReactNode;
}) {
  return (
    <ResetPasswordDialog
      targetName={studentName}
      onResetPassword={(newPassword) =>
        resetStudentPassword(instituteId, studentId, newPassword)
      }
      onDone={onDone}
      trigger={trigger}
    />
  );
}

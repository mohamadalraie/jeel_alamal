'use client';

import { useQuery, useQueries, useQueryClient } from '@tanstack/react-query';
import * as api from './api';

/** Centralised query keys (spec 006) so mutations can invalidate precisely. */
export const qk = {
  me: ['me'] as const,
  institutes: ['institutes'] as const,
  stats: (id: string) => ['stats', id] as const,
  announcements: (id: string) => ['announcements', id] as const,
  teachers: (id: string) => ['teachers', id] as const,
  students: (id: string) => ['students', id] as const,
  managers: (id: string) => ['managers', id] as const,
  classes: (id: string, track?: 'regular' | 'intensive') =>
    ['classes', id, track ?? 'all'] as const,
  unassignedStudents: (id: string) => ['unassigned-students', id] as const,
  classProfile: (id: string) => ['class-profile', id] as const,
  teacherProfile: (inst: string, id: string) => ['teacher-profile', inst, id] as const,
  teacherLessons: (inst: string, id: string) => ['teacher-lessons', inst, id] as const,
  studentProfile: (inst: string, id: string) => ['student-profile', inst, id] as const,
  studentRecitation: (id: string) => ['student-recitation', id] as const,
  classRecitation: (id: string) => ['class-recitation', id] as const,
  surahs: ['surahs'] as const,
  classAttendance: (id: string) => ['class-attendance', id] as const,
  studentAttendance: (id: string) => ['student-attendance', id] as const,
  lessonCategories: (id: string) => ['lesson-categories', id] as const,
  lessonSubjects: (id: string, includeArchived = false) =>
    ['lesson-subjects', id, includeArchived] as const,
  classLessons: (id: string) => ['class-lessons', id] as const,
  instituteLessons: (id: string, from?: string, to?: string) =>
    from || to
      ? (['institute-lessons', id, from ?? '', to ?? ''] as const)
      : (['institute-lessons', id] as const),
  studentClassLessons: (id: string) => ['student-class-lessons', id] as const,
  myLessons: (instituteId?: string) =>
    instituteId
      ? (['my-lessons', instituteId] as const)
      : (['my-lessons'] as const),
  lessonTimer: (id: string) => ['lesson-timer', id] as const,
  lessonSettings: (id: string) => ['lesson-settings', id] as const,
  lessonReport: (id: string) => ['lesson-report', id] as const,
  dinarRules: (id: string) => ['dinar-rules', id] as const,
  studentDinars: (id: string) => ['student-dinars', id] as const,
  dinarLeaderboard: (instituteId: string, classId: string) =>
    ['dinar-leaderboard', instituteId, classId] as const,
  managerAnalytics: (id: string) => ['manager-analytics', id] as const,
  teacherAnalytics: (inst: string, teacherId?: string) =>
    ['teacher-analytics', inst, teacherId ?? ''] as const,
  studentAnalytics: (inst: string, studentId?: string) =>
    ['student-analytics', inst, studentId ?? ''] as const,
  studentsAchievementReport: (
    inst: string,
    params?: {
      startDate?: string;
      endDate?: string;
      classId?: string;
      track?: 'all' | 'regular' | 'intensive';
    },
  ) => ['students-achievement-report', inst, params ?? {}] as const,
};

export const useInstitutes = () =>
  useQuery({ queryKey: qk.institutes, queryFn: api.listInstitutes });

export const useStats = (instituteId?: string) =>
  useQuery({
    queryKey: qk.stats(instituteId ?? ''),
    queryFn: () => api.getInstituteStats(instituteId!),
    enabled: !!instituteId,
  });

export const useManagerAnalytics = (instituteId?: string) =>
  useQuery({
    queryKey: qk.managerAnalytics(instituteId ?? ''),
    queryFn: () => api.getManagerAnalytics(instituteId!),
    enabled: !!instituteId,
  });

export const useTeacherAnalytics = (instituteId?: string, teacherId?: string) =>
  useQuery({
    queryKey: qk.teacherAnalytics(instituteId ?? '', teacherId),
    queryFn: () => api.getTeacherAnalytics(instituteId!, teacherId),
    enabled: !!instituteId,
  });

export const useStudentAnalytics = (instituteId?: string, studentId?: string) =>
  useQuery({
    queryKey: qk.studentAnalytics(instituteId ?? '', studentId),
    queryFn: () => api.getStudentAnalytics(instituteId!, studentId),
    enabled: !!instituteId,
  });

export const useStudentsAchievementReport = (
  instituteId?: string,
  params?: {
    startDate?: string;
    endDate?: string;
    classId?: string;
    track?: 'all' | 'regular' | 'intensive';
  },
  options?: { enabled?: boolean },
) =>
  useQuery({
    queryKey: qk.studentsAchievementReport(instituteId ?? '', params),
    queryFn: () => api.getStudentsAchievementReport(instituteId!, params),
    enabled: !!instituteId && (options?.enabled ?? true),
  });

export const useTeachers = (instituteId?: string) =>
  useQuery({
    queryKey: qk.teachers(instituteId ?? ''),
    queryFn: () => api.listTeachers(instituteId!),
    enabled: !!instituteId,
  });

export const useStudents = (instituteId?: string) =>
  useQuery({
    queryKey: qk.students(instituteId ?? ''),
    queryFn: () => api.listStudents(instituteId!),
    enabled: !!instituteId,
  });

export const useManagers = (instituteId?: string) =>
  useQuery({
    queryKey: qk.managers(instituteId ?? ''),
    queryFn: () => api.listManagers(instituteId!),
    enabled: !!instituteId,
  });

export const useClasses = (
  instituteId?: string,
  track?: 'regular' | 'intensive',
) =>
  useQuery({
    queryKey: qk.classes(instituteId ?? '', track),
    queryFn: () => api.listClasses(instituteId!, track),
    enabled: !!instituteId,
  });

export const useUnassignedStudents = (instituteId?: string) =>
  useQuery({
    queryKey: qk.unassignedStudents(instituteId ?? ''),
    queryFn: () => api.listUnassignedStudents(instituteId!),
    enabled: !!instituteId,
  });

export const useClassProfile = (classId: string) =>
  useQuery({ queryKey: qk.classProfile(classId), queryFn: () => api.getClassProfile(classId), enabled: !!classId });

export const useTeacherProfile = (instituteId: string, teacherId: string) =>
  useQuery({
    queryKey: qk.teacherProfile(instituteId, teacherId),
    queryFn: () => api.getTeacherProfile(instituteId, teacherId),
    enabled: !!instituteId,
  });

export const useTeacherLessons = (
  instituteId: string,
  teacherId: string,
  enabled = true,
) =>
  useQuery({
    queryKey: qk.teacherLessons(instituteId, teacherId),
    queryFn: () => api.getTeacherLessons(instituteId, teacherId),
    enabled: !!instituteId && !!teacherId && enabled,
    retry: false,
  });

export const useStudentProfile = (instituteId: string, studentId: string) =>
  useQuery({
    queryKey: qk.studentProfile(instituteId, studentId),
    queryFn: () => api.getStudentProfile(instituteId, studentId),
    enabled: !!instituteId,
  });

export const useStudentRecitation = (studentId?: string) =>
  useQuery({
    queryKey: qk.studentRecitation(studentId ?? ''),
    queryFn: () => api.getStudentRecitation(studentId!),
    enabled: !!studentId,
  });

export const useClassRecitation = (classId: string) =>
  useQuery({
    queryKey: qk.classRecitation(classId),
    queryFn: () => api.getClassRecitation(classId),
  });

export const useSurahs = () =>
  useQuery({ queryKey: qk.surahs, queryFn: api.listSurahs, staleTime: Infinity });

// ── Lessons program (الدروس) — spec 008 ──
export const useLessonCategories = (instituteId?: string) =>
  useQuery({
    queryKey: qk.lessonCategories(instituteId ?? ''),
    queryFn: () => api.listLessonCategories(instituteId!),
    enabled: !!instituteId,
  });

export const useLessonSubjects = (instituteId?: string, includeArchived = false) =>
  useQuery({
    queryKey: qk.lessonSubjects(instituteId ?? '', includeArchived),
    queryFn: () => api.listLessonSubjects(instituteId!, includeArchived),
    enabled: !!instituteId,
  });

export const useClassLessons = (classId?: string) =>
  useQuery({
    queryKey: qk.classLessons(classId ?? ''),
    queryFn: () => api.getClassLessons(classId!),
    enabled: !!classId,
  });

export const useInstituteLessons = (
  instituteId?: string,
  from?: string,
  to?: string,
) =>
  useQuery({
    queryKey: qk.instituteLessons(instituteId ?? '', from, to),
    queryFn: () => api.getInstituteLessons(instituteId!, from, to),
    enabled: !!instituteId,
  });

export const useStudentClassLessons = (classId?: string, enabled = true) =>
  useQuery({
    queryKey: qk.studentClassLessons(classId ?? ''),
    queryFn: () => api.getStudentClassLessons(classId!),
    enabled: !!classId && enabled,
  });

export const useMyLessons = (instituteId?: string, enabled = true) =>
  useQuery({
    queryKey: qk.myLessons(instituteId),
    queryFn: () => api.getMyLessons(instituteId),
    enabled: enabled && (instituteId ? instituteId.length > 0 : true),
  });

// ── Lesson lifecycle (spec 009) ──
export const useLessonTimer = (lessonClassId?: string) =>
  useQuery({
    queryKey: qk.lessonTimer(lessonClassId ?? ''),
    queryFn: () => api.getLessonTimer(lessonClassId!),
    enabled: !!lessonClassId,
  });

export const useLessonSettings = (instituteId?: string) =>
  useQuery({
    queryKey: qk.lessonSettings(instituteId ?? ''),
    queryFn: () => api.getLessonSettings(instituteId!),
    enabled: !!instituteId,
  });

export const useLessonReport = (lessonClassId?: string) =>
  useQuery({
    queryKey: qk.lessonReport(lessonClassId ?? ''),
    queryFn: () => api.getLessonReport(lessonClassId!),
    enabled: !!lessonClassId,
  });

export const useClassAttendance = (classId: string) =>
  useQuery({
    queryKey: qk.classAttendance(classId),
    queryFn: () => api.getClassAttendance(classId),
    enabled: !!classId,
  });

export const useStudentAttendance = (studentId?: string) =>
  useQuery({
    queryKey: qk.studentAttendance(studentId ?? ''),
    queryFn: () => api.getStudentAttendance(studentId!),
    enabled: !!studentId,
  });

// ── Dinars (نظام الدنانير) — spec 010 ──
export const useDinarRules = (instituteId?: string) =>
  useQuery({
    queryKey: qk.dinarRules(instituteId ?? ''),
    queryFn: () => api.getDinarRules(instituteId!),
    enabled: !!instituteId,
  });

export const useAwardableDinarRules = (instituteId?: string, enabled = true) =>
  useQuery({
    queryKey: [...qk.dinarRules(instituteId ?? ''), 'awardable'] as const,
    queryFn: () => api.getAwardableDinarRules(instituteId!),
    enabled: !!instituteId && enabled,
  });

export const useStudentDinars = (studentId?: string) =>
  useQuery({
    queryKey: qk.studentDinars(studentId ?? ''),
    queryFn: () => api.getStudentDinars(studentId!),
    enabled: !!studentId,
  });

export const useDinarLeaderboard = (instituteId?: string, classId?: string) =>
  useQuery({
    queryKey: qk.dinarLeaderboard(instituteId ?? '', classId ?? ''),
    queryFn: () => api.getDinarLeaderboard(instituteId!, classId || undefined),
    enabled: !!instituteId,
  });

export { useQueryClient, useQueries };

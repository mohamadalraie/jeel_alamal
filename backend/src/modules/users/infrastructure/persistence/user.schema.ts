import {
  date,
  index,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type { InferSelectModel } from 'drizzle-orm';
import { institutes } from '../../../institutes/infrastructure/persistence/institute.schema';

/**
 * Auth identity + shared profile for every role (spec 001) plus teacher
 * extended details (spec 002). Login is by unique username. `institute_id` is
 * the home institute for teachers/students; null for super_admin and managers.
 */
export const userRoleEnum = pgEnum('user_role', [
  'super_admin',
  'institute_manager',
  'teacher',
  'student',
]);

export const studyDegreeEnum = pgEnum('study_degree', [
  'secondary',
  'diploma',
  'bachelor',
  'master',
  'phd',
]);

export const tajweedLevelEnum = pgEnum('tajweed_level', [
  'excellent',
  'very_good',
  'good',
  'acceptable',
  'weak',
]);

export const users = pgTable('users', {
  id: uuid('id').primaryKey(),
  username: varchar('username', { length: 30 }).notNull().unique(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  role: userRoleEnum('role').notNull(),
  firstName: varchar('first_name', { length: 100 }).notNull(),
  lastName: varchar('last_name', { length: 100 }).notNull(),
  birthDate: date('birth_date'),
  phone: varchar('phone', { length: 30 }),
  schoolGrade: varchar('school_grade', { length: 50 }),
  instituteId: uuid('institute_id').references(() => institutes.id),
  // Teacher extended details (العلم الشرعي) — null for non-teachers.
  studyDegree: studyDegreeEnum('study_degree'),
  studyField: varchar('study_field', { length: 150 }),
  quranParts: smallint('quran_parts'),
  tajweedLevel: tajweedLevelEnum('tajweed_level'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  // Soft delete (spec 004): non-null means the account is removed.
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [
  index('users_by_institute_role').on(t.instituteId, t.role),
  index('users_by_role').on(t.role),
]);

export type UserRow = InferSelectModel<typeof users>;

/** Multi-institute membership: a user can belong to multiple institutes/courses */
export const userInstitutes = pgTable(
  'user_institutes',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    instituteId: uuid('institute_id')
      .notNull()
      .references(() => institutes.id, { onDelete: 'cascade' }),
    joinedAt: timestamp('joined_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.instituteId] }),
    index('user_institutes_by_institute').on(t.instituteId),
  ],
);

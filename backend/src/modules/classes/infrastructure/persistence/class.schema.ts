import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { sql, type InferSelectModel } from 'drizzle-orm';
import { institutes } from '../../../institutes/infrastructure/persistence/institute.schema';
import { users } from '../../../users/infrastructure/persistence/user.schema';
import { lessonSubjects } from '../../../lessons/infrastructure/persistence/lesson-subject.schema';
import { lessonKindEnum } from '../../../lessons/infrastructure/persistence/lesson.schema';
import { trackTypeEnum, weekdayEnum, anchorKindEnum } from './enums.schema';

/** Classes (حلقات) — tenant-owned (constitution II). */
export const classes = pgTable('classes', {
  id: uuid('id').primaryKey(),
  instituteId: uuid('institute_id')
    .notNull()
    .references(() => institutes.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 150 }).notNull(),
  description: text('description'),
  // Spec 008: managers may let a class's students view its past lessons program.
  lessonsVisibleToStudents: boolean('lessons_visible_to_students')
    .notNull()
    .default(false),
  isIntensive: boolean('is_intensive').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
}, (t) => [index('classes_by_institute').on(t.instituteId)]);

/**
 * Class ↔ teacher M:N. The "exactly one supervisor per class" rule is enforced
 * at the database level with a partial unique index — application bugs cannot
 * produce two supervisors.
 */
export const classTeachers = pgTable(
  'class_teachers',
  {
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    teacherId: uuid('teacher_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    isSupervisor: boolean('is_supervisor').notNull().default(false),
    addedAt: timestamp('added_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.classId, t.teacherId] }),
    uniqueIndex('one_supervisor_per_class')
      .on(t.classId)
      .where(sql`${t.isSupervisor} = true`),
    index('class_teachers_by_teacher').on(t.teacherId),
  ],
);

/** Class ↔ student M:N (enrollment). */
export const classStudents = pgTable(
  'class_students',
  {
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    enrolledAt: timestamp('enrolled_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.classId, t.studentId] }),
    index('class_students_by_student').on(t.studentId),
  ],
);

/** Intensive track enrollment within a class. */
export const classIntensiveStudents = pgTable(
  'class_intensive_students',
  {
    classId: uuid('class_id')
      .notNull()
      .references(() => classes.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    addedAt: timestamp('added_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.classId, t.studentId] }),
    index('class_intensive_students_by_student').on(t.studentId),
  ],
);

export const classSchedule = pgTable('class_schedule', {
  id: uuid('id').primaryKey(),
  classId: uuid('class_id')
    .notNull()
    .references(() => classes.id, { onDelete: 'cascade' }),
  dayOfWeek: weekdayEnum('day_of_week').notNull(),
  startKind: anchorKindEnum('start_kind').notNull(),
  startValue: varchar('start_value', { length: 16 }).notNull(), // 'HH:MM' or prayer key
  endKind: anchorKindEnum('end_kind'), // optional end (spec 004)
  endValue: varchar('end_value', { length: 16 }),
  kind: lessonKindEnum('kind').notNull().default('lesson'),
  trackType: trackTypeEnum('track_type').notNull().default('regular'),
  subjectId: uuid('subject_id').references(() => lessonSubjects.id, { onDelete: 'set null' }),
  categoryId: uuid('category_id'),
  teacherId: uuid('teacher_id').references(() => users.id, { onDelete: 'set null' }),
  expectedDurationMinutes: integer('expected_duration_minutes'),
  sort: smallint('sort').notNull().default(0), // order within the day
}, (t) => [
  index('class_schedule_by_class').on(t.classId),
  index('class_schedule_by_teacher').on(t.teacherId),
]);

export type ClassRow = InferSelectModel<typeof classes>;
export type ClassScheduleRow = InferSelectModel<typeof classSchedule>;


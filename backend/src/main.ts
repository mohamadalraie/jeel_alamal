import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import * as express from 'express';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './core/filters/http-exception.filter';
import {
  UPLOADS_DIR,
  UPLOADS_URL_PREFIX,
} from './modules/uploads/uploads.config';

async function runAutoMigrations(config: ConfigService) {
  let pool: Pool | null = null;
  try {
    const dbUrl = config.get<string>('DATABASE_URL');
    const ssl = process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined;
    if (dbUrl) {
      pool = new Pool({ connectionString: dbUrl, ssl });
    } else {
      const host = config.get<string>('DATABASE_HOST', 'localhost');
      const port = config.get<number>('DATABASE_PORT', 5432);
      const user = config.get<string>('POSTGRES_USER', 'jeel');
      const password = config.get<string>('POSTGRES_PASSWORD', 'change_me_in_local');
      const database = config.get<string>('POSTGRES_DB', 'jeel_alamal');

      pool = new Pool({ host, port, user, password, database, ssl });
    }
    const db = drizzle(pool);
    const migrationsFolder = join(process.cwd(), 'drizzle');
    if (existsSync(migrationsFolder)) {
      try {
        await migrate(db, { migrationsFolder });
        Logger.log('✅ Database migrations auto-applied successfully', 'Migrations');
      } catch (err: any) {
        Logger.warn(`Drizzle migrate note: ${err?.message || err}`, 'Migrations');
      }
    }

    const safeQuery = async (querySql: string, label: string) => {
      try {
        await pool!.query(querySql);
        Logger.log(`✅ Safe Migration (${label}) succeeded`, 'Migrations');
      } catch (err: any) {
        Logger.warn(`Safe Migration (${label}) note: ${err?.message || err}`, 'Migrations');
      }
    };

    // 1. Enums
    await safeQuery(`CREATE TYPE "public"."study_degree" AS ENUM('secondary', 'diploma', 'bachelor', 'master', 'phd');`, 'Type study_degree');
    await safeQuery(`CREATE TYPE "public"."tajweed_level" AS ENUM('excellent', 'very_good', 'good', 'acceptable', 'weak');`, 'Type tajweed_level');
    await safeQuery(`CREATE TYPE "public"."track_type" AS ENUM('regular', 'intensive');`, 'Type track_type');

    // Force add kind to class_schedule
    await safeQuery(`ALTER TABLE "class_schedule" ADD COLUMN IF NOT EXISTS "kind" "lesson_kind" DEFAULT 'lesson' NOT NULL;`, 'Add kind to class_schedule');

    // 2. Users table missing profile columns
    await safeQuery(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "study_degree" "public"."study_degree";`, 'users.study_degree');
    await safeQuery(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "study_field" varchar(150);`, 'users.study_field');
    await safeQuery(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "quran_parts" smallint;`, 'users.quran_parts');
    await safeQuery(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "tajweed_level" "public"."tajweed_level";`, 'users.tajweed_level');

    // 3. Lesson classes missing columns
    await safeQuery(`ALTER TABLE "lesson_classes" ADD COLUMN IF NOT EXISTS "target_track" "public"."track_type" DEFAULT 'regular';`, 'lesson_classes.target_track');
    await safeQuery(`ALTER TABLE "lesson_classes" ADD COLUMN IF NOT EXISTS "expected_duration_minutes" integer;`, 'lesson_classes.expected_duration_minutes');
    await safeQuery(`ALTER TABLE "lesson_classes" ADD COLUMN IF NOT EXISTS "actual_start_time" timestamp with time zone;`, 'lesson_classes.actual_start_time');
    await safeQuery(`ALTER TABLE "lesson_classes" ADD COLUMN IF NOT EXISTS "actual_end_time" timestamp with time zone;`, 'lesson_classes.actual_end_time');

    // 4. Class Schedule new columns (spec 008 expansion)
    await safeQuery(`ALTER TABLE "class_schedule" ADD COLUMN IF NOT EXISTS "category_id" uuid;`, 'class_schedule.category_id');
    await safeQuery(`ALTER TABLE "class_schedule" ADD COLUMN IF NOT EXISTS "teacher_id" uuid REFERENCES users(id) ON DELETE SET NULL;`, 'class_schedule.teacher_id');

    // 4. Lessons, Attendance, Schedule missing columns
    await safeQuery(`ALTER TABLE "lessons" ADD COLUMN IF NOT EXISTS "expected_duration_minutes" integer;`, 'lessons.expected_duration_minutes');
    await safeQuery(`ALTER TABLE "attendance_sessions" ADD COLUMN IF NOT EXISTS "track_type" "public"."track_type" DEFAULT 'regular';`, 'attendance_sessions.track_type');
    await safeQuery(`ALTER TABLE "class_schedule" ADD COLUMN IF NOT EXISTS "track_type" "public"."track_type" DEFAULT 'regular';`, 'class_schedule.track_type');

    // 4b. Spec 011 Intensive Track columns
    await safeQuery(`ALTER TABLE "institutes" ADD COLUMN IF NOT EXISTS "intensive_track_enabled" boolean NOT NULL DEFAULT false;`, 'institutes.intensive_track_enabled');
    await safeQuery(`ALTER TABLE "classes" ADD COLUMN IF NOT EXISTS "is_intensive" boolean NOT NULL DEFAULT false;`, 'classes.is_intensive');
    await safeQuery(`ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "target_track" varchar DEFAULT 'all';`, 'announcements.target_track');

    // 5. Auth refresh tokens table
    await safeQuery(`
      CREATE TABLE IF NOT EXISTS "refresh_tokens" (
        "id" uuid PRIMARY KEY NOT NULL,
        "user_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
        "token_hash" varchar(64) NOT NULL UNIQUE,
        "expires_at" timestamp with time zone NOT NULL,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL
      );
    `, 'Table refresh_tokens');

    // 6. User institutes table & backfill
    await safeQuery(`
      CREATE TABLE IF NOT EXISTS "user_institutes" (
        "user_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
        "institute_id" uuid NOT NULL REFERENCES "public"."institutes"("id") ON DELETE CASCADE,
        "joined_at" timestamp with time zone DEFAULT now() NOT NULL,
        PRIMARY KEY ("user_id", "institute_id")
      );
    `, 'Table user_institutes');

    await safeQuery(`
      INSERT INTO "user_institutes" ("user_id", "institute_id", "joined_at")
      SELECT u.id, u.institute_id, COALESCE(u.created_at, now())
      FROM "users" u
      WHERE u.institute_id IS NOT NULL
        AND u.deleted_at IS NULL
      ON CONFLICT DO NOTHING;
    `, 'Backfill user_institutes');

    // 7. Push subscriptions table
    await safeQuery(`
      CREATE TABLE IF NOT EXISTS "push_subscriptions" (
        "id" uuid PRIMARY KEY NOT NULL,
        "user_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
        "endpoint" text NOT NULL UNIQUE,
        "p256dh" text NOT NULL,
        "auth" text NOT NULL,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL
      );
    `, 'Table push_subscriptions');

    // 8. Class intensive students table (حلقات المسار المكثف)
    await safeQuery(`
      CREATE TABLE IF NOT EXISTS "class_intensive_students" (
        "class_id" uuid NOT NULL REFERENCES "public"."classes"("id") ON DELETE CASCADE,
        "student_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
        "added_at" timestamp with time zone DEFAULT now() NOT NULL,
        PRIMARY KEY ("class_id", "student_id")
      );
    `, 'Table class_intensive_students');

    // 9. Manager institutes table
    await safeQuery(`
      CREATE TABLE IF NOT EXISTS "manager_institutes" (
        "manager_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
        "institute_id" uuid NOT NULL REFERENCES "public"."institutes"("id") ON DELETE CASCADE,
        "assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
        PRIMARY KEY ("manager_id", "institute_id")
      );
    `, 'Table manager_institutes');

    await safeQuery(`
      INSERT INTO "manager_institutes" ("manager_id", "institute_id", "assigned_at")
      SELECT u.id, u.institute_id, COALESCE(u.created_at, now())
      FROM "users" u
      WHERE u.role = 'institute_manager'
        AND u.institute_id IS NOT NULL
        AND u.deleted_at IS NULL
      ON CONFLICT DO NOTHING;
    `, 'Backfill manager_institutes');

    // 10. Dinars enums and tables
    await safeQuery(`CREATE TYPE "public"."dinar_context" AS ENUM('lesson', 'recitation', 'attendance', 'general');`, 'Type dinar_context');
    await safeQuery(`CREATE TYPE "public"."dinar_source_type" AS ENUM('manual_rule', 'exceptional', 'attendance', 'recitation');`, 'Type dinar_source_type');

    await safeQuery(`
      CREATE TABLE IF NOT EXISTS "dinar_rules" (
        "id" uuid PRIMARY KEY NOT NULL,
        "institute_id" uuid NOT NULL REFERENCES "public"."institutes"("id") ON DELETE CASCADE,
        "name" text NOT NULL,
        "amount" integer NOT NULL,
        "context" "public"."dinar_context" NOT NULL,
        "trigger" text NOT NULL,
        "system_key" text,
        "is_active" boolean DEFAULT true NOT NULL,
        "is_protected" boolean DEFAULT false NOT NULL,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL
      );
    `, 'Table dinar_rules');

    await safeQuery(`
      CREATE TABLE IF NOT EXISTS "dinar_transactions" (
        "id" uuid PRIMARY KEY NOT NULL,
        "institute_id" uuid NOT NULL REFERENCES "public"."institutes"("id") ON DELETE CASCADE,
        "student_id" uuid NOT NULL REFERENCES "public"."users"("id") ON DELETE CASCADE,
        "amount" integer NOT NULL,
        "context" "public"."dinar_context" NOT NULL,
        "source_type" "public"."dinar_source_type" NOT NULL,
        "rule_id" uuid REFERENCES "public"."dinar_rules"("id") ON DELETE RESTRICT,
        "rule_name" text,
        "reason" text,
        "source_ref" text,
        "awarded_by" uuid REFERENCES "public"."users"("id"),
        "reverses_id" uuid REFERENCES "public"."dinar_transactions"("id") ON DELETE SET NULL,
        "reversed_at" timestamp with time zone,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL
      );
    `, 'Table dinar_transactions');

    await safeQuery(`ALTER TABLE "class_schedule" ADD COLUMN IF NOT EXISTS "subject_name" varchar(200);`, 'class_schedule.subject_name');
    await safeQuery(`ALTER TABLE "lessons" ADD COLUMN IF NOT EXISTS "subject_name" varchar(200);`, 'lessons.subject_name');

    // 11. Lesson subjects & extended class schedule columns (weekly plan upgrade)
    await safeQuery(`
      CREATE TABLE IF NOT EXISTS "lesson_subjects" (
        "id" uuid PRIMARY KEY NOT NULL,
        "institute_id" uuid NOT NULL REFERENCES "public"."institutes"("id") ON DELETE CASCADE,
        "name" varchar(200) NOT NULL,
        "color" varchar(20),
        "archived_at" timestamp with time zone,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL
      );
    `, 'Table lesson_subjects');

    await safeQuery(`ALTER TABLE "class_schedule" ADD COLUMN IF NOT EXISTS "subject_id" uuid REFERENCES "public"."lesson_subjects"("id") ON DELETE SET NULL;`, 'class_schedule.subject_id');
    await safeQuery(`ALTER TABLE "class_schedule" ADD COLUMN IF NOT EXISTS "expected_duration_minutes" integer;`, 'class_schedule.expected_duration_minutes');
    await safeQuery(`ALTER TABLE "class_schedule" ADD COLUMN IF NOT EXISTS "sort" smallint DEFAULT 0 NOT NULL;`, 'class_schedule.sort');
    await safeQuery(`ALTER TABLE "lessons" ADD COLUMN IF NOT EXISTS "subject_id" uuid REFERENCES "public"."lesson_subjects"("id") ON DELETE SET NULL;`, 'lessons.subject_id');

    // 12. Spec 012 Lesson Reports & Webhook Settings
    await safeQuery(`CREATE TYPE "public"."lesson_report_webhook_status" AS ENUM('pending', 'sent', 'failed', 'disabled');`, 'Type lesson_report_webhook_status');
    await safeQuery(`ALTER TABLE "lesson_settings" ADD COLUMN IF NOT EXISTS "webhook_url" varchar(500);`, 'lesson_settings.webhook_url');
    await safeQuery(`ALTER TABLE "lesson_settings" ADD COLUMN IF NOT EXISTS "webhook_secret" varchar(255);`, 'lesson_settings.webhook_secret');
    await safeQuery(`ALTER TABLE "lesson_settings" ADD COLUMN IF NOT EXISTS "webhook_enabled" boolean DEFAULT false NOT NULL;`, 'lesson_settings.webhook_enabled');

    await safeQuery(`
      CREATE TABLE IF NOT EXISTS "lesson_reports" (
        "id" uuid PRIMARY KEY NOT NULL,
        "lesson_class_id" uuid NOT NULL REFERENCES "public"."lesson_classes"("id") ON DELETE CASCADE,
        "main_ideas" text NOT NULL,
        "positives" text,
        "negatives" text,
        "teacher_notes" text,
        "submitted_by" uuid NOT NULL REFERENCES "public"."users"("id"),
        "webhook_status" "public"."lesson_report_webhook_status" DEFAULT 'pending' NOT NULL,
        "webhook_error" text,
        "webhook_sent_at" timestamp with time zone,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL,
        "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
        CONSTRAINT "lesson_reports_lesson_class_id_unique" UNIQUE("lesson_class_id")
      );
    `, 'Table lesson_reports');

    // 13. Performance indexes for high-traffic queries
    const indexStatements: [string, string][] = [
      ['CREATE INDEX IF NOT EXISTS "users_by_institute_role" ON "users" ("institute_id", "role");', 'idx users_by_institute_role'],
      ['CREATE INDEX IF NOT EXISTS "users_by_role" ON "users" ("role");', 'idx users_by_role'],
      ['CREATE INDEX IF NOT EXISTS "user_institutes_by_institute" ON "user_institutes" ("institute_id");', 'idx user_institutes_by_institute'],
      ['CREATE INDEX IF NOT EXISTS "recitations_by_student_created" ON "recitations" ("student_id", "created_at");', 'idx recitations_by_student_created'],
      ['CREATE INDEX IF NOT EXISTS "recitations_by_institute_created" ON "recitations" ("institute_id", "created_at");', 'idx recitations_by_institute_created'],
      ['CREATE INDEX IF NOT EXISTS "attendance_sessions_by_institute_date" ON "attendance_sessions" ("institute_id", "date");', 'idx attendance_sessions_by_institute_date'],
      ['CREATE INDEX IF NOT EXISTS "attendance_sessions_by_class_date" ON "attendance_sessions" ("class_id", "date");', 'idx attendance_sessions_by_class_date'],
      ['CREATE INDEX IF NOT EXISTS "attendance_records_by_session" ON "attendance_records" ("session_id");', 'idx attendance_records_by_session'],
      ['CREATE INDEX IF NOT EXISTS "attendance_records_by_student" ON "attendance_records" ("student_id");', 'idx attendance_records_by_student'],
      ['CREATE INDEX IF NOT EXISTS "classes_by_institute" ON "classes" ("institute_id");', 'idx classes_by_institute'],
      ['CREATE INDEX IF NOT EXISTS "class_teachers_by_teacher" ON "class_teachers" ("teacher_id");', 'idx class_teachers_by_teacher'],
      ['CREATE INDEX IF NOT EXISTS "class_students_by_student" ON "class_students" ("student_id");', 'idx class_students_by_student'],
      ['CREATE INDEX IF NOT EXISTS "class_intensive_students_by_student" ON "class_intensive_students" ("student_id");', 'idx class_intensive_students_by_student'],
      ['CREATE INDEX IF NOT EXISTS "class_schedule_by_class" ON "class_schedule" ("class_id");', 'idx class_schedule_by_class'],
      ['CREATE INDEX IF NOT EXISTS "class_schedule_by_teacher" ON "class_schedule" ("teacher_id");', 'idx class_schedule_by_teacher'],
      ['CREATE INDEX IF NOT EXISTS "notifications_by_user_read_created" ON "notifications" ("user_id", "is_read", "created_at");', 'idx notifications_by_user_read_created'],
      ['CREATE INDEX IF NOT EXISTS "announcements_by_institute_created" ON "announcements" ("institute_id", "created_at");', 'idx announcements_by_institute_created'],
      ['CREATE INDEX IF NOT EXISTS "lessons_by_institute_date" ON "lessons" ("institute_id", "date");', 'idx lessons_by_institute_date'],
      ['CREATE INDEX IF NOT EXISTS "lesson_classes_by_class" ON "lesson_classes" ("class_id");', 'idx lesson_classes_by_class'],
      ['CREATE INDEX IF NOT EXISTS "lesson_classes_by_teacher" ON "lesson_classes" ("teacher_id");', 'idx lesson_classes_by_teacher'],
    ];
    for (const [sql, label] of indexStatements) {
      await safeQuery(sql, label);
    }

  } catch (err: any) {
    Logger.error(`Auto-migration top-level note: ${err?.message || err}`, 'Migrations');
  } finally {
    if (pool) {
      try {
        await pool.end();
      } catch {}
    }
  }
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  // Auto-run Drizzle DB migrations on boot if pending
  await runAutoMigrations(config);

  // Security headers + gzip compression + httpOnly auth cookies.
  // Allow cross-origin <img> loads so the frontend can show uploaded logos.
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(compression());
  app.use(cookieParser());

  // Serve uploaded files (logos, etc.) read-only at /uploads.
  app.use(UPLOADS_URL_PREFIX, express.static(UPLOADS_DIR));

  // CORS — allow requests from local development, FRONTEND_ORIGIN allowlist, and almanshiah.io domains.
  const isProd = config.get<string>('NODE_ENV') === 'production';
  const rawOrigin = config.get<string>('FRONTEND_ORIGIN', '*');
  const allowlist = (rawOrigin || '*')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.enableCors({
    origin: (requestOrigin, callback) => {
      if (!requestOrigin) {
        return callback(null, true);
      }
      if (
        !isProd ||
        allowlist.includes('*') ||
        allowlist.includes(requestOrigin) ||
        requestOrigin.endsWith('.almanshiah.io') ||
        requestOrigin === 'https://almanshiah.io'
      ) {
        return callback(null, true);
      }
      callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Accept',
      'Authorization',
      'X-Requested-With',
      'X-Institute-Id',
    ],
  });

  // Global validation: strips unknown props, transforms payloads to DTO instances
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Consistent error envelope across the API
  app.useGlobalFilters(new HttpExceptionFilter());

  // Versioned API prefix; /health stays unprefixed for container probes
  app.setGlobalPrefix('api', { exclude: ['health'] });

  const port = config.get<number>('BACKEND_PORT', 3001);
  await app.listen(port, '0.0.0.0');
  Logger.log(`🚀 Backend running on http://localhost:${port}`, 'Bootstrap');
}
void bootstrap();

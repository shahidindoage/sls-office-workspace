-- CreateEnum
CREATE TYPE "reminder_kind" AS ENUM ('CALL', 'EMAIL', 'MEETING', 'FOLLOW_UP', 'DIARY');

-- CreateEnum
CREATE TYPE "reminder_status" AS ENUM ('PENDING', 'ACKNOWLEDGED', 'DONE', 'DECLINED');

-- CreateTable
CREATE TABLE "reminders" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "kind" "reminder_kind" NOT NULL,
    "remind_at" TIMESTAMPTZ(6),
    "task_id" UUID,
    "client_id" UUID,
    "status" "reminder_status" NOT NULL DEFAULT 'PENDING',
    "outcome_note" TEXT,
    "needs_scheduling" BOOLEAN NOT NULL DEFAULT false,
    "notified_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "reminders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reminders_owner_id_remind_at_idx" ON "reminders"("owner_id", "remind_at");

-- CreateIndex
CREATE INDEX "reminders_status_remind_at_idx" ON "reminders"("status", "remind_at");

-- CreateIndex
CREATE INDEX "reminders_task_id_idx" ON "reminders"("task_id");

-- AddForeignKey
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

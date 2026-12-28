-- CreateEnum
CREATE TYPE "task_stage" AS ENUM ('INTAKE', 'AWAITING_ACCEPTANCE', 'TODO', 'IN_PROGRESS', 'WAITING_FOR_CLIENT', 'IN_REVIEW', 'PARTNER_APPROVAL', 'READY_FOR_DELIVERY', 'CLOSED');

-- CreateEnum
CREATE TYPE "task_priority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "task_source" AS ENUM ('INTERNAL', 'CLIENT_REQUEST');

-- CreateEnum
CREATE TYPE "task_submission_status" AS ENUM ('SUBMITTED', 'ACCEPTED', 'RETURNED');

-- CreateEnum
CREATE TYPE "task_requirement_provider" AS ENUM ('CLIENT', 'INTERNAL', 'THIRD_PARTY');

-- CreateEnum
CREATE TYPE "task_requirement_status" AS ENUM ('OPEN', 'RECEIVED', 'WAIVED');

-- CreateEnum
CREATE TYPE "task_transfer_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'ACKNOWLEDGED');

-- CreateEnum
CREATE TYPE "task_delivery_type" AS ENUM ('FILING', 'DELIVERY');

-- CreateTable
CREATE TABLE "tasks" (
    "id" UUID NOT NULL,
    "task_no" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "client_id" UUID,
    "created_by" UUID NOT NULL,
    "assignee_id" UUID NOT NULL,
    "reviewer_id" UUID,
    "partner_id" UUID,
    "stage" "task_stage" NOT NULL DEFAULT 'INTAKE',
    "priority" "task_priority" NOT NULL DEFAULT 'MEDIUM',
    "source" "task_source" NOT NULL DEFAULT 'INTERNAL',
    "target_date" DATE,
    "needs_partner_approval" BOOLEAN NOT NULL DEFAULT false,
    "parent_task_id" UUID,
    "closed_at" TIMESTAMPTZ(6),
    "reopen_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_stage_history" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "from_stage" "task_stage",
    "to_stage" "task_stage" NOT NULL,
    "by_user_id" UUID NOT NULL,
    "reason" TEXT,
    "at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_stage_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_comments" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_submissions" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "submitted_by" UUID NOT NULL,
    "note" TEXT,
    "status" "task_submission_status" NOT NULL DEFAULT 'SUBMITTED',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_requirements" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "provider" "task_requirement_provider" NOT NULL,
    "follow_up_date" DATE,
    "status" "task_requirement_status" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "task_requirements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_transfers" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "from_staff_id" UUID NOT NULL,
    "to_staff_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "task_transfer_status" NOT NULL DEFAULT 'PENDING',
    "approver_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "task_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_deliveries" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "type" "task_delivery_type" NOT NULL,
    "reference_no" TEXT,
    "file_id" UUID,
    "delivered_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_date_changes" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "old_date" DATE,
    "new_date" DATE,
    "reason" TEXT NOT NULL,
    "by_user_id" UUID NOT NULL,
    "at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_date_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tasks_task_no_key" ON "tasks"("task_no");

-- CreateIndex
CREATE INDEX "tasks_client_id_idx" ON "tasks"("client_id");

-- CreateIndex
CREATE INDEX "tasks_assignee_id_stage_idx" ON "tasks"("assignee_id", "stage");

-- CreateIndex
CREATE INDEX "tasks_reviewer_id_idx" ON "tasks"("reviewer_id");

-- CreateIndex
CREATE INDEX "tasks_partner_id_idx" ON "tasks"("partner_id");

-- CreateIndex
CREATE INDEX "tasks_stage_target_date_idx" ON "tasks"("stage", "target_date");

-- CreateIndex
CREATE INDEX "tasks_parent_task_id_idx" ON "tasks"("parent_task_id");

-- CreateIndex
CREATE INDEX "task_stage_history_task_id_at_idx" ON "task_stage_history"("task_id", "at");

-- CreateIndex
CREATE INDEX "task_comments_task_id_created_at_idx" ON "task_comments"("task_id", "created_at");

-- CreateIndex
CREATE INDEX "task_submissions_task_id_created_at_idx" ON "task_submissions"("task_id", "created_at");

-- CreateIndex
CREATE INDEX "task_requirements_task_id_status_idx" ON "task_requirements"("task_id", "status");

-- CreateIndex
CREATE INDEX "task_transfers_task_id_status_idx" ON "task_transfers"("task_id", "status");

-- CreateIndex
CREATE INDEX "task_deliveries_task_id_idx" ON "task_deliveries"("task_id");

-- CreateIndex
CREATE INDEX "task_date_changes_task_id_at_idx" ON "task_date_changes"("task_id", "at");

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_partner_id_fkey" FOREIGN KEY ("partner_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_parent_task_id_fkey" FOREIGN KEY ("parent_task_id") REFERENCES "tasks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_stage_history" ADD CONSTRAINT "task_stage_history_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_stage_history" ADD CONSTRAINT "task_stage_history_by_user_id_fkey" FOREIGN KEY ("by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_comments" ADD CONSTRAINT "task_comments_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_comments" ADD CONSTRAINT "task_comments_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_submissions" ADD CONSTRAINT "task_submissions_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_submissions" ADD CONSTRAINT "task_submissions_submitted_by_fkey" FOREIGN KEY ("submitted_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_requirements" ADD CONSTRAINT "task_requirements_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_transfers" ADD CONSTRAINT "task_transfers_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_transfers" ADD CONSTRAINT "task_transfers_from_staff_id_fkey" FOREIGN KEY ("from_staff_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_transfers" ADD CONSTRAINT "task_transfers_to_staff_id_fkey" FOREIGN KEY ("to_staff_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_transfers" ADD CONSTRAINT "task_transfers_approver_id_fkey" FOREIGN KEY ("approver_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_deliveries" ADD CONSTRAINT "task_deliveries_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_deliveries" ADD CONSTRAINT "task_deliveries_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_date_changes" ADD CONSTRAINT "task_date_changes_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_date_changes" ADD CONSTRAINT "task_date_changes_by_user_id_fkey" FOREIGN KEY ("by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

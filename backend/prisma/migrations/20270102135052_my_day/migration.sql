-- CreateEnum
CREATE TYPE "plan_source_type" AS ENUM ('TASK', 'RECURRING', 'OTHER');

-- CreateEnum
CREATE TYPE "plan_block_status" AS ENUM ('PROPOSED', 'ACCEPTED', 'DECLINED', 'DONE');

-- CreateEnum
CREATE TYPE "plan_proposal_type" AS ENUM ('NEW', 'TIME_CHANGE');

-- CreateEnum
CREATE TYPE "plan_proposal_status" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED');

-- CreateEnum
CREATE TYPE "time_session_kind" AS ENUM ('TIMER', 'MANUAL');

-- CreateTable
CREATE TABLE "plan_blocks" (
    "id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "source_type" "plan_source_type" NOT NULL,
    "source_id" UUID,
    "plan_date" DATE NOT NULL,
    "start_time" TEXT,
    "end_time" TEXT,
    "status" "plan_block_status" NOT NULL DEFAULT 'ACCEPTED',
    "planned_by_id" UUID NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "plan_blocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_block_history" (
    "id" UUID NOT NULL,
    "block_id" UUID NOT NULL,
    "old_start" TEXT,
    "old_end" TEXT,
    "new_start" TEXT,
    "new_end" TEXT,
    "changed_by_id" UUID NOT NULL,
    "reason" TEXT,
    "at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plan_block_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "time_sessions" (
    "id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "source_type" "plan_source_type" NOT NULL,
    "source_id" UUID,
    "block_id" UUID,
    "started_at" TIMESTAMPTZ(6) NOT NULL,
    "ended_at" TIMESTAMPTZ(6),
    "kind" "time_session_kind" NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "time_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_proposals" (
    "id" UUID NOT NULL,
    "block_id" UUID NOT NULL,
    "proposed_by_id" UUID NOT NULL,
    "proposed_to_staff_id" UUID NOT NULL,
    "type" "plan_proposal_type" NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "plan_proposal_status" NOT NULL DEFAULT 'PENDING',
    "decided_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plan_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "plan_blocks_staff_id_plan_date_idx" ON "plan_blocks"("staff_id", "plan_date");

-- CreateIndex
CREATE INDEX "plan_block_history_block_id_idx" ON "plan_block_history"("block_id");

-- CreateIndex
CREATE INDEX "time_sessions_staff_id_started_at_idx" ON "time_sessions"("staff_id", "started_at");

-- CreateIndex
CREATE INDEX "time_sessions_staff_id_ended_at_idx" ON "time_sessions"("staff_id", "ended_at");

-- CreateIndex
CREATE INDEX "plan_proposals_proposed_to_staff_id_status_idx" ON "plan_proposals"("proposed_to_staff_id", "status");

-- AddForeignKey
ALTER TABLE "plan_blocks" ADD CONSTRAINT "plan_blocks_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_blocks" ADD CONSTRAINT "plan_blocks_planned_by_id_fkey" FOREIGN KEY ("planned_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_block_history" ADD CONSTRAINT "plan_block_history_block_id_fkey" FOREIGN KEY ("block_id") REFERENCES "plan_blocks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_block_history" ADD CONSTRAINT "plan_block_history_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_sessions" ADD CONSTRAINT "time_sessions_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_sessions" ADD CONSTRAINT "time_sessions_block_id_fkey" FOREIGN KEY ("block_id") REFERENCES "plan_blocks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_proposals" ADD CONSTRAINT "plan_proposals_block_id_fkey" FOREIGN KEY ("block_id") REFERENCES "plan_blocks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_proposals" ADD CONSTRAINT "plan_proposals_proposed_by_id_fkey" FOREIGN KEY ("proposed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_proposals" ADD CONSTRAINT "plan_proposals_proposed_to_staff_id_fkey" FOREIGN KEY ("proposed_to_staff_id") REFERENCES "staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

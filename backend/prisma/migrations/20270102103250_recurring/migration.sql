-- CreateEnum
CREATE TYPE "recurring_status" AS ENUM ('PENDING', 'IN_PROGRESS', 'IN_REVIEW', 'EVIDENCE', 'COMPLETED');

-- CreateEnum
CREATE TYPE "checkpoint_state" AS ENUM ('PENDING', 'REVIEW', 'DONE', 'NA');

-- CreateEnum
CREATE TYPE "recurring_evidence_type" AS ENUM ('FILING_ACK', 'UDIN', 'DELIVERY');

-- CreateEnum
CREATE TYPE "recurring_query_status" AS ENUM ('OPEN', 'CLOSED');

-- CreateTable
CREATE TABLE "service_templates" (
    "id" UUID NOT NULL,
    "service_code" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "service_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "template_checkpoints" (
    "id" UUID NOT NULL,
    "template_id" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "needs_evidence" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "template_checkpoints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recurring_records" (
    "id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "registration_id" UUID,
    "service_code" TEXT NOT NULL,
    "period_key" TEXT NOT NULL,
    "due_date" DATE,
    "due_date_verified" BOOLEAN NOT NULL DEFAULT false,
    "status" "recurring_status" NOT NULL DEFAULT 'PENDING',
    "assignee_id" UUID,
    "reviewer_id" UUID,
    "template_id" UUID NOT NULL,
    "completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "recurring_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recurring_checkpoints" (
    "id" UUID NOT NULL,
    "record_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "state" "checkpoint_state" NOT NULL DEFAULT 'PENDING',
    "na_reason" TEXT,
    "done_by_id" UUID,
    "done_at" TIMESTAMPTZ(6),
    "is_custom" BOOLEAN NOT NULL DEFAULT false,
    "needs_evidence" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "recurring_checkpoints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recurring_evidence" (
    "id" UUID NOT NULL,
    "record_id" UUID NOT NULL,
    "type" "recurring_evidence_type" NOT NULL,
    "reference_no" TEXT NOT NULL,
    "file_id" UUID,
    "added_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recurring_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recurring_queries" (
    "id" UUID NOT NULL,
    "record_id" UUID,
    "client_id" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "raised_period" TEXT NOT NULL,
    "status" "recurring_query_status" NOT NULL DEFAULT 'OPEN',
    "resolution" TEXT,
    "carried_from_query_id" UUID,
    "raised_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "recurring_queries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "service_templates_service_code_idx" ON "service_templates"("service_code");

-- CreateIndex
CREATE UNIQUE INDEX "service_templates_service_code_version_key" ON "service_templates"("service_code", "version");

-- CreateIndex
CREATE UNIQUE INDEX "template_checkpoints_template_id_seq_key" ON "template_checkpoints"("template_id", "seq");

-- CreateIndex
CREATE INDEX "recurring_records_service_code_period_key_idx" ON "recurring_records"("service_code", "period_key");

-- CreateIndex
CREATE INDEX "recurring_records_assignee_id_idx" ON "recurring_records"("assignee_id");

-- CreateIndex
CREATE INDEX "recurring_records_status_idx" ON "recurring_records"("status");

-- CreateIndex
CREATE UNIQUE INDEX "recurring_records_client_id_registration_id_service_code_pe_key" ON "recurring_records"("client_id", "registration_id", "service_code", "period_key");

-- CreateIndex
CREATE INDEX "recurring_checkpoints_record_id_idx" ON "recurring_checkpoints"("record_id");

-- CreateIndex
CREATE UNIQUE INDEX "recurring_checkpoints_record_id_seq_key" ON "recurring_checkpoints"("record_id", "seq");

-- CreateIndex
CREATE INDEX "recurring_evidence_record_id_idx" ON "recurring_evidence"("record_id");

-- CreateIndex
CREATE INDEX "recurring_queries_client_id_status_idx" ON "recurring_queries"("client_id", "status");

-- CreateIndex
CREATE INDEX "recurring_queries_record_id_idx" ON "recurring_queries"("record_id");

-- AddForeignKey
ALTER TABLE "template_checkpoints" ADD CONSTRAINT "template_checkpoints_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "service_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recurring_records" ADD CONSTRAINT "recurring_records_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recurring_records" ADD CONSTRAINT "recurring_records_registration_id_fkey" FOREIGN KEY ("registration_id") REFERENCES "client_registrations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recurring_records" ADD CONSTRAINT "recurring_records_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recurring_records" ADD CONSTRAINT "recurring_records_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recurring_records" ADD CONSTRAINT "recurring_records_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "service_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recurring_checkpoints" ADD CONSTRAINT "recurring_checkpoints_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "recurring_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recurring_evidence" ADD CONSTRAINT "recurring_evidence_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "recurring_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recurring_evidence" ADD CONSTRAINT "recurring_evidence_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recurring_queries" ADD CONSTRAINT "recurring_queries_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "recurring_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recurring_queries" ADD CONSTRAINT "recurring_queries_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recurring_queries" ADD CONSTRAINT "recurring_queries_carried_from_query_id_fkey" FOREIGN KEY ("carried_from_query_id") REFERENCES "recurring_queries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

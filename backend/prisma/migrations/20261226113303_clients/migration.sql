-- CreateEnum
CREATE TYPE "client_entity_type" AS ENUM ('COMPANY', 'LLP', 'PARTNERSHIP', 'PROPRIETOR', 'TRUST', 'INDIVIDUAL', 'OTHER');

-- CreateEnum
CREATE TYPE "client_status" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "client_registration_type" AS ENUM ('GST', 'TAN', 'PF', 'ESI', 'OTHER');

-- CreateEnum
CREATE TYPE "client_person_role" AS ENUM ('DIRECTOR', 'PARTNER', 'SHAREHOLDER');

-- CreateEnum
CREATE TYPE "client_user_access" AS ENUM ('MAIN', 'REP');

-- CreateTable
CREATE TABLE "clients" (
    "id" UUID NOT NULL,
    "client_code" TEXT NOT NULL,
    "legal_name" TEXT NOT NULL,
    "trade_name" TEXT,
    "entity_type" "client_entity_type" NOT NULL,
    "pan" TEXT,
    "tan" TEXT,
    "cin_llpin" TEXT,
    "status" "client_status" NOT NULL DEFAULT 'ACTIVE',
    "partner_staff_id" UUID,
    "tl_staff_id" UUID,
    "default_tm_staff_id" UUID,
    "address_line1" TEXT,
    "address_line2" TEXT,
    "city" TEXT,
    "state" TEXT,
    "pincode" TEXT,
    "start_period" TEXT,
    "archived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_registrations" (
    "id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "type" "client_registration_type" NOT NULL,
    "number" TEXT NOT NULL,
    "state" TEXT,
    "address" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "client_registrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_contacts" (
    "id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "designation" TEXT,
    "is_main" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "client_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_people" (
    "id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "pan_din" TEXT,
    "role" "client_person_role" NOT NULL,
    "shareholding_pct" DECIMAL(5,2),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "client_people_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_services" (
    "id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "service_code" TEXT NOT NULL,
    "start_period" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" UUID,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "client_services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_user_map" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "access" "client_user_access" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "client_user_map_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "clients_client_code_key" ON "clients"("client_code");

-- CreateIndex
CREATE INDEX "clients_status_idx" ON "clients"("status");

-- CreateIndex
CREATE INDEX "clients_pan_idx" ON "clients"("pan");

-- CreateIndex
CREATE INDEX "clients_partner_staff_id_idx" ON "clients"("partner_staff_id");

-- CreateIndex
CREATE INDEX "clients_tl_staff_id_idx" ON "clients"("tl_staff_id");

-- CreateIndex
CREATE INDEX "clients_default_tm_staff_id_idx" ON "clients"("default_tm_staff_id");

-- CreateIndex
CREATE INDEX "client_registrations_client_id_idx" ON "client_registrations"("client_id");

-- CreateIndex
CREATE INDEX "client_registrations_type_number_idx" ON "client_registrations"("type", "number");

-- CreateIndex
CREATE INDEX "client_contacts_client_id_idx" ON "client_contacts"("client_id");

-- CreateIndex
CREATE INDEX "client_people_client_id_idx" ON "client_people"("client_id");

-- CreateIndex
CREATE INDEX "client_services_client_id_idx" ON "client_services"("client_id");

-- CreateIndex
CREATE INDEX "client_services_service_code_idx" ON "client_services"("service_code");

-- CreateIndex
CREATE INDEX "client_user_map_client_id_idx" ON "client_user_map"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "client_user_map_user_id_client_id_key" ON "client_user_map"("user_id", "client_id");

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_partner_staff_id_fkey" FOREIGN KEY ("partner_staff_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_tl_staff_id_fkey" FOREIGN KEY ("tl_staff_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_default_tm_staff_id_fkey" FOREIGN KEY ("default_tm_staff_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_registrations" ADD CONSTRAINT "client_registrations_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_contacts" ADD CONSTRAINT "client_contacts_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_people" ADD CONSTRAINT "client_people_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_services" ADD CONSTRAINT "client_services_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_user_map" ADD CONSTRAINT "client_user_map_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_user_map" ADD CONSTRAINT "client_user_map_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

import { Prisma } from "../../generated/prisma/client.js";
import type { Role } from "../../generated/prisma/enums.js";
import { env } from "../../config/env.js";
import { writeAudit } from "../../lib/audit.js";
import { prisma } from "../../lib/db.js";
import { notFound } from "../../middleware/error.js";

/** The settings Module 1.2 owns. Each key's value shape is validated in settings.routes.ts. */
export const SETTING_KEYS = [
  "office.working_hours",
  "reminders.thresholds",
  "office.announcement",
] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

export function isSettingKey(key: string): key is SettingKey {
  return (SETTING_KEYS as readonly string[]).includes(key);
}

export interface Setting {
  key: SettingKey;
  value: Prisma.JsonValue;
  updatedAt: Date;
}

type Actor = { id: string; role: Role; ip?: string | null };

export async function getSetting(key: SettingKey): Promise<Setting> {
  const row = await prisma.appSetting.findUnique({ where: { key } });
  if (!row) throw notFound("Setting not found");
  return { key, value: row.value, updatedAt: row.updatedAt };
}

export async function putSetting(
  key: SettingKey,
  value: Record<string, unknown>,
  actor: Actor,
): Promise<Setting> {
  // Working hours always carry the app timezone so calendar views open the right day window.
  const next: Record<string, unknown> =
    key === "office.working_hours" ? { ...value, timezone: env.APP_TIMEZONE } : value;

  return prisma.$transaction(async (tx) => {
    const existing = await tx.appSetting.findUnique({ where: { key }, select: { value: true } });

    const row = await tx.appSetting.upsert({
      where: { key },
      create: { key, value: toJson(next), createdBy: actor.id },
      update: { value: toJson(next) },
      select: { updatedAt: true },
    });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "settings.updated",
      entityType: "app_setting",
      entityId: key,
      before: existing?.value ?? null,
      after: next,
      ip: actor.ip ?? null,
    });

    return { key, value: next as Prisma.JsonValue, updatedAt: row.updatedAt };
  });
}

function toJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

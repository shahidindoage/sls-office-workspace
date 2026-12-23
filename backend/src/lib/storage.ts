import { randomBytes } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Readable } from "node:stream";
import { env } from "../config/env.js";

/**
 * Storage abstraction (Build Plan 5.3). Callers never touch disk paths directly.
 * Local-disk driver now; Cloudflare R2 driver plugs in later with no caller changes.
 */
export interface StorageProvider {
  put(key: string, data: Buffer, mime?: string): Promise<void>;
  get(key: string): Promise<Readable>;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
}

function safeKey(key: string): string {
  const normalized = path.posix.normalize(key).replace(/^\/+/, "");
  if (normalized.startsWith("..") || normalized.includes("/../")) {
    throw new Error("Invalid storage key");
  }
  return normalized;
}

export function createLocalDiskStorage(baseDir: string): StorageProvider {
  const root = path.resolve(baseDir);

  return {
    async put(key, data) {
      const target = path.join(root, safeKey(key));
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, data);
    },

    async get(key) {
      const target = path.join(root, safeKey(key));
      if (!existsSync(target)) throw new Error("File not found in storage");
      return createReadStream(target);
    },

    async delete(key) {
      const target = path.join(root, safeKey(key));
      await rm(target, { force: true });
    },

    async exists(key) {
      const target = path.join(root, safeKey(key));
      try {
        await stat(target);
        return true;
      } catch {
        return false;
      }
    },
  };
}

/** Random, unguessable storage key. The original filename is kept only in the database. */
export function newStorageKey(originalName: string): string {
  const ext = path.extname(originalName).toLowerCase().replace(/[^a-z0-9.]/g, "");
  const now = new Date();
  const folder = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  return `${folder}/${randomBytes(16).toString("hex")}${ext}`;
}

function buildProvider(): StorageProvider {
  if (env.STORAGE_DRIVER === "local") {
    return createLocalDiskStorage(env.STORAGE_LOCAL_DIR);
  }
  throw new Error('STORAGE_DRIVER="r2" is not implemented yet (arrives later)');
}

export const storage: StorageProvider = buildProvider();

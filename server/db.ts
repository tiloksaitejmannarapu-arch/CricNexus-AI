import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { DB_PATH, runCricsheetIngestion } from './ingest.ts';

let dbInstance: DatabaseSync | null = null;

export async function getDb(): Promise<DatabaseSync> {
  if (dbInstance) return dbInstance;
  if (!fs.existsSync(DB_PATH)) {
    await runCricsheetIngestion({ forceDownload: true });
  }
  dbInstance = new DatabaseSync(DB_PATH, { readOnly: true });
  return dbInstance;
}

export function reloadDb(): DatabaseSync {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore close error
    }
    dbInstance = null;
  }
  dbInstance = new DatabaseSync(DB_PATH, { readOnly: true });
  return dbInstance;
}

export function closeDbForWrite(): void {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore close error
    }
    dbInstance = null;
  }
}

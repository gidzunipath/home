import { recordRoute } from "../../../../../../../lib/storageRecordsRoute";
import {
  deleteRecordFiles,
  RecordError,
} from "../../../../../../../lib/storageRecords";

export const maxDuration = 60;

// DELETE { keys: [...] } or { all: true }: removes files, keeps the record.
export const DELETE = recordRoute(
  async ({ request, admin, client, host, kind, id }) => {
    const body = await request.json().catch(() => null);
    const keys =
      Array.isArray(body?.keys) && body.keys.length ? body.keys : null;
    if (!keys && body?.all !== true) {
      throw new RecordError("Choose which files to delete.");
    }
    const result = await deleteRecordFiles(client, host, kind, id, keys);
    console.log(
      `Storage delete: ${admin.email} deleted ${result.deleted} files from ${kind} ${id}`
    );
    return result;
  },
  { superAdmin: true }
);

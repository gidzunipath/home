import { recordRoute } from "../../../../../../lib/storageRecordsRoute";
import {
  deleteRecord,
  getRecord,
  RecordError,
} from "../../../../../../lib/storageRecords";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const GET = recordRoute(({ client, host, kind, id }) =>
  getRecord(client, host, kind, id)
);

// DELETE { confirmName }: removes the record and its files.
export const DELETE = recordRoute(
  async ({ request, admin, client, host, kind, id }) => {
    const body = await request.json().catch(() => null);
    if (typeof body?.confirmName !== "string" || !body.confirmName.trim()) {
      throw new RecordError("Type the name to confirm.");
    }
    const result = await deleteRecord(client, host, kind, id, body.confirmName);
    console.log(
      `Storage delete: ${admin.email} deleted ${kind} ${id} with ${result.deletedFiles} files`
    );
    return result;
  },
  { superAdmin: true }
);

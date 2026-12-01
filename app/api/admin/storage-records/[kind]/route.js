import { recordRoute } from "../../../../../lib/storageRecordsRoute";
import { listRecords } from "../../../../../lib/storageRecords";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const GET = recordRoute(({ client, host, kind }) =>
  listRecords(client, host, kind)
);

import { NextResponse } from "next/server";
import { authorizeStorage, supabaseStorageAdmin } from "./storageAdmin";
import { RECORD_KINDS, RecordError } from "./storageRecords";

// Shared handling for the record routes: permission, record kind and errors.
export function recordRoute(handler, options) {
  return async (request, { params }) => {
    try {
      const { admin, rejected } = await authorizeStorage(request, options);
      if (rejected) return rejected;

      const { kind, id } = await params;
      if (!Object.hasOwn(RECORD_KINDS, kind)) {
        throw new RecordError("Unknown record type.", 404);
      }

      const data = await handler({
        request,
        admin,
        kind,
        id,
        client: supabaseStorageAdmin,
        host: new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host,
      });
      return NextResponse.json(
        { success: true, data },
        { headers: { "Cache-Control": "no-store" } }
      );
    } catch (err) {
      if (err instanceof RecordError) {
        return NextResponse.json(
          { success: false, error: err.message },
          { status: err.status }
        );
      }
      console.error("Storage records error:", err);
      return NextResponse.json(
        { success: false, error: "The request failed. Refresh and try again." },
        { status: 500 }
      );
    }
  };
}

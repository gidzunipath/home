import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireAdminAuth, updateSessionActivity } from "./adminAuth";
import { canManageAdmins } from "../app/admin/components/adminNavConfig";

export const supabaseStorageAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Resolves to { admin } when allowed, otherwise { rejected: Response }.
// File paths can identify applicants, so this is limited to admin managers.
// Deleting is further limited to super admins.
export async function authorizeStorage(request, { superAdmin = false } = {}) {
  const auth = await requireAdminAuth(request);
  if (!auth.isAuthorized) return { rejected: auth.response };

  const allowed = superAdmin
    ? auth.adminData.role === "super_admin"
    : canManageAdmins(auth.adminData);
  if (!allowed) {
    return {
      rejected: NextResponse.json(
        {
          success: false,
          error: superAdmin
            ? "Only super admins can delete."
            : "You do not have access to storage.",
        },
        { status: 403 }
      ),
    };
  }

  const sessionToken = request.cookies?.get?.("admin_session")?.value;
  if (sessionToken) await updateSessionActivity(sessionToken);

  return { admin: auth.adminData };
}

// Returns an error response, or null when the admin may manage storage.
export async function rejectStorageRequest(request) {
  const { rejected } = await authorizeStorage(request);
  return rejected || null;
}

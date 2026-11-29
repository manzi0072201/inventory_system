import { requireRequestSession } from "@/lib/auth/session";
import { getSql } from "@/lib/db";
import { failUnexpected, ok } from "@/lib/http";
import { resolveStoredFile } from "@/lib/storage";

export const dynamic = "force-dynamic";

type BrandingRow = {
  company: Record<string, unknown> | null;
};

export async function GET(request: Request) {
  try {
    await requireRequestSession(request);
    const sql = getSql();
    const rows = (await sql`select company from app_settings where id`) as BrandingRow[];
    const company = rows[0]?.company ?? {};
    const storedLogo = typeof company.logoUrl === "string" ? company.logoUrl : "";
    const logoUrl = storedLogo ? await resolveStoredFile(storedLogo) : "";
    return ok({
      companyName: typeof company.companyName === "string" ? company.companyName : "",
      logoUrl,
      logoUrlStored: storedLogo,
    });
  } catch (error) {
    return failUnexpected(error);
  }
}

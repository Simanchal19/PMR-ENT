import { NextRequest, NextResponse } from "next/server";
import { getDailyRecordsSnapshot } from "@/lib/dailyRecords";
import {
  formatDisplayDate,
  getTodayYMD,
  validateTransactionDate,
} from "@/lib/dateUtils";

const AUTH_COOKIE = "tpm_auth_session";

function getAuthenticatedUser(request: NextRequest): { role: string } | null {
  const cookieVal = request.cookies.get(AUTH_COOKIE)?.value;
  if (!cookieVal) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(cookieVal));
    if (parsed?.expiresAt && parsed.expiresAt > Date.now() && parsed?.user?.role) {
      return { role: String(parsed.user.role) };
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Server-side validation & query endpoint for Daily Records.
 * Rejects unauthenticated requests (401) as well as malformed or future dates (400).
 */
export async function GET(request: NextRequest) {
  const user = getAuthenticatedUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const today = getTodayYMD();
  const requestedDate = request.nextUrl.searchParams.get("date") || today;
  const search = request.nextUrl.searchParams.get("search") || "";

  const dateValidation = validateTransactionDate(requestedDate, {
    allowFuture: false,
    label: "Selected date",
    todayYMD: today,
  });

  if (!dateValidation.ok) {
    return NextResponse.json(
      {
        valid: false,
        error: dateValidation.error,
        today,
      },
      { status: 400 }
    );
  }

  const snapshot = getDailyRecordsSnapshot(dateValidation.ymd, search);

  return NextResponse.json({
    valid: true,
    displayDate: formatDisplayDate(dateValidation.ymd),
    today,
    ...snapshot,
  });
}

import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, getSupabaseAdminClient } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/types";

interface SyncChangePayload {
  collectionKey: string;
  replace?: boolean;
  upserts?: Array<{
    recordId: string;
    payload: unknown;
    sortOrder?: number;
  }>;
  deletes?: string[];
}

const CHUNK_SIZE = 250;

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /erp_sync_records.*does not exist|could not find the table.*erp_sync_records/i.test(
      error.message || ""
    )
  );
}

async function authorizeCaller() {
  const supabase = createServerSupabaseClient();
  if (!supabase) {
    return { error: "Supabase is not configured on this server.", status: 503 as const };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Unauthorized. Please sign in again.", status: 401 as const };
  }

  const db = getSupabaseAdminClient() || supabase;

  const { data: profile, error: profileError } = await db
    .from("profiles")
    .select("id, business_id, role, is_active")
    .eq("id", user.id)
    .single();

  if (profileError || !profile || !profile.is_active) {
    return { error: "Forbidden. Active user profile required.", status: 403 as const };
  }

  return {
    db,
    userId: user.id,
    businessId: profile.business_id as string,
    role: profile.role as UserRole,
  };
}

export async function GET() {
  const auth = await authorizeCaller();
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const allRows: Array<{
    collection_key: string;
    record_id: string;
    payload: unknown;
    sort_order: number;
    is_deleted: boolean;
  }> = [];

  const pageSize = 1000;
  let offset = 0;

  while (true) {
    const { data, error } = await auth.db
      .from("erp_sync_records")
      .select("collection_key, record_id, payload, sort_order, is_deleted")
      .eq("business_id", auth.businessId)
      .order("sort_order", { ascending: true })
      .order("updated_at", { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json({
          setupRequired: true,
          initialized: false,
          collections: {},
        });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const batch = data || [];
    allRows.push(...batch);
    if (batch.length < pageSize) break;
    offset += pageSize;
  }

  const initialized = allRows.length > 0;
  const collections: Record<string, unknown> = {};

  for (const row of allRows) {
    if (row.is_deleted) continue;
    if (row.record_id === "__singleton__") {
      collections[row.collection_key] = row.payload;
      continue;
    }
    if (!Array.isArray(collections[row.collection_key])) {
      collections[row.collection_key] = [];
    }
    (collections[row.collection_key] as unknown[]).push(row.payload);
  }

  return NextResponse.json({
    setupRequired: false,
    initialized,
    collections,
    serverTime: new Date().toISOString(),
  });
}

async function upsertInChunks(
  db: NonNullable<ReturnType<typeof getSupabaseAdminClient>> | NonNullable<ReturnType<typeof createServerSupabaseClient>>,
  rows: Array<{
    business_id: string;
    collection_key: string;
    record_id: string;
    payload: unknown;
    sort_order: number;
    is_deleted: boolean;
    updated_by: string;
  }>
) {
  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const chunk = rows.slice(i, i + CHUNK_SIZE);
    const { error } = await db.from("erp_sync_records").upsert(chunk, {
      onConflict: "business_id,collection_key,record_id",
    });
    if (error) return error;
  }
  return null;
}

export async function POST(request: NextRequest) {
  const auth = await authorizeCaller();
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (auth.role === "viewer") {
    return NextResponse.json(
      { error: "Read-only accounts cannot modify synced ERP records." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid sync payload." }, { status: 400 });
  }

  if (body.action === "bootstrap") {
    const { count, error: countError } = await auth.db
      .from("erp_sync_records")
      .select("record_id", { count: "exact", head: true })
      .eq("business_id", auth.businessId);

    if (countError) {
      if (isMissingTableError(countError)) {
        return NextResponse.json({ setupRequired: true, ok: false });
      }
      return NextResponse.json({ error: countError.message }, { status: 500 });
    }

    if ((count || 0) > 0) {
      return NextResponse.json({ ok: true, alreadyInitialized: true });
    }

    const inputCollections = (body.collections || {}) as Record<string, unknown>;
    const rowsToInsert: Array<{
      business_id: string;
      collection_key: string;
      record_id: string;
      payload: unknown;
      sort_order: number;
      is_deleted: boolean;
      updated_by: string;
    }> = [];

    for (const [collectionKey, value] of Object.entries(inputCollections)) {
      if (Array.isArray(value)) {
        value.forEach((item, idx) => {
          const recId = String((item as Record<string, unknown>)?.id || `${collectionKey}-${idx}`);
          rowsToInsert.push({
            business_id: auth.businessId,
            collection_key: collectionKey,
            record_id: recId,
            payload: item,
            sort_order: idx,
            is_deleted: false,
            updated_by: auth.userId,
          });
        });
      } else if (value && typeof value === "object") {
        rowsToInsert.push({
          business_id: auth.businessId,
          collection_key: collectionKey,
          record_id: "__singleton__",
          payload: value,
          sort_order: 0,
          is_deleted: false,
          updated_by: auth.userId,
        });
      }
    }

    const upsertErr = await upsertInChunks(auth.db, rowsToInsert);
    if (upsertErr) {
      if (isMissingTableError(upsertErr)) {
        return NextResponse.json({ setupRequired: true, ok: false });
      }
      return NextResponse.json({ error: upsertErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, bootstrapped: rowsToInsert.length });
  }

  // Incremental delta / replace sync
  const changes = Array.isArray(body.changes) ? (body.changes as SyncChangePayload[]) : [];
  if (changes.length === 0) {
    return NextResponse.json({ ok: true });
  }

  for (const change of changes) {
    const collectionKey = String(change.collectionKey || "").trim();
    if (!collectionKey) continue;

    if (change.replace) {
      const { error: markErr } = await auth.db
        .from("erp_sync_records")
        .update({ is_deleted: true, updated_by: auth.userId })
        .eq("business_id", auth.businessId)
        .eq("collection_key", collectionKey)
        .eq("is_deleted", false);

      if (markErr) {
        if (isMissingTableError(markErr)) {
          return NextResponse.json({ setupRequired: true, ok: false });
        }
        return NextResponse.json({ error: markErr.message }, { status: 500 });
      }
    }

    if (Array.isArray(change.deletes) && change.deletes.length > 0) {
      for (let i = 0; i < change.deletes.length; i += CHUNK_SIZE) {
        const idChunk = change.deletes.slice(i, i + CHUNK_SIZE);
        const { error: delErr } = await auth.db
          .from("erp_sync_records")
          .update({ is_deleted: true, updated_by: auth.userId })
          .eq("business_id", auth.businessId)
          .eq("collection_key", collectionKey)
          .in("record_id", idChunk);

        if (delErr) {
          if (isMissingTableError(delErr)) {
            return NextResponse.json({ setupRequired: true, ok: false });
          }
          return NextResponse.json({ error: delErr.message }, { status: 500 });
        }
      }
    }

    if (Array.isArray(change.upserts) && change.upserts.length > 0) {
      const rows = change.upserts.map((u, idx) => ({
        business_id: auth.businessId,
        collection_key: collectionKey,
        record_id: String(u.recordId),
        payload: u.payload,
        sort_order: typeof u.sortOrder === "number" ? u.sortOrder : idx,
        is_deleted: false,
        updated_by: auth.userId,
      }));
      const upsertErr = await upsertInChunks(auth.db, rows);
      if (upsertErr) {
        if (isMissingTableError(upsertErr)) {
          return NextResponse.json({ setupRequired: true, ok: false });
        }
        return NextResponse.json({ error: upsertErr.message }, { status: 500 });
      }
    }
  }

  return NextResponse.json({ ok: true, serverTime: new Date().toISOString() });
}

import fs from "fs/promises";
import path from "path";
import {
  DEFAULT_HOMEPAGE_CONFIG,
  HOMEPAGE_SETTING_KEY,
  HomepageConfig,
  normalizeHomepageConfig,
} from "./homepageConfig";
import {
  createServerSupabaseClient,
  getSupabaseAdminClient,
  isSupabaseConfigured,
} from "./supabase/server";

const LOCAL_DATA_FILE = path.join(process.cwd(), ".data", "homepage-config.json");

async function readLocalFallback(): Promise<HomepageConfig> {
  try {
    const raw = await fs.readFile(LOCAL_DATA_FILE, "utf8");
    return normalizeHomepageConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_HOMEPAGE_CONFIG;
  }
}

async function writeLocalFallback(config: HomepageConfig): Promise<void> {
  const dir = path.dirname(LOCAL_DATA_FILE);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(LOCAL_DATA_FILE, JSON.stringify(config, null, 2), "utf8");
}

export async function getHomepageConfigServer(): Promise<HomepageConfig> {
  if (isSupabaseConfigured) {
    const db = getSupabaseAdminClient() || createServerSupabaseClient();
    if (db) {
      try {
        const { data, error } = await db
          .from("business_settings")
          .select("setting_value, updated_at")
          .eq("setting_key", HOMEPAGE_SETTING_KEY)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!error && data?.setting_value) {
          return normalizeHomepageConfig({
            ...(data.setting_value as Record<string, unknown>),
            updatedAt: data.updated_at || (data.setting_value as Record<string, unknown>)?.updatedAt,
          });
        }
      } catch {
        // Fall through to local fallback if table or policy is not ready
      }
    }
  }

  return readLocalFallback();
}

export async function saveHomepageConfigServer(
  nextConfig: HomepageConfig,
  options: { businessId?: string } = {}
): Promise<{ config: HomepageConfig; storage: "supabase" | "local" }> {
  const normalized = normalizeHomepageConfig({
    ...nextConfig,
    updatedAt: new Date().toISOString(),
  });

  if (isSupabaseConfigured && options.businessId) {
    const supabase = createServerSupabaseClient();
    const db = getSupabaseAdminClient() || supabase;
    if (db) {
      const { data, error } = await db
        .from("business_settings")
        .upsert(
          {
            business_id: options.businessId,
            setting_key: HOMEPAGE_SETTING_KEY,
            setting_value: normalized,
          },
          { onConflict: "business_id,setting_key" }
        )
        .select("setting_value, updated_at")
        .single();

      if (!error && data?.setting_value) {
        return {
          config: normalizeHomepageConfig({
            ...(data.setting_value as Record<string, unknown>),
            updatedAt: data.updated_at,
          }),
          storage: "supabase",
        };
      }
      if (error) {
        throw new Error(error.message || "Failed to save homepage settings in Supabase.");
      }
    }
  }

  await writeLocalFallback(normalized);
  return { config: normalized, storage: "local" };
}

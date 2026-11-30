/**
 * Durable GEO profile registry.
 * Hot path stays in-memory; every mutation also writes to:
 *   1) data/geo_profiles.json (local / Railway / ALLOW_FILE_DATABASE)
 *   2) public.geo_profiles via Supabase when service credentials exist
 * Paid activate must survive process restart.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { GeoEntityProfile } from './geo-types.js';

type ProfileMap = Map<string, GeoEntityProfile>;

let cache: ProfileMap | null = null;
let supabase: SupabaseClient | null | undefined;
let persistPath = '';

function getPersistPath(): string {
  if (persistPath) return persistPath;
  const dataDir = path.resolve(process.cwd(), 'data');
  try {
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  } catch {
    /* ignore */
  }
  persistPath = path.join(dataDir, 'geo_profiles.json');
  return persistPath;
}

function getSupabase(): SupabaseClient | null {
  if (supabase !== undefined) return supabase;
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    '';
  if (!url || !key) {
    supabase = null;
    return null;
  }
  try {
    supabase = createClient(url, key);
  } catch {
    supabase = null;
  }
  return supabase;
}

function rowToProfile(row: Record<string, unknown>): GeoEntityProfile {
  return {
    id: String(row.id),
    slug: String(row.slug),
    organizationId: row.organization_id ? String(row.organization_id) : undefined,
    name: String(row.name || ''),
    industry: (row.industry as GeoEntityProfile['industry']) || 'GENERAL',
    tagline: String(row.tagline || ''),
    description: String(row.description || ''),
    url: String(row.url || ''),
    telephone: String(row.telephone || ''),
    address: (row.address as GeoEntityProfile['address']) || {
      street: '',
      locality: '',
      city: '',
      state: '',
      postalCode: '',
      country: 'IN',
    },
    openingHours: String(row.opening_hours || ''),
    priceRange: String(row.price_range || ''),
    doctorsOrTeam: Array.isArray(row.doctors_or_team) ? (row.doctors_or_team as GeoEntityProfile['doctorsOrTeam']) : [],
    services: Array.isArray(row.services) ? (row.services as GeoEntityProfile['services']) : [],
    faqs: Array.isArray(row.faqs) ? (row.faqs as GeoEntityProfile['faqs']) : [],
    geoEnabled: Boolean(row.geo_enabled),
    voiceEnabled: row.voice_enabled !== false,
    subscriptionStatus: (row.subscription_status as GeoEntityProfile['subscriptionStatus']) || 'PENDING_PAYMENT',
    updatedAt: String(row.updated_at || new Date().toISOString()),
    pendingCheckout: (row.pending_checkout as GeoEntityProfile['pendingCheckout']) || undefined,
  };
}

function profileToRow(p: GeoEntityProfile): Record<string, unknown> {
  return {
    id: p.id,
    slug: p.slug,
    organization_id: p.organizationId || null,
    name: p.name,
    industry: p.industry,
    tagline: p.tagline || null,
    description: p.description || null,
    url: p.url || null,
    telephone: p.telephone || null,
    address: p.address || {},
    opening_hours: p.openingHours || null,
    price_range: p.priceRange || null,
    doctors_or_team: p.doctorsOrTeam || [],
    services: p.services || [],
    faqs: p.faqs || [],
    geo_enabled: p.geoEnabled,
    voice_enabled: p.voiceEnabled,
    subscription_status: p.subscriptionStatus,
    pending_checkout: p.pendingCheckout || null,
    updated_at: p.updatedAt || new Date().toISOString(),
  };
}

function writeFileSnapshot(map: ProfileMap): void {
  if (process.env.NODE_ENV === 'test') return;
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_FILE_DATABASE !== 'true' && !getSupabase()) {
    // Still write when no Supabase — better than silent loss on Railway/local.
  }
  try {
    const payload = {
      updatedAt: new Date().toISOString(),
      profiles: Array.from(map.values()),
    };
    fs.writeFileSync(getPersistPath(), JSON.stringify(payload, null, 2), 'utf8');
  } catch (err: any) {
    console.warn('[GEO Store] file persist failed:', err?.message || err);
  }
}

async function upsertSupabase(profile: GeoEntityProfile): Promise<void> {
  if (process.env.NODE_ENV === 'test') return;
  const client = getSupabase();
  if (!client) return;
  try {
    const { error } = await client.from('geo_profiles').upsert(profileToRow(profile), { onConflict: 'slug' });
    if (error) console.warn('[GEO Store] supabase upsert failed:', error.message);
  } catch (err: any) {
    console.warn('[GEO Store] supabase upsert error:', err?.message || err);
  }
}

function loadFileInto(map: ProfileMap): void {
  const file = getPersistPath();
  if (!fs.existsSync(file)) return;
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    const list = Array.isArray(raw?.profiles) ? raw.profiles : Array.isArray(raw) ? raw : [];
    for (const p of list) {
      if (p?.slug) map.set(p.slug, p as GeoEntityProfile);
    }
  } catch (err: any) {
    console.warn('[GEO Store] file load failed:', err?.message || err);
  }
}

/** Overlay rows from Postgres. Paid activate survives Vercel cold starts. */
export async function hydrateGeoProfilesFromSupabase(): Promise<number> {
  if (process.env.NODE_ENV === 'test') return 0;
  const client = getSupabase();
  const map = cache;
  if (!client || !map) return 0;
  try {
    const { data, error } = await client.from('geo_profiles').select('*');
    if (error) {
      console.warn('[GEO Store] supabase hydrate failed:', error.message);
      return 0;
    }
    let n = 0;
    for (const row of data || []) {
      if (!row?.slug) continue;
      map.set(String(row.slug), rowToProfile(row as Record<string, unknown>));
      n += 1;
    }
    if (n > 0) console.log(`[GEO Store] Hydrated ${n} profile(s) from Supabase`);
    return n;
  } catch (err: any) {
    console.warn('[GEO Store] supabase hydrate error:', err?.message || err);
    return 0;
  }
}

/** Fetch one slug from Postgres when cache miss (post-activate on another instance). */
export async function fetchGeoProfileFromSupabase(slug: string): Promise<GeoEntityProfile | undefined> {
  if (process.env.NODE_ENV === 'test') return undefined;
  const client = getSupabase();
  if (!client || !slug) return undefined;
  try {
    const { data, error } = await client.from('geo_profiles').select('*').eq('slug', slug).maybeSingle();
    if (error || !data) return undefined;
    const profile = rowToProfile(data as Record<string, unknown>);
    if (cache) cache.set(profile.slug, profile);
    return profile;
  } catch {
    return undefined;
  }
}

/**
 * Initialize cache: seed baselines, then overlay durable file.
 * Call hydrateGeoProfilesFromSupabase() after init (registerGeoRoutes).
 */
export function initGeoProfileStore(seeds: GeoEntityProfile[]): ProfileMap {
  if (cache) return cache;
  const map: ProfileMap = new Map();
  for (const s of seeds) {
    map.set(s.slug, { ...s });
  }
  loadFileInto(map);
  cache = map;
  return map;
}

export function getGeoProfilesMap(): ProfileMap {
  if (!cache) {
    throw new Error('GEO profile store not initialized — call initGeoProfileStore first');
  }
  return cache;
}

export function getGeoProfile(slug: string): GeoEntityProfile | undefined {
  return getGeoProfilesMap().get(slug);
}

export function listGeoProfiles(): GeoEntityProfile[] {
  return Array.from(getGeoProfilesMap().values());
}

/** Mutate + persist. Always clone into the map so callers hold a live reference. */
export function saveGeoProfile(profile: GeoEntityProfile): GeoEntityProfile {
  const map = getGeoProfilesMap();
  profile.updatedAt = profile.updatedAt || new Date().toISOString();
  map.set(profile.slug, profile);
  writeFileSnapshot(map);
  void upsertSupabase(profile);
  return profile;
}

/** Test helper — wipe and re-seed without touching disk when NODE_ENV=test. */
export function resetGeoProfileStoreForTests(seeds: GeoEntityProfile[]): void {
  cache = null;
  initGeoProfileStore(seeds);
}

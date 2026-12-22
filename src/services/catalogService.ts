import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { LOYALTY_PROGRAM } from '../data/loyaltyData';
import { MENU_ITEMS, MENU_META } from '../data/menuData';
import { TABLES } from '../data/tablesData';
import type {
  MenuAddon,
  MenuCategoryRecord,
  MenuItem,
  MenuSource,
  RestaurantSettings,
  SpiceLevel,
  TableInfo,
  TimeWindow,
} from '../types';

const CATALOG_CHANNEL = 'id-vadapalani-catalog-sync';
const DISH_IMAGE_VERSION = '2';

export function withDishImageVersion(url: string): string {
  if (!url || !url.startsWith('/images/dishes/') || url.includes('?v=')) return url;
  return `${url}?v=${DISH_IMAGE_VERSION}`;
}

function broadcastCatalogUpdate(): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(CATALOG_CHANNEL);
      ch.postMessage({ type: 'catalog-updated', ts: Date.now() });
      ch.close();
    }
  } catch {
    // Ignore broadcast failures
  }
}

export function getDefaultSettings(): RestaurantSettings {
  return {
    id: 'default',
    name: MENU_META.name,
    tagline: MENU_META.tagline,
    taxNote: MENU_META.taxNote,
    openHour: 10,
    openMin: 0,
    closeHour: 23,
    closeMin: 0,
    loyaltyMinBill: LOYALTY_PROGRAM.minBillAmount,
    loyaltyPointsDivisor: 20,
    loyaltyRules: LOYALTY_PROGRAM.rules,
  };
}

interface DbSettingsRow {
  id: string;
  name: string;
  tagline: string;
  tax_note: string;
  open_hour: number;
  open_min: number;
  close_hour: number;
  close_min: number;
  loyalty_min_bill: number;
  loyalty_points_divisor: number;
  loyalty_rules: string[] | null;
}

interface DbTableRow {
  number: string;
  label: string;
  token: string;
  zone: string;
  seats: number;
  is_active: boolean;
  display_order: number;
}

interface DbCategoryRow {
  id: string;
  name: string;
  source: MenuSource;
  cover_image: string;
  display_order: number;
  is_active: boolean;
}

interface DbMenuItemRow {
  id: string;
  category_id: string;
  source: MenuSource;
  category: string;
  name: string;
  price: number;
  image: string;
  short_desc: string | null;
  spice_level: SpiceLevel | null;
  description: string | null;
  availability_label: string | null;
  time_windows: TimeWindow[] | null;
  addons: MenuAddon[] | null;
  is_veg: boolean;
  is_signature: boolean;
  is_available: boolean;
  display_order: number;
}

export async function fetchRestaurantSettings(): Promise<RestaurantSettings> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('restaurant_settings')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();

    if (!error && data) {
      const row = data as DbSettingsRow;
      return {
        id: row.id,
        name: row.name,
        tagline: row.tagline,
        taxNote: row.tax_note,
        openHour: row.open_hour,
        openMin: row.open_min,
        closeHour: row.close_hour,
        closeMin: row.close_min,
        loyaltyMinBill: row.loyalty_min_bill,
        loyaltyPointsDivisor: row.loyalty_points_divisor,
        loyaltyRules: Array.isArray(row.loyalty_rules)
          ? row.loyalty_rules
          : LOYALTY_PROGRAM.rules,
      };
    }
  }
  return getDefaultSettings();
}

export async function fetchTables(): Promise<TableInfo[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('restaurant_tables')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true });

    if (!error && data && data.length > 0) {
      return (data as DbTableRow[]).map((row) => ({
        number: row.number,
        label: row.label,
        token: row.token,
        zone: row.zone,
        seats: row.seats,
        isActive: row.is_active,
      }));
    }
  }
  return TABLES;
}

export interface MenuCatalogPayload {
  categories: MenuCategoryRecord[];
  items: MenuItem[];
}

function buildFallbackCategories(): MenuCategoryRecord[] {
  const seen = new Map<string, MenuCategoryRecord>();
  MENU_ITEMS.forEach((item) => {
    if (!seen.has(item.category)) {
      seen.set(item.category, {
        id: `cat-${seen.size + 1}`,
        name: item.category,
        source: item.source,
        coverImage: withDishImageVersion(item.image),
        displayOrder: seen.size + 1,
        isActive: true,
      });
    }
  });
  return Array.from(seen.values());
}

export async function fetchMenuCatalog(): Promise<MenuCatalogPayload> {
  if (isSupabaseConfigured && supabase) {
    const [catRes, itemRes] = await Promise.all([
      supabase
        .from('menu_categories')
        .select('*')
        .eq('is_active', true)
        .order('display_order', { ascending: true }),
      supabase
        .from('menu_items')
        .select('*')
        .order('display_order', { ascending: true }),
    ]);

    if (!catRes.error && !itemRes.error && catRes.data && itemRes.data) {
      const categories: MenuCategoryRecord[] = (catRes.data as DbCategoryRow[]).map((c) => ({
        id: c.id,
        name: c.name,
        source: c.source,
        coverImage: withDishImageVersion(c.cover_image),
        displayOrder: c.display_order,
        isActive: c.is_active,
      }));

      const items: MenuItem[] = (itemRes.data as DbMenuItemRow[]).map((m) => ({
        id: m.id,
        source: m.source,
        category: m.category,
        name: m.name,
        price: m.price,
        image: withDishImageVersion(m.image),
        shortDesc: m.short_desc ?? undefined,
        spiceLevel: m.spice_level ?? undefined,
        description: m.description ?? undefined,
        availabilityLabel: m.availability_label ?? undefined,
        timeWindows: Array.isArray(m.time_windows) ? m.time_windows : undefined,
        addons: Array.isArray(m.addons) ? m.addons : undefined,
        isVeg: m.is_veg,
        isSignature: m.is_signature,
        isAvailable: m.is_available,
      }));

      return { categories, items };
    }
  }

  return {
    categories: buildFallbackCategories(),
    items: MENU_ITEMS.map((item) => ({
      ...item,
      image: withDishImageVersion(item.image),
      isAvailable: true,
    })),
  };
}

export async function updateMenuItemStock(itemId: string, isAvailable: boolean): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured');
  }
  const { error } = await supabase
    .from('menu_items')
    .update({ is_available: isAvailable, updated_at: new Date().toISOString() })
    .eq('id', itemId);
  if (error) {
    throw new Error(error.message);
  }
  broadcastCatalogUpdate();
}

export async function updateMenuItemPrice(itemId: string, price: number): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured');
  }
  const cleanPrice = Math.max(1, Math.round(price));
  const { error } = await supabase
    .from('menu_items')
    .update({ price: cleanPrice, updated_at: new Date().toISOString() })
    .eq('id', itemId);
  if (error) {
    throw new Error(error.message);
  }
  broadcastCatalogUpdate();
}

export function subscribeToCatalogUpdates(onUpdate: () => void): () => void {
  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CATALOG_CHANNEL);
      channel.onmessage = () => onUpdate();
    }
  } catch {
    channel = null;
  }

  const client = supabase;
  let rtChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  if (isSupabaseConfigured && client) {
    rtChannel = client
      .channel(`id-vadapalani-catalog-${Math.random().toString(36).slice(2, 8)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_items' },
        () => onUpdate()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_categories' },
        () => onUpdate()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'restaurant_tables' },
        () => onUpdate()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'restaurant_settings' },
        () => onUpdate()
      )
      .subscribe();
  }

  return () => {
    channel?.close();
    if (rtChannel && client) {
      client.removeChannel(rtChannel);
    }
  };
}

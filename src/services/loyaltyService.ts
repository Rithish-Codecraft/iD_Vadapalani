import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { LoyaltyMember } from '../types';

interface DbLoyaltyRow {
  phone: string;
  name: string;
  points: number;
  visits_count: number;
  total_spend: number;
  updated_at?: string | null;
}

export async function fetchLoyaltyMembers(): Promise<LoyaltyMember[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('loyalty_members')
      .select('phone, name, points, visits_count, total_spend, updated_at')
      .order('total_spend', { ascending: false });

    if (!error && data) {
      return (data as DbLoyaltyRow[]).map((row) => ({
        phone: row.phone,
        name: row.name,
        points: row.points,
        visitsCount: row.visits_count,
        totalSpend: row.total_spend,
        updatedAt: row.updated_at ?? undefined,
      }));
    }
  }
  return [];
}

export function subscribeToLoyaltyUpdates(onUpdate: () => void): () => void {
  const client = supabase;
  if (!isSupabaseConfigured || !client) {
    return () => {};
  }

  const rtChannel = client
    .channel(`id-vadapalani-loyalty-${Math.random().toString(36).slice(2, 8)}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'loyalty_members' },
      () => onUpdate()
    )
    .subscribe();

  return () => {
    client.removeChannel(rtChannel);
  };
}

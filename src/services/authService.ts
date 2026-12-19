import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { StaffProfile, StaffRole } from '../types';

interface DbStaffProfileRow {
  user_id: string;
  email: string;
  full_name: string;
  role: StaffRole;
}

function mapProfile(row: DbStaffProfileRow): StaffProfile {
  return {
    userId: row.user_id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
  };
}

export async function getCurrentStaffProfile(): Promise<StaffProfile | null> {
  if (!isSupabaseConfigured || !supabase) {
    return null;
  }

  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  if (sessionErr || !sessionData.session?.user) {
    return null;
  }

  const userId = sessionData.session.user.id;
  const { data, error } = await supabase
    .from('staff_profiles')
    .select('user_id, email, full_name, role')
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return mapProfile(data as DbStaffProfileRow);
}

export async function signInStaff(email: string, password: string): Promise<StaffProfile> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Authentication service is not configured.');
  }

  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    throw new Error('Please enter both email and password.');
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });

  if (error || !data.user) {
    throw new Error(error?.message || 'Invalid email or password.');
  }

  const { data: profileRow, error: profileErr } = await supabase
    .from('staff_profiles')
    .select('user_id, email, full_name, role')
    .eq('user_id', data.user.id)
    .maybeSingle();

  if (profileErr || !profileRow) {
    await supabase.auth.signOut();
    throw new Error('This account is not authorized for staff portal access.');
  }

  return mapProfile(profileRow as DbStaffProfileRow);
}

export async function signOutStaff(): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  await supabase.auth.signOut();
}

export function onStaffAuthStateChange(onChange: () => void): () => void {
  if (!isSupabaseConfigured || !supabase) {
    return () => {};
  }
  const { data } = supabase.auth.onAuthStateChange(() => {
    onChange();
  });
  return () => {
    data.subscription.unsubscribe();
  };
}

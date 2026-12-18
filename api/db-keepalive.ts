import { createClient } from '@supabase/supabase-js';
import { handleSchedule } from '@vercel/schedules';

export const POST = handleSchedule(async (metadata) => {
  const url = process.env.VITE_SUPABASE_URL?.trim();
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !key) {
    throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY');
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase
    .from('restaurant_settings')
    .select('id, updated_at')
    .eq('id', 'default')
    .maybeSingle();

  if (error) {
    throw new Error(`Supabase keepalive failed: ${error.message}`);
  }

  console.log(
    `[supabase-keepalive] ok execution=${metadata.executionId} scheduledAt=${metadata.scheduledAt.toISOString()} settingsId=${data?.id ?? 'none'}`
  );
});

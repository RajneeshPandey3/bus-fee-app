import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://rigskxvufvicmfehxffv.supabase.co';
const supabaseAnonKey = 'sb_publishable_ltRg8j-kLMo6fAkw6DgU0Q_KRVVgCH4';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

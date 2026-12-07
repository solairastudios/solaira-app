import { createClient } from '@supabase/supabase-js'

// Chave publicável: feita para ficar no navegador. A segurança está nas regras (RLS) do banco.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://yafqdycskhqwtisdpvna.supabase.co'
const key = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_YJxsasfOUz1pulDzu4rw-Q_iLL3xaKL'

export const supabase = createClient(url, key)

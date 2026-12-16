import { createClient } from '@supabase/supabase-js'

// Chave publicável: feita para ficar no navegador. A segurança está nas regras (RLS) do banco.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://yafqdycskhqwtisdpvna.supabase.co'
const key = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_YJxsasfOUz1pulDzu4rw-Q_iLL3xaKL'

// "Ver como": enquanto o admin simula outra pessoa, nada é gravado no banco.
export const simulacao = { ativa: false }
const RPC_LEITURA = ['agenda_ocupacao', 'buscar', 'pessoas_portal', 'minhas_sessoes']
function fetchSeguro(input, opts = {}) {
  const u = typeof input === 'string' ? input : input.url
  const metodo = (opts.method || 'GET').toUpperCase()
  const escreve = metodo !== 'GET' && metodo !== 'HEAD' && (u.includes('/rest/v1/') || u.includes('/storage/v1/'))
  const leituraRpc = RPC_LEITURA.some((r) => u.includes('/rest/v1/rpc/' + r))
  if (simulacao.ativa && escreve && !leituraRpc) {
    return Promise.resolve(new Response(JSON.stringify({ message: 'Modo "ver como": é só uma simulação, nada foi salvo.', code: 'SIMULACAO' }), { status: 403, headers: { 'Content-Type': 'application/json' } }))
  }
  return fetch(input, opts)
}

export const supabase = createClient(url, key, { global: { fetch: fetchSeguro } })

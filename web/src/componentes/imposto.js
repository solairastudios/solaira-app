import { supabase } from '../supabase'
import { useDados } from '../dados'

// Alíquota (%) cadastrada em Fornecedores e despesas → Resultado por evento
export function useAliquota() {
  const cfg = useDados(() => supabase.from('configuracoes').select('valor').eq('chave', 'imposto_percentual').maybeSingle(), ['configuracoes']).dados
  return Number(cfg?.valor?.valor || 0)
}

// Repasse a fornecedor: o imposto é cobrado "por dentro"
// cobrar = valor ÷ (1 − alíquota)  →  imposto = cobrar − valor
export function repasse(valor, aliquota) {
  const v = Number(valor) || 0, a = (Number(aliquota) || 0) / 100
  if (!v || a <= 0 || a >= 1) return { cobrar: v, imposto: 0 }
  const cobrar = Math.round((v / (1 - a)) * 100) / 100
  return { cobrar, imposto: Math.round((cobrar - v) * 100) / 100 }
}

// quanto um pagamento consome do dinheiro recebido (valor + imposto do repasse)
export const custoTotal = (p) => Number(p.valor || 0) + Number(p.imposto_repasse || 0)

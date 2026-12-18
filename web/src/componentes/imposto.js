import { supabase } from '../supabase'
import { useDados } from '../dados'

// Alíquota (%) cadastrada em Fornecedores e despesas → Resultado por evento
export function useAliquota() {
  const cfg = useDados(() => supabase.from('configuracoes').select('valor').eq('chave', 'imposto_percentual').maybeSingle(), ['configuracoes']).dados
  return Number(cfg?.valor?.valor || 0)
}

// Repasse a fornecedor: o imposto é somado por cima do valor
// cobrar = valor × (1 + alíquota)  →  imposto = valor × alíquota
export function repasse(valor, aliquota) {
  const v = Number(valor) || 0, a = (Number(aliquota) || 0) / 100
  if (!v || a <= 0) return { cobrar: v, imposto: 0 }
  const imposto = Math.round(v * a * 100) / 100
  return { cobrar: Math.round((v + imposto) * 100) / 100, imposto }
}

// quanto um pagamento consome do dinheiro recebido (valor + imposto do repasse)
export const custoTotal = (p) => Number(p.valor || 0) + Number(p.imposto_repasse || 0)

// Lê a linha digitável (47 ou 48 dígitos) ou o código de barras (44) de boleto/conta de consumo
// e tira valor e vencimento quando o próprio código traz.
const dia = (d) => d.toISOString().slice(0, 10)

function vencimentoDoFator(fator) {
  if (!fator) return null
  const hoje = Date.now()
  const a = new Date(Date.UTC(1997, 9, 7) + fator * 86400000)
  const b = fator >= 1000 ? new Date(Date.UTC(2025, 1, 22) + (fator - 1000) * 86400000) : null // o fator recomeçou em 22/02/2025
  const cands = [a, b].filter(Boolean)
  return dia(cands.sort((x, y) => Math.abs(x - hoje) - Math.abs(y - hoje))[0])
}

export function lerCodigo(bruto) {
  let s = String(bruto || '').replace(/\D/g, '')
  if (!s) return null
  if (s.length === 48) s = [0, 12, 24, 36].map((i) => s.slice(i, i + 11)).join('') // conta de consumo: tira os dígitos verificadores
  if (s.length === 44 && s[0] === '8') {
    // conta de consumo (luz, água, telefone…): o valor vem nos dígitos 5 a 15 quando o código indica valor em reais
    const real = s[2] === '6' || s[2] === '7'
    return { tipo: 'consumo', codigo: s, valor: real ? Number(s.slice(4, 15)) / 100 : null, vencimento: null }
  }
  if (s.length === 47) return { tipo: 'boleto', codigo: s, valor: Number(s.slice(37, 47)) / 100 || null, vencimento: vencimentoDoFator(Number(s.slice(33, 37))) }
  if (s.length === 44) return { tipo: 'boleto', codigo: s, valor: Number(s.slice(9, 19)) / 100 || null, vencimento: vencimentoDoFator(Number(s.slice(5, 9))) }
  return null
}

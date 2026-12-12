import { repasse } from './imposto'

const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export default function Repasse({ ligado, onMudar, valor, aliquota }) {
  const r = repasse(valor, aliquota)
  return <div className="repasse">
    <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}><input type="checkbox" checked={ligado} onChange={(e) => onMudar(e.target.checked)} style={{ width: 18, height: 18, minHeight: 0, marginTop: 2 }} />
      <span><b>É repasse para fornecedor</b> · somar o imposto por dentro<div className="sub">Para serviço seu (ex.: consultoria de áudio) deixe desmarcado: o imposto fica com você.</div></span></label>
    {ligado && (aliquota > 0
      ? <div className="repasse-conta">Paga ao fornecedor <b>{brl(valor)}</b> · imposto ({String(aliquota).replace('.', ',')}%) <b>{brl(r.imposto)}</b> · <span>cobrar na nota <b>{brl(r.cobrar)}</b></span><div className="sub">{brl(valor)} ÷ (1 − {String(aliquota).replace('.', ',')}%) = {brl(r.cobrar)}</div></div>
      : <div className="pill p-amb" style={{ whiteSpace: 'normal', padding: 8 }}>Cadastre a alíquota em Fornecedores e despesas → Resultado por evento para o app calcular o imposto.</div>)}
  </div>
}

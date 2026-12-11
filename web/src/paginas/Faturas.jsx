import { useRef, useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { dataCurta, MESES } from '../util'
import { brl } from './Fornecedores'

// Fatura da locação interna de equipamentos usada pelos parceiros (só gestão)
export default function Faturas() {
  const hoje = new Date()
  const [mes, setMes] = useState(new Date(hoje.getFullYear(), hoje.getMonth(), 1))
  const ini = mes.toISOString().slice(0, 10), fim = new Date(mes.getFullYear(), mes.getMonth() + 1, 1).toISOString().slice(0, 10)
  const linhas = useDados(() => supabase.from('locacoes').select('*, parceiro:parceiro_id(nome,empresa,empresa_cnpj,empresa_endereco), jobs(titulo,inicio,status)').gte('dia', ini).lt('dia', fim).order('dia'), ['locacoes'], [ini]).dados || []
  const porParceiro = Object.values(linhas.reduce((g, l) => { (g[l.parceiro_id] ||= { id: l.parceiro_id, nome: l.parceiro?.empresa || l.parceiro?.nome || '—', pessoa: l.parceiro?.nome, cnpj: l.parceiro?.empresa_cnpj, endereco: l.parceiro?.empresa_endereco, itens: [] }).itens.push(l); return g }, {}))
  const nomeMes = `${MESES[mes.getMonth()]} de ${mes.getFullYear()}`
  return (
    <>
      <div className="topo">
        <div><div className="sub">Taxa de utilização de equipamentos pelos parceiros</div><h1>Faturas · {nomeMes}</h1></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn sec" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))} aria-label="Mês anterior">‹</button>
          <button className="btn sec" onClick={() => setMes(new Date(hoje.getFullYear(), hoje.getMonth(), 1))}>Este mês</button>
          <button className="btn sec" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))} aria-label="Próximo mês">›</button>
        </div>
      </div>
      {!porParceiro.length && <div className="card vazio">Nenhuma taxa de parceiro em {nomeMes}. Quando um parceiro agenda usando equipamento de locação interna, a cobrança aparece aqui sozinha.</div>}
      {porParceiro.map((p) => <FaturaParceiro key={p.id} p={p} nomeMes={nomeMes} />)}
      <TaxaLocacao />
      <div className="sub">Cada agendamento de parceiro que usa equipamentos da Solaira gera uma cobrança única, não importa quantos itens. Quais equipamentos entram na taxa: Equipamentos → Editar → "Para parceiros".</div>
    </>
  )
}

function FaturaParceiro({ p, nomeMes }) {
  const folha = useRef()
  const [gerando, setGerando] = useState(false)
  const porEvento = Object.values(p.itens.reduce((g, l) => { (g[l.job_id] ||= { job: l.jobs, dia: l.dia, itens: [] }).itens.push(l); return g }, {}))
  const total = p.itens.reduce((s, l) => s + Number(l.valor || 0), 0)
  const aberto = p.itens.filter((l) => !l.pago_em)
  const semPreco = p.itens.filter((l) => l.valor == null).length
  async function pagarTudo() {
    const obs = prompt(`Marcar ${aberto.length} item(ns) de ${p.nome} como pagos. Forma de pagamento / observação:`, 'Pix')
    if (obs === null) return
    await supabase.from('locacoes').update({ pago_em: new Date().toISOString(), pago_obs: obs || null }).in('id', aberto.map((l) => l.id))
  }
  async function valor(l) {
    const v = prompt(`Valor da taxa de ${l.jobs?.titulo || 'utilização'} em ${dataCurta(l.dia + 'T12:00')}:`, l.valor ?? '')
    if (v === null) return
    await supabase.from('locacoes').update({ valor: v === '' ? null : Number(String(v).replace(/\./g, '').replace(',', '.')) }).eq('id', l.id)
  }
  async function pdf() {
    setGerando(true)
    const html2pdf = (await import('html2pdf.js')).default
    await html2pdf().set({ margin: 12, filename: `Fatura-${p.nome}-${nomeMes}.pdf`.replace(/[^\w.-]+/g, '-'), html2canvas: { scale: 2, backgroundColor: '#ffffff' }, jsPDF: { unit: 'mm', format: 'a4' } }).from(folha.current).save()
    setGerando(false)
  }
  const td = { padding: '6px 8px', borderBottom: '1px solid #ddd', fontSize: 12.5 }
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, flex: 1 }}>{p.nome}{(p.cnpj || (p.pessoa && p.pessoa !== p.nome)) && <div className="sub" style={{ fontWeight: 500 }}>{[p.cnpj && 'CNPJ ' + p.cnpj, p.pessoa !== p.nome && p.pessoa].filter(Boolean).join(' · ')}</div>}</h2>
        <span className={'pill ' + (aberto.length ? 'p-amb' : 'p-grn')}>{aberto.length ? `${brl(aberto.reduce((s, l) => s + Number(l.valor || 0), 0))} em aberto` : 'Tudo pago'}</span>
        <button className="btn sec peq" onClick={pdf} disabled={gerando}>{gerando ? 'Gerando…' : 'Baixar PDF'}</button>
        {!!aberto.length && <button className="btn peq" onClick={pagarTudo}>Marcar como pago</button>}
      </div>
      <div style={{ overflowX: 'auto' }}>
        <div ref={folha} style={{ background: '#fff', color: '#111', padding: 20, borderRadius: 8, minWidth: 560, fontFamily: 'Inter, Arial, sans-serif' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #111', paddingBottom: 8, marginBottom: 10 }}>
            <div><div style={{ fontSize: 11, letterSpacing: 3 }}>SOLAIRA STUDIOS</div><div style={{ fontSize: 17, fontWeight: 800 }}>Taxa de utilização de equipamentos</div></div>
            <div style={{ fontSize: 11.5, textAlign: 'right' }}>{p.nome}{p.cnpj && <><br />CNPJ {p.cnpj}</>}{p.endereco && <><br />{p.endereco}</>}<br />{nomeMes}</div>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr style={{ background: '#f2f2f2' }}>{['Data', 'Agendamento', 'Equipamento', 'Valor'].map((h) => <th key={h} style={{ ...td, textAlign: h === 'Valor' ? 'right' : 'left' }}>{h}</th>)}</tr></thead>
            <tbody>{porEvento.flatMap((ev) => ev.itens.map((l, k) => <tr key={l.id}>
              <td style={td}>{k === 0 ? dataCurta(l.dia + 'T12:00') : ''}</td>
              <td style={td}>{k === 0 ? ev.job?.titulo : ''}</td>
              <td style={td}>Taxa de equipamentos<div style={{ fontSize: 11, color: '#777' }}>{l.itens}</div>{l.pago_em ? ' ✓' : ''}</td>
              <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap', cursor: 'pointer' }} onClick={() => valor(l)} title="Clique para ajustar o valor">{l.valor == null ? 'a definir' : brl(l.valor)}</td>
            </tr>))}</tbody>
          </table>
          <div style={{ textAlign: 'right', marginTop: 10, fontSize: 14 }}>Total do mês: <b>{brl(total)}</b>{semPreco ? ` + ${semPreco} item(ns) a definir` : ''}</div>
        </div>
      </div>
    </div>
  )
}

function TaxaLocacao() {
  const cfg = (useDados(() => supabase.from('configuracoes').select('valor').eq('chave', 'taxa_locacao_parceiro'), ['configuracoes']).dados || [])[0]
  const atual = cfg?.valor?.valor ?? 150
  const [msg, setMsg] = useState('')
  async function mudar() {
    const v = prompt('Nova taxa única de utilização de equipamentos para parceiros (R$ por agendamento):', String(atual).replace('.', ','))
    if (v == null) return
    const n = Number(String(v).replace(/\./g, '').replace(',', '.'))
    if (!(n >= 0)) { setMsg('Valor inválido.'); return }
    const r = await supabase.from('configuracoes').upsert({ chave: 'taxa_locacao_parceiro', valor: { valor: n } })
    setMsg(r.error ? r.error.message : '✓ Taxa atualizada. Vale para os próximos agendamentos.')
  }
  return (
    <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <div style={{ flex: 1 }}><div className="sub">Taxa única de utilização de equipamentos (por agendamento)</div><b style={{ fontSize: 22 }}>{brl(atual)}</b></div>
      <button className="btn sec peq" onClick={mudar}>Mudar valor</button>
      {msg && <span className="sub">{msg}</span>}
    </div>
  )
}

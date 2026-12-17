import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { dataCurta, MESES } from '../util'
import { useBase } from './Agenda'
import { perfilPor } from '../componentes/FaturaLocacao'
import NovaConta from '../componentes/NovaConta'

const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const TIPOS = { despesa: 'Despesa / conta', receita: 'Recebimento de cliente', pagamento_equipe: 'Pagamento da equipe' }
const CATS = ['Conta de consumo', 'Manutenção', 'Equipamento', 'Materiais', 'Transporte', 'Salário', 'Extra de evento', 'Serviço', 'Outros']

export default function Financeiro() {
  const hoje = new Date()
  const [mes, setMes] = useState(new Date(hoje.getFullYear(), hoje.getMonth(), 1))
  const [aberto, setAberto] = useState(null)
  const [conta, setConta] = useState(null)
  const ini = mes.toISOString().slice(0, 10)
  const fim = new Date(mes.getFullYear(), mes.getMonth() + 1, 1).toISOString().slice(0, 10)
  const lanc = useDados(() => supabase.from('lancamentos').select('*, perfis:perfil_id(nome), clientes(nome)').gte('vencimento', ini).lt('vencimento', fim).order('vencimento'), ['lancamentos'], [ini]).dados || []
  const atrasados = useDados(() => supabase.from('lancamentos').select('id').eq('status', 'a_pagar').lt('vencimento', hoje.toISOString().slice(0, 10)), ['lancamentos']).dados || []

  const soma = (f) => lanc.filter(f).reduce((s, l) => s + Number(l.valor), 0)
  const entradas = soma((l) => l.tipo === 'receita')
  const saidas = soma((l) => l.tipo !== 'receita')
  const aPagar = soma((l) => l.tipo !== 'receita' && l.status === 'a_pagar' && !l.esperada)
  const faltam = lanc.filter((l) => l.esperada)
  const parceiroDeve = lanc.filter((l) => l.tipo === 'despesa' && l.parceiro_pct > 0 && !l.esperada && !l.parceiro_repassado_em).reduce((s, l) => s + Number(l.valor) * l.parceiro_pct / 100, 0)
  async function repassou(l) { await supabase.from('lancamentos').update({ parceiro_repassado_em: l.parceiro_repassado_em ? null : new Date().toISOString().slice(0, 10) }).eq('id', l.id) }

  async function notaEmitida(l) {
    if (l.nota_enviada_em) return supabase.from('lancamentos').update({ nota_enviada_em: null }).eq('id', l.id)
    await supabase.from('lancamentos').update({ nota_enviada_em: new Date().toISOString().slice(0, 10) }).eq('id', l.id)
    await supabase.from('tarefas').update({ status: 'feita', concluida_em: new Date().toISOString() }).eq('origem_id', l.id).eq('categoria', 'fatura').neq('status', 'feita')
    const rafaela = await perfilPor('Rafaela')
    await supabase.from('tarefas').insert({ titulo: `Enviar a nota e cobrar · ${l.descricao.replace('Fatura · ', '')} · ${brl(l.valor)}`, descricao: `${l.clientes?.nome || 'Cliente'}. Vence em ${l.vencimento ? dataCurta(l.vencimento + 'T12:00') : '—'}. Marque "Recebi" no Financeiro quando pagar.`, categoria: 'cobranca', job_id: l.job_id, responsavel_id: rafaela, prazo: new Date().toISOString(), prioridade: 1, origem_id: l.id })
  }
  async function marcar(l) {
    const novo = l.tipo === 'receita' ? (l.status === 'recebido' ? 'a_receber' : 'recebido') : (l.status === 'pago' ? 'a_pagar' : 'pago')
    await supabase.from('lancamentos').update({ status: novo, pago_em: ['pago', 'recebido'].includes(novo) ? new Date().toISOString().slice(0, 10) : null }).eq('id', l.id)
  }

  return (
    <>
      <div className="topo">
        <div><div className="sub">Só gestão vê esta página</div><h1>Financeiro · {MESES[mes.getMonth()]} {mes.getFullYear()}</h1></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn sec" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))} aria-label="Mês anterior">‹</button>
          <button className="btn sec" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))} aria-label="Próximo mês">›</button>
          <button className="btn" onClick={() => setConta({})}>+ Nova conta</button>
          <button className="btn sec" onClick={() => setAberto({ tipo: 'despesa' })}>+ Lançamento</button>
        </div>
      </div>
      {!!atrasados.length && <div className="alerta"><span className="tag">VENCIDO</span><b>{atrasados.length} conta(s) a pagar já vencida(s)</b></div>}
      {!!faltam.length && <div className="alerta" role="status"><span className="tag">CADÊ?</span><b>Falta cadastrar: {faltam.map((l) => l.descricao.replace(/ · \d\d\/\d{4}$/, '')).join(', ')}</b></div>}
      <div className="kpis">
        <div className="card kpi"><span>Entradas do mês</span><b style={{ color: '#0E7A5F' }}>{brl(entradas)}</b></div>
        <div className="card kpi"><span>Saídas do mês</span><b>{brl(saidas)}</b></div>
        <div className="card kpi"><span>Ainda a pagar</span><b style={{ color: aPagar ? '#B54708' : undefined }}>{brl(aPagar)}</b></div>
        {parceiroDeve > 0 && <div className="card kpi"><span>Parceiro deve repassar</span><b style={{ color: '#B54708' }}>{brl(parceiroDeve)}</b></div>}
        <div className="card kpi"><span>Resultado</span><b style={{ color: entradas - saidas < 0 ? '#D92D20' : '#0E7A5F' }}>{brl(entradas - saidas)}</b></div>
      </div>
      <div className="card" style={{ overflowX: 'auto' }}>
        {!lanc.length && <div className="vazio">Nenhum lançamento neste mês.</div>}
        {!!lanc.length && (
          <table className="tabela">
            <thead><tr><th>Vencimento</th><th>Descrição</th><th>Tipo</th><th style={{ textAlign: 'right' }}>Valor</th><th>Status</th><th></th></tr></thead>
            <tbody>{lanc.map((l) => {
              const ok = ['pago', 'recebido'].includes(l.status)
              const vencido = !ok && l.vencimento < hoje.toISOString().slice(0, 10)
              return (
                <tr key={l.id}>
                  <td>{l.vencimento ? dataCurta(l.vencimento + 'T12:00') : '—'}</td>
                  <td><b>{l.descricao}</b><div className="sub">{[l.categoria, l.imovel, l.perfis?.nome, l.clientes?.nome].filter(Boolean).join(' · ')}{l.parceiro_pct > 0 && !l.esperada && <> · <span style={{ color: l.parceiro_repassado_em ? '#0E7A5F' : '#B54708' }}>parceiro {l.parceiro_pct}% = {brl(Number(l.valor) * l.parceiro_pct / 100)} {l.parceiro_repassado_em ? '(repassou)' : '(pendente)'}</span></>}</div></td>
                  <td><span className="pill p-gry">{TIPOS[l.tipo]}</span></td>
                  <td style={{ textAlign: 'right', fontWeight: 700, color: l.tipo === 'receita' ? '#0E7A5F' : undefined }}>{l.tipo === 'receita' ? '+' : '−'} {brl(l.valor)}</td>
                  <td>{l.esperada ? <span className="pill p-amb">Falta cadastrar</span> : <span className={'pill ' + (ok ? 'p-grn' : vencido ? 'p-red' : 'p-amb')}>{ok ? (l.tipo === 'receita' ? 'Recebido' : 'Pago') : vencido ? 'Vencido' : (l.tipo === 'receita' ? 'A receber' : 'A pagar')}</span>}</td>
                  <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                    {l.tipo === 'receita' && l.job_id && <button className="btn sec peq" onClick={() => notaEmitida(l)} title="A Débora emitiu a nota fiscal: a Rafaela recebe a tarefa de enviar e cobrar">{l.nota_enviada_em ? '✓ Nota emitida' : 'Nota emitida?'}</button>}{' '}
                    {l.parceiro_pct > 0 && !l.esperada && <><button className="btn sec peq" onClick={() => repassou(l)}>{l.parceiro_repassado_em ? 'Desfazer repasse' : 'Parceiro repassou'}</button>{' '}</>}
                    {l.esperada ? <button className="btn peq" onClick={() => setConta(l)}>Cadastrar</button> : <button className="btn sec peq" onClick={() => marcar(l)}>{ok ? 'Desfazer' : l.tipo === 'receita' ? 'Recebi' : 'Paguei'}</button>}{' '}
                    <button className="btn sec peq" onClick={() => (l.tipo === 'despesa' ? setConta(l) : setAberto(l))}>Editar</button>
                  </td>
                </tr>
              )
            })}</tbody>
          </table>
        )}
      </div>
      <div className="sub">Dica: mande a foto da conta de luz pro Claude no chat que ele lê e lança aqui pra você.</div>
      {conta && <NovaConta conta={conta.id ? conta : null} onFechar={() => setConta(null)} />}
      {aberto && <Lancamento l={aberto} onFechar={() => setAberto(null)} />}
    </>
  )
}

function Lancamento({ l, onFechar }) {
  const { pessoas, clientes } = useBase()
  const [f, setF] = useState({ tipo: l.tipo || 'despesa', categoria: l.categoria || '', descricao: l.descricao || '', valor: l.valor || '', vencimento: l.vencimento || new Date().toISOString().slice(0, 10), status: l.status || 'a_pagar', codigo_barras: l.codigo_barras || '', perfil_id: l.perfil_id || '', cliente_id: l.cliente_id || '' })
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function salvar(e) {
    e.preventDefault()
    const status = f.tipo === 'receita' ? (['recebido', 'a_receber'].includes(f.status) ? f.status : 'a_receber') : (['pago', 'a_pagar'].includes(f.status) ? f.status : 'a_pagar')
    const dados = { ...f, status, valor: Number(f.valor) || 0, perfil_id: f.perfil_id || null, cliente_id: f.cliente_id || null }
    if (l.id) await supabase.from('lancamentos').update(dados).eq('id', l.id)
    else await supabase.from('lancamentos').insert(dados)
    onFechar()
  }
  async function apagar() {
    if (!confirm('Apagar este lançamento?')) return
    await supabase.from('lancamentos').delete().eq('id', l.id)
    onFechar()
  }
  return (
    <div className="modal-fundo" onClick={onFechar}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
        <h2>{l.id ? 'Editar lançamento' : 'Novo lançamento'}</h2>
        <div className="form">
          <label className="campo">Tipo<select value={f.tipo} onChange={muda('tipo')}>{Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="campo">Categoria<select value={f.categoria} onChange={muda('categoria')}><option value="">—</option>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Descrição<input required value={f.descricao} onChange={muda('descricao')} placeholder="Ex.: Conta de luz dezembro" /></label>
          <label className="campo">Valor (R$)<input required type="number" step="0.01" min="0" value={f.valor} onChange={muda('valor')} /></label>
          <label className="campo">Vencimento<input type="date" value={f.vencimento} onChange={muda('vencimento')} /></label>
          {f.tipo === 'pagamento_equipe' && <label className="campo">Pessoa<select value={f.perfil_id} onChange={muda('perfil_id')}><option value="">—</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>}
          {f.tipo === 'receita' && <label className="campo">Cliente<select value={f.cliente_id} onChange={muda('cliente_id')}><option value="">—</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>}
          {f.tipo === 'despesa' && <label className="campo" style={{ gridColumn: '1 / -1' }}>Código de barras<input value={f.codigo_barras} onChange={muda('codigo_barras')} /></label>}
        </div>
        <div className="acoes">
          {l.id && <button type="button" className="btn sec" onClick={apagar} style={{ marginRight: 'auto', color: '#B42318' }}>Apagar</button>}
          <button type="button" className="btn sec" onClick={onFechar}>Fechar</button><button className="btn">Salvar</button>
        </div>
      </form>
    </div>
  )
}

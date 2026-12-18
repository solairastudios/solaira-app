import { Fragment, useRef, useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { dataCurta } from '../util'
import { BotaoDespesa } from '../componentes/Despesa'
import { useAliquota, repasse, custoTotal } from '../componentes/imposto'
import Repasse from '../componentes/Repasse'

export const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const FUNCOES = ['Brigadista', 'Eletricista', 'Carregador', 'Consultoria de áudio']
const FORMAS = ['Pix', 'Dinheiro', 'Transferência', 'Outro']
const ORIGENS = ['Conta da Solaira', 'Cartão de crédito do estúdio', 'Conta pessoal', 'Verba recebida (abater)']
const NOME_ORIGEM = { 'Conta da Solaira': 'Conta do estúdio', 'Conta pessoal': 'Conta pessoal (reembolsar)', 'Verba recebida (abater)': 'Abater do dinheiro recebido' }
const hojeISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }
const pctImp = (p) => { const a = Number(p.aliquota) > 0 ? Number(p.aliquota) : (Number(p.valor) ? Number(p.imposto_repasse) / Number(p.valor) * 100 : 0); return `${(Math.round(a * 100) / 100).toString().replace('.', ',')}%` }
const dia = (d) => (d ? dataCurta(d + 'T12:00') : '—')
const zap = (n) => 'https://wa.me/' + (n || '').replace(/\D/g, '').replace(/^(?!55)/, '55')

function usarDados() {
  const fornecedores = useDados(() => supabase.from('fornecedores').select('*').order('nome'), ['fornecedores']).dados || []
  const verbas = useDados(() => supabase.from('verbas').select('*, job:job_id(titulo,inicio)').order('recebido_em', { ascending: false }), ['verbas']).dados || []
  const pagamentos = useDados(() => supabase.from('fornecedor_pagamentos').select('*, fornecedor:fornecedor_id(nome,pix,whatsapp), job:job_id(titulo,inicio), pagou:pago_por(nome)').order('pago_em', { ascending: false }).order('criado_em', { ascending: false }).limit(500), ['fornecedor_pagamentos']).dados || []
  const servicos = useDados(() => supabase.from('verba_servicos').select('*').order('data', { ascending: false }), ['verba_servicos']).dados || []
  // dinheiro da verba usado: pagamentos a fornecedores (com imposto) + o nosso próprio serviço abatido
  const usado = (vid) => pagamentos.filter((p) => p.verba_id === vid).reduce((s, p) => s + custoTotal(p), 0) + servicos.filter((x) => x.verba_id === vid).reduce((s, x) => s + Number(x.valor), 0)
  // um pagamento pode valer para vários eventos (job_ids); job_id guarda o primeiro
  const idsDe = (p) => (p.job_ids?.length ? p.job_ids : p.job_id ? [p.job_id] : [])
  const idsEv = [...new Set([...pagamentos.flatMap(idsDe), ...servicos.flatMap((x) => x.job_ids || [])])]
  const jobsTodos = useDados(() => idsEv.length ? supabase.from('jobs').select('id,titulo,inicio').in('id', idsEv) : Promise.resolve({ data: [] }), ['jobs'], [idsEv.join(',')]).dados || []
  const eventosDe = (p) => idsDe(p).map((id) => jobsTodos.find((j) => j.id === id)).filter(Boolean)
  const nomeJob = (id) => jobsTodos.find((j) => j.id === id)?.titulo || 'Evento'
  return { fornecedores, verbas, pagamentos, servicos, usado, eventosDe, idsDe, nomeJob }
}

export default function Fornecedores() {
  const [aba, setAba] = useState('pagamentos')
  const [pag, setPag] = useState(null)
  const [forn, setForn] = useState(null)
  const [verba, setVerba] = useState(null)
  const [serv, setServ] = useState(null)
  const [sel, setSel] = useState({})
  async function excluirMarcados(lista) {
    if (!confirm(`Excluir ${lista.length} item(ns) marcado(s)? Isso não pode ser desfeito e o valor volta para o saldo da verba.`)) return
    for (const i of lista) await supabase.from(i.tipo === 's' ? 'verba_servicos' : 'fornecedor_pagamentos').delete().eq('id', i.obj.id)
    setSel({})
  }
  const [busca, setBusca] = useState('')
  const d = usarDados()
  const { fornecedores, verbas, pagamentos, servicos, usado, eventosDe, nomeJob } = d
  const mesIni = hojeISO().slice(0, 8) + '01'
  const pagoMes = pagamentos.filter((p) => p.status === 'pago' && p.pago_em >= mesIni).reduce((s, p) => s + Number(p.valor), 0)
  const aPagar = pagamentos.filter((p) => p.status === 'a_pagar')
  const pixes = useDados(() => supabase.from('pix_equipe').select('perfil_id,pix'), ['pix_equipe']).dados || []
  const reembolsar = pagamentos.filter((p) => p.origem === 'Conta pessoal' && p.status === 'pago' && !p.reembolsado_em)
  const saldoVerbas = verbas.filter((v) => !v.encerrada).reduce((s, v) => s + Number(v.valor) - usado(v.id), 0)
  const b = busca.trim().toLowerCase()
  const lista = pagamentos.filter((p) => !b || [p.fornecedor?.nome, p.categoria, p.referente, eventosDe(p).map((j) => j.titulo).join(' '), p.funcao].join(' ').toLowerCase().includes(b))

  return (
    <>
      <div className="topo">
        <div><div className="sub">Só gestão vê esta página</div><h1>Fornecedores e despesas</h1></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn sec" onClick={() => setForn({ funcoes: [] })}>+ Fornecedor</button>
          <button className="btn sec" onClick={() => setVerba({})}>+ Dinheiro recebido</button>
          <BotaoDespesa />
          <button className="btn" onClick={() => setPag({})}>+ Pagamento</button>
        </div>
      </div>
      <div className="kpis">
        <div className="card kpi"><span>Pago este mês</span><b>{brl(pagoMes)}</b></div>
        <div className="card kpi"><span>Ainda a pagar</span><b style={{ color: aPagar.length ? '#B54708' : undefined }}>{brl(aPagar.reduce((s, p) => s + Number(p.valor), 0))}</b><span className="sub">{aPagar.length} pagamento(s)</span></div>
        <div className="card kpi"><span>Saldo do dinheiro recebido</span><b style={{ color: saldoVerbas < 0 ? '#D92D20' : '#0E7A5F' }}>{brl(saldoVerbas)}</b></div>
        <div className="card kpi"><span>A reembolsar à equipe</span><b style={{ color: reembolsar.length ? '#B54708' : undefined }}>{brl(reembolsar.reduce((s, p) => s + Number(p.valor), 0))}</b><span className="sub">{reembolsar.length} despesa(s)</span></div>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '4px 0 12px' }}>
        {[['pagamentos', 'Pagamentos e despesas'], ['evento', 'Resultado por evento'], ['verbas', 'Dinheiro recebido'], ['fornecedores', 'Cadastro'], ['relatorio', 'Relatório']].map(([k, n]) => <button key={k} className={'btn peq ' + (aba === k ? '' : 'sec')} onClick={() => setAba(k)}>{n}</button>)}
      </div>

      {aba === 'pagamentos' && !!reembolsar.length && <div className="card" style={{ marginBottom: 10, borderColor: '#F79009' }}>
        <b>Devolver para a equipe</b>
        {Object.entries(reembolsar.reduce((m, p) => { const k = p.pagou?.nome || 'Sem nome'; (m[k] = m[k] || []).push(p); return m }, {})).map(([nome, ps]) => { const pix = pixes.find((x) => x.perfil_id === ps[0].pago_por)?.pix; return <div key={nome} className="linha" style={{ flexWrap: 'wrap' }}>
          <span style={{ flex: 1, minWidth: 200 }}><b>{nome}</b> · {brl(ps.reduce((s, p) => s + Number(p.valor), 0))}<div className="sub">{ps.map((p) => `${dia(p.pago_em)} ${p.referente || p.categoria || ''} (${brl(p.valor)})`).join(' · ')}</div>{pix ? <div className="sub">Pix: <b style={{ color: 'var(--ink)' }}>{pix}</b> <button type="button" className="btn sec peq" onClick={() => navigator.clipboard?.writeText(pix)}>copiar</button></div> : <div className="sub">Sem Pix cadastrado</div>}</span>
          <button className="btn peq" onClick={async () => { if (!confirm(`Marcar ${brl(ps.reduce((s, p) => s + Number(p.valor), 0))} como devolvido para ${nome}?`)) return; await supabase.from('fornecedor_pagamentos').update({ reembolsado_em: new Date().toISOString() }).in('id', ps.map((p) => p.id)) }}>✓ Já devolvi</button>
        </div> })}
      </div>}
      {aba === 'pagamentos' && <div className="card" style={{ overflowX: 'auto' }}>
        <input className="delegar" style={{ width: '100%', marginBottom: 10 }} placeholder="Procurar por fornecedor, evento ou serviço…" value={busca} onChange={(e) => setBusca(e.target.value)} />
        {!lista.length && <div className="vazio">Nenhum pagamento registrado ainda. Toque em "+ Pagamento".</div>}
        {!!lista.length && <table className="tabela">
          <thead><tr><th>Data</th><th>Para quem / tipo</th><th>Referente a</th><th>Como / de onde</th><th style={{ textAlign: 'right' }}>Valor</th><th></th></tr></thead>
          <tbody>{lista.map((p) => <tr key={p.id}>
            <td>{dia(p.pago_em)}{p.quando && <div className="sub">{new Date(p.quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</div>}</td>
            <td>{p.fornecedor ? <b>{p.fornecedor.nome}</b> : <span className="pill p-gry">{p.categoria || 'Despesa'}</span>}{p.fornecedor && (p.funcao || p.categoria) && <div className="sub">{p.funcao || p.categoria}</div>}</td>
            <td>{p.referente || '—'}{eventosDe(p).map((j) => <div key={j.id} className="sub">{j.titulo}</div>)}</td>
            <td><span className="sub">{p.forma} · {p.verba_id ? 'abatido de: ' + (verbas.find((v) => v.id === p.verba_id)?.descricao || verbas.find((v) => v.id === p.verba_id)?.pagador || 'verba') : (NOME_ORIGEM[p.origem] || p.origem) + (p.pagou ? ' · ' + p.pagou.nome.split(' ')[0] : '')}</span>{p.origem === 'Conta pessoal' && <div>{p.reembolsado_em ? <span className="pill p-grn">reembolsado {dataCurta(p.reembolsado_em)}</span> : <span className="pill p-amb">a reembolsar</span>}</div>}</td>
            <td style={{ textAlign: 'right', fontWeight: 700 }}>{brl(p.valor)}{p.repasse && Number(p.imposto_repasse) > 0 && <div className="sub" style={{ fontWeight: 400 }}>{brl(p.valor)} + {pctImp(p)} de imposto ({brl(p.imposto_repasse)}) = <b>{brl(custoTotal(p))}</b></div>}{p.status === 'a_pagar' && <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end', marginTop: 4, flexWrap: 'wrap' }}><span className="pill p-amb">a pagar até {dia(p.pago_em)}</span><button className="btn peq" onClick={() => supabase.from('fornecedor_pagamentos').update({ status: 'pago', pago_em: hojeISO() }).eq('id', p.id)}>✓ Paguei</button></div>}</td>
            <td><button className="btn sec peq" onClick={() => setPag(p)}>Abrir</button></td>
          </tr>)}</tbody>
        </table>}
      </div>}

      {aba === 'fornecedores' && <div className="grade" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
        {!fornecedores.length && <div className="card vazio">Nenhum fornecedor cadastrado.</div>}
        {fornecedores.map((f) => {
          const meus = pagamentos.filter((p) => p.fornecedor_id === f.id && p.status === 'pago')
          return <div key={f.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6, opacity: f.ativo ? 1 : 0.5 }}>
            <b style={{ fontSize: 16 }}>{f.nome}</b>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>{(f.funcoes || []).map((x) => <span key={x} className="pill p-gry">{x}</span>)}</div>
            {f.pix && <div className="sub">Pix: <b style={{ color: 'var(--ink)' }}>{f.pix}</b> <button className="btn sec peq" onClick={() => navigator.clipboard?.writeText(f.pix)}>copiar</button></div>}
            <div className="sub">{meus.length} pagamento(s) · {brl(meus.reduce((s, p) => s + Number(p.valor), 0))}{meus[0] ? ` · último ${dia(meus[0].pago_em)}` : ''}</div>
            <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
              {f.whatsapp && <a className="btn sec peq" href={zap(f.whatsapp)} target="_blank" rel="noreferrer">WhatsApp</a>}
              <button className="btn sec peq" onClick={() => setForn(f)}>Editar</button>
              <button className="btn peq" onClick={() => setPag({ fornecedor_id: f.id, funcao: f.funcoes?.[0] || '' })}>Pagar</button>
            </div>
          </div>
        })}
      </div>}

      {aba === 'verbas' && <div className="grade">
        <div className="sub">Dinheiro que entrou de um contratante (ex.: o teatro) para pagar serviços. Cada pagamento marcado como "abater" desconta do saldo da verba.</div>
        {!verbas.length && <div className="card vazio">Nenhuma verba registrada. Toque em "+ Entrada de verba" quando o teatro pagar.</div>}
        {verbas.map((v) => {
          const u = usado(v.id), saldo = Number(v.valor) - u, pct = Math.min(100, (u / Number(v.valor || 1)) * 100)
          const dela = pagamentos.filter((p) => p.verba_id === v.id)
          const itens = [
            ...dela.map((p) => ({ k: 'p' + p.id, tipo: 'p', obj: p, data: p.pago_em, texto: `${dia(p.pago_em)} · ${p.fornecedor?.nome || p.categoria || 'Despesa'}${p.funcao ? ` (${p.funcao})` : ''} · ${p.referente || eventosDe(p).map((j) => j.titulo).join(', ') || ''}`, valor: Number(p.valor), imposto: Number(p.imposto_repasse || 0), pct: Number(p.imposto_repasse) > 0 ? pctImp(p) + ' de imposto' : '' })),
            ...servicos.filter((x) => x.verba_id === v.id).map((x) => ({ k: 's' + x.id, tipo: 's', obj: x, data: x.data, texto: `${dia(x.data)} · Solaira (nosso serviço) · ${(x.itens || []).map((i) => i.servico).join(', ')}${x.job_ids?.length ? ' · ' + x.job_ids.map((id) => nomeJob(id)).join(', ') : ''}${x.observacao ? ' · ' + x.observacao : ''}`, valor: Number(x.valor), imposto: 0, pct: '' })),
          ].sort((a, b) => String(b.data).localeCompare(String(a.data)))
          const marcados = itens.filter((i) => sel[i.k])
          return <div key={v.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8, opacity: v.encerrada ? 0.6 : 1 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', flexWrap: 'wrap' }}>
              <div style={{ flex: 1 }}><b style={{ fontSize: 16 }}>{v.descricao || v.pagador}</b><div className="sub">{v.pagador} · entrou em {dia(v.recebido_em)}{v.job ? ` · ${v.job.titulo}` : ''}{v.encerrada ? ' · encerrada' : ''}</div></div>
              <div style={{ textAlign: 'right' }}><div className="sub">{v.valor_nota ? `nota ${brl(v.valor_nota)}${Number(v.retido) ? ` · retido ${brl(v.retido)}` : ''} · ` : ''}caiu {brl(v.valor)} · usado {brl(u)}</div><b style={{ fontSize: 18, color: saldo < 0 ? '#D92D20' : saldo === 0 ? undefined : '#0E7A5F' }}>{saldo < 0 ? 'Faltam ' + brl(-saldo) : saldo === 0 ? 'Zerada ✓' : 'Sobra ' + brl(saldo)}</b></div>
            </div>
            <div style={{ height: 6, borderRadius: 4, background: 'var(--soft)' }}><div style={{ width: pct + '%', height: '100%', borderRadius: 4, background: saldo < 0 ? '#D92D20' : '#12B76A' }} /></div>
            {!!itens.length && <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0,1fr) auto auto auto', columnGap: 12, rowGap: 6, alignItems: 'center' }}>
              <input type="checkbox" aria-label="Marcar todos" checked={marcados.length === itens.length} onChange={(e) => setSel((a) => { const n = { ...a }; itens.forEach((i) => { if (e.target.checked) n[i.k] = true; else delete n[i.k] }); return n })} style={{ width: 18, height: 18, minHeight: 0 }} />
              <span className="sub"><b>Pagamentos e serviços</b></span><span className="sub" style={{ textAlign: 'right' }}>Valor</span><span className="sub" style={{ textAlign: 'right' }}>Imposto</span><span className="sub" style={{ textAlign: 'right' }}>Total</span>
              {itens.map((i) => <Fragment key={i.k}>
                <input type="checkbox" aria-label="Marcar" checked={!!sel[i.k]} onChange={(e) => setSel((a) => { const n = { ...a }; if (e.target.checked) n[i.k] = true; else delete n[i.k]; return n })} style={{ width: 18, height: 18, minHeight: 0 }} />
                <span className="sub" style={{ color: 'var(--ink)' }}>{i.texto}{i.pct && <span className="sub"> · {i.pct}</span>}</span>
                <span className="sub" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{brl(i.valor)}</span>
                <span className="sub" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{brl(i.imposto)}</span>
                <b style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{brl(i.valor + i.imposto)}</b>
              </Fragment>)}
            </div>}
            {!!marcados.length && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="sub">{marcados.length} marcado(s)</span>
              <button className="btn peq" disabled={marcados.length !== 1} onClick={() => { const i = marcados[0]; setSel({}); i.tipo === 's' ? setServ(i.obj) : setPag(i.obj) }}>Editar</button>
              <button className="btn sec peq" onClick={() => excluirMarcados(marcados)}>Excluir</button>
              <button className="btn sec peq" onClick={() => setSel({})}>Limpar</button>
            </div>}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button className="btn peq" onClick={() => setPag({ verba_id: v.id, origem: 'Verba recebida (abater)' })}>+ Pagamento desta verba</button>
              <button className="btn sec peq" onClick={() => setServ({ verba_id: v.id })}>+ Serviço nosso</button>
              <button className="btn sec peq" onClick={() => setVerba(v)}>Editar</button>
              <button className="btn sec peq" onClick={() => setAba('relatorio') || sessionStorage.setItem('rel-verba', v.id)}>Relatório</button>
              <button className="btn sec peq" onClick={() => supabase.from('verbas').update({ encerrada: !v.encerrada }).eq('id', v.id)}>{v.encerrada ? 'Reabrir' : 'Encerrar'}</button>
            </div>
          </div>
        })}
      </div>}

      {aba === 'evento' && <PorEvento {...d} />}
      {aba === 'relatorio' && <Relatorio {...d} />}

      {pag && <PagamentoModal p={pag} {...d} onFechar={() => setPag(null)} onNovoFornecedor={() => setForn({ funcoes: [] })} />}
      {forn && <FornecedorModal f={forn} onFechar={() => setForn(null)} />}
      {verba && <VerbaModal v={verba} onFechar={() => setVerba(null)} />}
      {serv && <ServicoModal s={serv} verbas={verbas} usado={usado} nomeJob={nomeJob} onFechar={() => setServ(null)} />}
    </>
  )
}

function Chips({ valor, opcoes, onMudar }) {
  const [nova, setNova] = useState('')
  const todas = [...new Set([...opcoes, ...valor])]
  return <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
    {todas.map((x) => <button type="button" key={x} className={'btn peq ' + (valor.includes(x) ? '' : 'sec')} onClick={() => onMudar(valor.includes(x) ? valor.filter((y) => y !== x) : [...valor, x])}>{x}</button>)}
    <input className="delegar" style={{ width: 130 }} placeholder="+ outra função" value={nova} onChange={(e) => setNova(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && nova.trim()) { e.preventDefault(); onMudar([...valor, nova.trim()]); setNova('') } }} />
  </div>
}

function FornecedorModal({ f: inicial, onFechar }) {
  const [f, setF] = useState({ pessoa_fisica: true, ativo: true, ...inicial })
  const [erro, setErro] = useState('')
  const m = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function salvar(e) {
    e.preventDefault()
    if (!f.nome?.trim()) return setErro('Coloque o nome.')
    const dados = { nome: f.nome.trim(), whatsapp: f.whatsapp || null, pix: f.pix || null, funcoes: f.funcoes || [], pessoa_fisica: f.pessoa_fisica, observacoes: f.observacoes || null, ativo: f.ativo }
    const { error } = f.id ? await supabase.from('fornecedores').update(dados).eq('id', f.id) : await supabase.from('fornecedores').insert(dados)
    if (error) return setErro(error.message)
    onFechar()
  }
  return <div className="modal-fundo" onClick={onFechar}>
    <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
      <h2>{f.id ? 'Editar fornecedor' : 'Novo fornecedor'}</h2>
      <div className="form">
        <label className="campo">Nome<input autoFocus value={f.nome || ''} onChange={m('nome')} /></label>
        <label className="campo">WhatsApp<input inputMode="tel" placeholder="(24) 9…" value={f.whatsapp || ''} onChange={m('whatsapp')} /></label>
        <label className="campo">Chave Pix<input value={f.pix || ''} onChange={m('pix')} /></label>
        <label className="campo">Tipo<select value={f.pessoa_fisica ? 'pf' : 'pj'} onChange={(e) => setF({ ...f, pessoa_fisica: e.target.value === 'pf' })}><option value="pf">Pessoa física</option><option value="pj">Empresa</option></select></label>
      </div>
      <div className="campo" style={{ marginTop: 12 }}>Funções (pode marcar mais de uma)<Chips valor={f.funcoes || []} opcoes={FUNCOES} onMudar={(v) => setF({ ...f, funcoes: v })} /></div>
      <label className="campo" style={{ marginTop: 12 }}>Observações<textarea value={f.observacoes || ''} onChange={m('observacoes')} /></label>
      {f.id && <label className="sub" style={{ display: 'flex', gap: 6, marginTop: 8 }}><input type="checkbox" checked={!f.ativo} onChange={(e) => setF({ ...f, ativo: !e.target.checked })} /> Não trabalha mais com a gente (esconde da lista)</label>}
      {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8, marginTop: 10 }}>{erro}</div>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}><button type="button" className="btn sec" onClick={onFechar}>Cancelar</button><button className="btn">Salvar</button></div>
    </form>
  </div>
}

const num = (x) => Number(String(x ?? '').replace(/\./g, '').replace(',', '.')) || 0
const virgula = (x) => (x == null || x === '' ? '' : String(x).replace('.', ','))

function VerbaModal({ v: inicial, onFechar }) {
  const [v, setV] = useState({ pagador: '', recebido_em: hojeISO(), ...inicial, valor_nota: virgula(inicial.valor_nota ?? inicial.valor), retido: virgula(inicial.retido || '') })
  const desde = new Date(Date.now() - 120 * 86400000).toISOString(), ate = new Date(Date.now() + 60 * 86400000).toISOString()
  const jobs = useDados(() => supabase.from('jobs').select('id,titulo,inicio').neq('status', 'cancelado').neq('tipo', 'pessoal').gte('inicio', desde).lte('inicio', ate).order('inicio', { ascending: false }), ['jobs']).dados || []
  const [erro, setErro] = useState('')
  const m = (k) => (e) => setV({ ...v, [k]: e.target.value })
  async function salvar(e) {
    e.preventDefault()
    const nota = num(v.valor_nota), retido = num(v.retido)
    const valor = nota ? Math.round((nota - retido) * 100) / 100 : num(v.valor)
    if (!v.pagador?.trim() || !valor) return setErro('Preencha quem pagou e o valor da nota.')
    const dados = { pagador: v.pagador.trim(), valor, valor_nota: nota || valor, retido, recebido_em: v.recebido_em, descricao: v.descricao || null, job_id: v.job_id || null }
    const { error } = v.id ? await supabase.from('verbas').update(dados).eq('id', v.id) : await supabase.from('verbas').insert(dados)
    if (error) return setErro(error.message)
    onFechar()
  }
  return <div className="modal-fundo" onClick={onFechar}>
    <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
      <h2>{v.id ? 'Editar dinheiro recebido' : 'Dinheiro recebido'}</h2>
      <div className="sub" style={{ marginBottom: 10 }}>Quem pagou, quando e quanto (ex.: o Teatro Maestro Franklin pagou R$ 8.000). Depois, cada pagamento ou despesa pode ser abatido deste valor, e sai um relatório para quem pagou.</div>
      <div className="form">
        <label className="campo">Quem pagou<input autoFocus value={v.pagador || ''} onChange={m('pagador')} placeholder="Ex.: Teatro Maestro Franklin" /></label>
        <label className="campo">Valor da nota (R$)<input inputMode="decimal" value={v.valor_nota ?? ''} onChange={m('valor_nota')} placeholder="0,00" /></label>
        <label className="campo">Retido pelo pagador (R$)<input inputMode="decimal" value={v.retido ?? ''} onChange={m('retido')} placeholder="0,00 se não reteve" /><span className="sub">Imposto que quem pagou já descontou (ISS, IR…)</span></label>
        <div className="campo">Caiu na conta<b style={{ fontSize: 20 }}>{brl(num(v.valor_nota) - num(v.retido))}</b><span className="sub">é esse valor que fica para abater os pagamentos</span></div>
        <label className="campo">Entrou em<input type="date" value={v.recebido_em || ''} onChange={m('recebido_em')} /></label>
      </div>
      <label className="campo" style={{ marginTop: 12 }}>Evento (opcional)<select value={v.job_id || ''} onChange={m('job_id')}><option value="">— nenhum / vários eventos —</option>{jobs.map((j) => <option key={j.id} value={j.id}>{dia(j.inicio.slice(0, 10))} · {j.titulo}</option>)}</select></label>
      <label className="campo" style={{ marginTop: 12 }}>Para que é este dinheiro<input value={v.descricao || ''} onChange={m('descricao')} placeholder="Ex.: Repasse dezembro · eventos Sesc e espetáculos" /></label>
      {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8, marginTop: 10 }}>{erro}</div>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}><button type="button" className="btn sec" onClick={onFechar}>Cancelar</button><button className="btn">Salvar</button></div>
    </form>
  </div>
}

const SERVICOS_NOSSOS = ['Sonorização', 'Iluminação', 'Projeção', 'Consultoria de áudio', 'Transmissão', 'Gravação / captação', 'Operação técnica']

// Nosso próprio trabalho abatido de uma verba (sem imposto de repasse: o imposto é nosso, com nota nossa)
function ServicoModal({ s: inicial, verbas, usado, nomeJob, onFechar }) {
  const [s, setS] = useState({ data: hojeISO(), observacao: '', ...inicial, job_ids: inicial.job_ids || [], itens: (inicial.itens || []).map((i) => ({ servico: i.servico, valor: String(i.valor ?? '').replace('.', ',') })) })
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const desde = new Date(Date.now() - 240 * 86400000).toISOString(), ate = new Date(Date.now() + 30 * 86400000).toISOString()
  const jobs = useDados(() => supabase.from('jobs').select('id,titulo,inicio').neq('tipo', 'pessoal').gte('inicio', desde).lte('inicio', ate).order('inicio', { ascending: false }), ['jobs']).dados || []
  const verba = verbas.find((v) => v.id === s.verba_id)
  const total = s.itens.reduce((t, i) => t + num(i.valor), 0)
  const tem = (nome) => s.itens.some((i) => i.servico === nome)
  const alterna = (nome) => setS({ ...s, itens: tem(nome) ? s.itens.filter((i) => i.servico !== nome) : [...s.itens, { servico: nome, valor: '' }] })
  const valorDe = (nome, v) => setS({ ...s, itens: s.itens.map((i) => (i.servico === nome ? { ...i, valor: v } : i)) })
  const [outro, setOutro] = useState('')
  const saldo = verba ? Number(verba.valor) - usado(verba.id) + (inicial.id ? Number(inicial.valor || 0) : 0) : 0
  async function salvar(e) {
    e.preventDefault(); setErro('')
    if (!s.itens.length) return setErro('Marque pelo menos um serviço.')
    if (!total) return setErro('Informe o valor de cada serviço.')
    setSalvando(true)
    const dados = { verba_id: s.verba_id, data: s.data, job_ids: s.job_ids, itens: s.itens.map((i) => ({ servico: i.servico, valor: num(i.valor) })), valor: total, observacao: s.observacao?.trim() || null }
    const { error } = s.id ? await supabase.from('verba_servicos').update(dados).eq('id', s.id) : await supabase.from('verba_servicos').insert(dados)
    setSalvando(false)
    if (error) return setErro(error.message)
    onFechar()
  }
  async function apagar() {
    if (!confirm('Apagar este serviço? O valor volta para o saldo da verba.')) return
    await supabase.from('verba_servicos').delete().eq('id', s.id); onFechar()
  }
  return <div className="modal-fundo" onClick={onFechar}>
    <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
      <h2>{s.id ? 'Serviço nosso' : 'Abater serviço nosso'}</h2>
      <div className="sub" style={{ marginBottom: 8 }}>Verba: <b style={{ color: 'var(--ink)' }}>{verba?.descricao || verba?.pagador}</b> · saldo {brl(saldo)}. É o nosso trabalho no evento: desconta da verba, não é gasto e não leva imposto de repasse.</div>
      <div className="campo">O que fizemos
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
          {[...SERVICOS_NOSSOS, ...s.itens.map((i) => i.servico).filter((n) => !SERVICOS_NOSSOS.includes(n))].map((n) => <button type="button" key={n} className={tem(n) ? 'btn peq' : 'btn sec peq'} onClick={() => alterna(n)}>{tem(n) ? '✓ ' : ''}{n}</button>)}
        </div>
        <div style={{ display: 'flex', gap: 6, marginTop: 6 }}><input value={outro} onChange={(e) => setOutro(e.target.value)} placeholder="Outro serviço…" /><button type="button" className="btn sec peq" onClick={() => { const n = outro.trim(); if (n && !tem(n)) setS({ ...s, itens: [...s.itens, { servico: n, valor: '' }] }); setOutro('') }}>Adicionar</button></div>
      </div>
      {!!s.itens.length && <div className="form" style={{ marginTop: 8 }}>
        {s.itens.map((i) => <label key={i.servico} className="campo">{i.servico} (R$)<input inputMode="decimal" value={i.valor} onChange={(e) => valorDe(i.servico, e.target.value)} placeholder="0,00" /></label>)}
      </div>}
      <div style={{ marginTop: 8, fontWeight: 700 }}>Total do nosso serviço: {brl(total)}</div>
      <div className="form" style={{ marginTop: 10 }}>
        <label className="campo">Data<input type="date" value={s.data} onChange={(e) => setS({ ...s, data: e.target.value })} /></label>
        <div className="campo">Evento(s)
          {!!s.job_ids.length && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '4px 0' }}>{s.job_ids.map((id) => <span key={id} className="pill p-gry" style={{ whiteSpace: 'normal' }}>{jobs.find((j) => j.id === id)?.titulo || nomeJob(id)} <button type="button" aria-label="Tirar este evento" onClick={() => setS({ ...s, job_ids: s.job_ids.filter((x) => x !== id) })} style={{ all: 'unset', cursor: 'pointer', marginLeft: 4 }}>×</button></span>)}</div>}
          <select value="" onChange={(e) => e.target.value && setS({ ...s, job_ids: [...s.job_ids, e.target.value] })}><option value="">{s.job_ids.length ? '+ juntar outro evento…' : '— escolha o evento —'}</option>{jobs.filter((j) => !s.job_ids.includes(j.id)).map((j) => <option key={j.id} value={j.id}>{dia(j.inicio.slice(0, 10))} · {j.titulo}</option>)}</select>
        </div>
      </div>
      <label className="campo" style={{ marginTop: 10 }}>Observação<input value={s.observacao || ''} onChange={(e) => setS({ ...s, observacao: e.target.value })} placeholder="Ex.: pacote completo do espetáculo" /></label>
      {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8, marginTop: 10 }}>{erro}</div>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14, flexWrap: 'wrap' }}>
        {s.id && <button type="button" className="btn sec" style={{ marginRight: 'auto' }} onClick={apagar}>Apagar</button>}
        <button type="button" className="btn sec" onClick={onFechar}>Cancelar</button>
        <button className="btn" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </form>
  </div>
}

function PagamentoModal({ p: inicial, fornecedores, verbas, usado, eventosDe, idsDe, onFechar, onNovoFornecedor }) {
  const { perfil } = useSessao()
  const aliq = useAliquota()
  const [p, setP] = useState({ pago_em: hojeISO(), forma: 'Pix', origem: inicial.verba_id ? 'Verba recebida (abater)' : 'Conta da Solaira', status: 'pago', repasse: inicial.id ? !!inicial.repasse : !!inicial.fornecedor_id || !inicial.categoria, ...inicial, job_ids: inicial.id ? idsDe(inicial) : (inicial.job_id ? [inicial.job_id] : []), valor: inicial.valor != null ? String(inicial.valor).replace('.', ',') : '' })
  const [arq, setArq] = useState(null)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const arqRef = useRef()
  const desde = new Date(Date.now() - 240 * 86400000).toISOString(), ate = new Date(Date.now() + 30 * 86400000).toISOString()
  const jobs = useDados(() => supabase.from('jobs').select('id,titulo,inicio').neq('tipo', 'pessoal').gte('inicio', desde).lte('inicio', ate).order('inicio', { ascending: false }), ['jobs']).dados || []
  const pessoas = useDados(() => supabase.from('perfis').select('id,nome').eq('ativo', true).in('papel', ['admin', 'financeiro', 'equipe']).order('nome'), ['perfis']).dados || []
  const forn = fornecedores.find((f) => f.id === p.fornecedor_id)
  const abertas = verbas.filter((v) => !v.encerrada || v.id === p.verba_id)
  const m = (k) => (e) => setP({ ...p, [k]: e.target.value })
  async function salvar(e) {
    e.preventDefault()
    const valor = Number(String(p.valor).replace(/\./g, '').replace(',', '.'))
    if ((!p.fornecedor_id && !p.categoria) || !valor) return setErro('Escolha o fornecedor e coloque o valor.')
    if (p.origem === 'Verba recebida (abater)' && !p.verba_id) return setErro('Escolha de qual verba vai abater.')
    if (!p.referente?.trim() && !(p.job_ids || []).length) return setErro('Diga a que se refere (o serviço ou o evento).')
    setSalvando(true)
    let comprovante = p.comprovante || null
    if (arq) {
      comprovante = `fornecedores/${Date.now()}-${arq.name.replace(/[^\w.-]/g, '_')}`
      const { error } = await supabase.storage.from('anexos').upload(comprovante, arq)
      if (error) { setSalvando(false); return setErro('Não consegui subir o comprovante: ' + error.message) }
    }
    if (p.origem === 'Conta pessoal' && !p.pago_por) { setSalvando(false); return setErro('Diga quem pagou do próprio bolso.') }
    const aUsar = p.id && Number(p.aliquota) > 0 ? Number(p.aliquota) : aliq // pagamento antigo salvo sem alíquota usa a de hoje
    const rp = p.repasse ? repasse(valor, aUsar) : { imposto: 0 }
    const dados = { repasse: !!p.repasse, aliquota: p.repasse ? aUsar : null, imposto_repasse: rp.imposto, pago_por: p.origem === 'Conta pessoal' ? p.pago_por : null, fornecedor_id: p.fornecedor_id || null, valor, pago_em: p.pago_em, forma: p.forma, origem: p.origem, verba_id: p.origem === 'Verba recebida (abater)' ? p.verba_id : null, job_id: (p.job_ids || [])[0] || null, job_ids: p.job_ids || [], referente: p.referente?.trim() || null, funcao: p.funcao || null, status: p.status, comprovante }
    const { error } = p.id ? await supabase.from('fornecedor_pagamentos').update(dados).eq('id', p.id) : await supabase.from('fornecedor_pagamentos').insert({ ...dados, criado_por: perfil?.id })
    setSalvando(false)
    if (error) return setErro(error.message)
    onFechar()
  }
  async function verComprovante() {
    const { data } = await supabase.storage.from('anexos').createSignedUrl(p.comprovante, 3600)
    if (data?.signedUrl) window.open(data.signedUrl, '_blank')
  }
  async function apagar() {
    if (!confirm('Apagar este pagamento? Isso não pode ser desfeito.')) return
    await supabase.from('fornecedor_pagamentos').delete().eq('id', p.id); onFechar()
  }
  const saldoVerba = (v) => Number(v.valor) - usado(v.id) + (inicial.verba_id === v.id ? custoTotal(inicial) : 0)
  return <div className="modal-fundo" onClick={onFechar}>
    <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
      <h2>{p.id ? (p.fornecedor_id ? 'Pagamento' : `Despesa · ${p.categoria || ''}`) : 'Registrar pagamento'}</h2>
      <div className="form">
        <label className="campo">Fornecedor
          <select value={p.fornecedor_id || ''} onChange={(e) => { if (e.target.value === '+') return onNovoFornecedor(); const f = fornecedores.find((x) => x.id === e.target.value); setP({ ...p, fornecedor_id: e.target.value, funcao: f?.funcoes?.[0] || '' }) }}>
            <option value="">— escolha —</option>
            {fornecedores.filter((f) => f.ativo || f.id === p.fornecedor_id).map((f) => <option key={f.id} value={f.id}>{f.nome}{f.funcoes?.length ? ' · ' + f.funcoes.join(', ') : ''}</option>)}
            <option value="+">+ cadastrar novo fornecedor…</option>
          </select>
        </label>
        <label className="campo">Função neste serviço
          <select value={p.funcao || ''} onChange={m('funcao')}><option value="">—</option>{[...new Set([...(forn?.funcoes || []), ...FUNCOES])].map((x) => <option key={x}>{x}</option>)}</select>
        </label>
        <label className="campo">Valor (R$)<input inputMode="decimal" value={p.valor} onChange={m('valor')} placeholder="0,00" /></label>
        <label className="campo">Situação<select value={p.status} onChange={m('status')}><option value="pago">Já pago</option><option value="a_pagar">Ainda vou pagar</option></select></label>
        <label className="campo">{p.status === 'pago' ? 'Pago em' : 'Pagar até'}<input type="date" value={p.pago_em} onChange={m('pago_em')} /></label>
        <label className="campo">Forma<select value={p.forma} onChange={m('forma')}>{FORMAS.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="campo">De onde saiu o dinheiro<select value={p.origem} onChange={m('origem')}>{[...new Set([...ORIGENS, p.origem])].map((x) => <option key={x} value={x}>{NOME_ORIGEM[x] || x}</option>)}</select></label>
        {p.origem === 'Conta pessoal' && <label className="campo">Quem pagou (o Pix dela aparece no reembolso)<select value={p.pago_por || ''} onChange={m('pago_por')}><option value="">— escolha —</option>{pessoas.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>}
        {p.origem === 'Verba recebida (abater)' && <label className="campo">Abater de qual verba
          <select value={p.verba_id || ''} onChange={m('verba_id')}><option value="">— escolha —</option>{abertas.map((v) => <option key={v.id} value={v.id}>{v.descricao || v.pagador} · {dia(v.recebido_em)} · saldo {brl(saldoVerba(v))}</option>)}</select>
          {!abertas.length && <span className="sub">Nenhuma verba aberta. Registre a entrada em "+ Entrada de verba".</span>}
        </label>}
        <div className="campo" style={{ gridColumn: '1 / -1' }}>Evento(s) deste pagamento{(p.job_ids || []).length > 1 ? ` · ${p.job_ids.length} eventos (o valor é dividido entre eles no resultado)` : ''}
          {!!(p.job_ids || []).length && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '4px 0' }}>{p.job_ids.map((id) => <span key={id} className="pill p-gry" style={{ whiteSpace: 'normal' }}>{jobs.find((j) => j.id === id)?.titulo || eventosDe(inicial).find((j) => j.id === id)?.titulo || 'Evento'} <button type="button" aria-label="Tirar este evento" onClick={() => setP({ ...p, job_ids: p.job_ids.filter((x) => x !== id) })} style={{ all: 'unset', cursor: 'pointer', marginLeft: 4, fontWeight: 700 }}>×</button></span>)}</div>}
          <select value="" onChange={(e) => e.target.value && setP({ ...p, job_ids: [...(p.job_ids || []), e.target.value] })}><option value="">{(p.job_ids || []).length ? '+ juntar outro evento…' : '— escolha o evento —'}</option>{jobs.filter((j) => !(p.job_ids || []).includes(j.id)).map((j) => <option key={j.id} value={j.id}>{dia(j.inicio.slice(0, 10))} · {j.titulo}</option>)}</select>
        </div>
      </div>
      <Repasse ligado={!!p.repasse} onMudar={(x) => setP({ ...p, repasse: x })} valor={num(p.valor)} aliquota={p.id && Number(p.aliquota) > 0 ? Number(p.aliquota) : aliq} />
      <label className="campo" style={{ marginTop: 12 }}>Referente a<input value={p.referente || ''} onChange={m('referente')} placeholder="Ex.: Carregadores · montagem e desmontagem do espetáculo da Liciana" /></label>
      {forn?.pix && p.status === 'a_pagar' && <div className="sub" style={{ marginTop: 8 }}>Pix de {forn.nome.split(' ')[0]}: <b style={{ color: 'var(--ink)' }}>{forn.pix}</b> <button type="button" className="btn sec peq" onClick={() => navigator.clipboard?.writeText(forn.pix)}>copiar</button></div>}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10, flexWrap: 'wrap' }}>
        <input ref={arqRef} type="file" accept="image/*,application/pdf" hidden onChange={(e) => setArq(e.target.files?.[0] || null)} />
        <button type="button" className="btn sec peq" onClick={() => arqRef.current?.click()}>{arq ? arq.name : p.comprovante ? 'Trocar comprovante' : 'Anexar comprovante'}</button>
        {p.comprovante && !arq && <button type="button" className="btn sec peq" onClick={verComprovante}>Ver comprovante</button>}
      </div>
      {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8, marginTop: 10 }}>{erro}</div>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14, flexWrap: 'wrap' }}>
        {p.id && <button type="button" className="btn sec" style={{ marginRight: 'auto' }} onClick={apagar}>Apagar</button>}
        <button type="button" className="btn sec" onClick={onFechar}>Cancelar</button>
        <button className="btn" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </form>
  </div>
}

function Relatorio({ verbas, pagamentos, usado, eventosDe }) {
  const [verbaId, setVerbaId] = useState(() => { const x = sessionStorage.getItem('rel-verba') || ''; sessionStorage.removeItem('rel-verba'); return x })
  const [ini, setIni] = useState(hojeISO().slice(0, 8) + '01')
  const [fim, setFim] = useState(hojeISO())
  const [gerando, setGerando] = useState(false)
  const folha = useRef()
  const v = verbas.find((x) => x.id === verbaId)
  const itens = (v ? pagamentos.filter((p) => p.verba_id === v.id) : pagamentos.filter((p) => p.pago_em >= ini && p.pago_em <= fim)).filter((p) => p.status === 'pago').sort((a, b) => a.pago_em.localeCompare(b.pago_em))
  const total = itens.reduce((s, p) => s + custoTotal(p), 0)
  const temImp = itens.some((p) => Number(p.imposto_repasse) > 0)
  async function pdf() {
    setGerando(true)
    const html2pdf = (await import('html2pdf.js')).default
    await html2pdf().set({ margin: 12, filename: `Relatorio-pagamentos-${v ? (v.descricao || v.pagador) : ini + '_' + fim}.pdf`.replace(/[^\w.-]+/g, '-'), html2canvas: { scale: 2, backgroundColor: '#ffffff' }, jsPDF: { unit: 'mm', format: 'a4' }, pagebreak: { avoid: ['tr'] } }).from(folha.current).save()
    setGerando(false)
  }
  const td = { padding: '6px 8px', borderBottom: '1px solid #ddd', fontSize: 12, verticalAlign: 'top' }
  return <div className="grade">
    <div className="card" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
      <label className="campo">Relatório de<select value={verbaId} onChange={(e) => setVerbaId(e.target.value)}><option value="">um período</option>{verbas.map((x) => <option key={x.id} value={x.id}>verba: {x.descricao || x.pagador} · {dia(x.recebido_em)}</option>)}</select></label>
      {!v && <><label className="campo">De<input type="date" value={ini} onChange={(e) => setIni(e.target.value)} /></label><label className="campo">Até<input type="date" value={fim} onChange={(e) => setFim(e.target.value)} /></label></>}
      <button className="btn" onClick={pdf} disabled={gerando || !itens.length}>{gerando ? 'Gerando…' : 'Baixar PDF'}</button>
    </div>
    <div style={{ overflowX: 'auto' }}>
      <div ref={folha} style={{ background: '#fff', color: '#111', padding: 24, borderRadius: 8, minWidth: 640, fontFamily: 'Inter, Arial, sans-serif' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderBottom: '2px solid #111', paddingBottom: 8, marginBottom: 12 }}>
          <div><div style={{ fontSize: 11, letterSpacing: 3 }}>SOLAIRA STUDIOS</div><div style={{ fontSize: 18, fontWeight: 800 }}>Relatório de pagamentos e despesas</div></div>
          <div style={{ fontSize: 11, textAlign: 'right' }}>{v ? <>Verba: <b>{v.descricao || v.pagador}</b><br />{v.pagador} · recebida em {dia(v.recebido_em)}</> : <>Período: {dia(ini)} a {dia(fim)}</>}<br />Emitido em {dia(hojeISO())}</div>
        </div>
        {!itens.length && <div style={{ fontSize: 13, color: '#666' }}>Nenhum pagamento neste filtro.</div>}
        {!!itens.length && <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr style={{ background: '#f2f2f2' }}>{['Data', 'Pago a', 'Serviço / tipo', 'Referente a / evento', 'Forma', ...(temImp ? ['Valor pago', 'Imposto', 'Total'] : ['Valor'])].map((h) => <th key={h} style={{ ...td, textAlign: ['Valor', 'Valor pago', 'Imposto', 'Total'].includes(h) ? 'right' : 'left', fontWeight: 700 }}>{h}</th>)}</tr></thead>
          <tbody>{itens.map((p) => <tr key={p.id}><td style={td}>{dia(p.pago_em)}</td><td style={td}>{p.fornecedor?.nome || 'Despesa'}</td><td style={td}>{p.funcao || p.categoria || '—'}</td><td style={td}>{[p.referente, ...eventosDe(p).map((j) => j.titulo)].filter(Boolean).join(' · ')}</td><td style={td}>{p.forma}</td><td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>{brl(p.valor)}</td>{temImp && <><td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>{Number(p.imposto_repasse) ? brl(p.imposto_repasse) : '—'}</td><td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 700 }}>{brl(custoTotal(p))}</td></>}</tr>)}</tbody>
        </table>}
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2, fontSize: 13 }}>
          {v && v.valor_nota && Number(v.valor_nota) !== Number(v.valor) && <div>Valor da nota: <b>{brl(v.valor_nota)}</b> · retido: <b>{brl(v.retido)}</b></div>}
          {v && <div>Valor recebido: <b>{brl(v.valor)}</b></div>}
          {temImp && <div style={{ fontSize: 11, color: '#666' }}>Nos repasses a fornecedores o imposto é somado por cima: total = valor pago + alíquota.</div>}
          <div>Total {temImp ? 'pago + impostos dos repasses' : 'pago'}: <b>{brl(total)}</b></div>
          {v && <div>{Number(v.valor) - usado(v.id) >= 0 ? 'Saldo restante' : 'Diferença a receber'}: <b>{brl(Math.abs(Number(v.valor) - usado(v.id)))}</b></div>}
        </div>
      </div>
    </div>
  </div>
}

function PorEvento({ verbas, pagamentos, servicos = [], eventosDe, idsDe, nomeJob }) {
  const cfg = useDados(() => supabase.from('configuracoes').select('valor').eq('chave', 'imposto_percentual').maybeSingle(), ['configuracoes']).dados
  const [imp, setImp] = useState(null)
  const pct = imp ?? Number(cfg?.valor?.valor || 0)
  const [aberto, setAberto] = useState(null)
  const ids = [...new Set([...pagamentos.flatMap(idsDe), ...verbas.filter((v) => v.job_id).map((v) => v.job_id), ...servicos.flatMap((x) => x.job_ids || [])])]
  const fatia = (p) => 1 / Math.max(1, idsDe(p).length) // pagamento de vários eventos: cada um fica com uma parte igual
  const linhas = ids.map((id) => {
    const desp = pagamentos.filter((p) => idsDe(p).includes(id) && ['pago', 'a_pagar'].includes(p.status))
    const rec = verbas.filter((v) => v.job_id === id)
    const nosso = servicos.filter((x) => (x.job_ids || []).includes(id)).map((x) => ({ ...x, parte: Number(x.valor) / Math.max(1, x.job_ids.length) }))
    const job = desp.map((p) => eventosDe(p).find((j) => j.id === id)).find(Boolean) || rec.find((v) => v.job)?.job || (nosso.length ? { titulo: nomeJob(id), inicio: '' } : null) || { titulo: 'Evento', inicio: '' }
    const recebido = rec.reduce((s, v) => s + Number(v.valor_nota || v.valor), 0), gasto = desp.reduce((s, p) => s + Number(p.valor) * fatia(p), 0)
    const impRepasse = desp.reduce((s, p) => s + Number(p.imposto_repasse || 0) * fatia(p), 0)
    const imposto = recebido * pct / 100
    return { id, job, desp, rec, nosso, recebido, gasto, imposto, impRepasse, resultado: recebido - gasto - imposto }
  }).sort((a, b) => String(b.job.inicio).localeCompare(String(a.job.inicio)))
  async function salvarPct(v) { setImp(v); await supabase.from('configuracoes').upsert({ chave: 'imposto_percentual', valor: { valor: v } }) }
  return <div className="grade">
    <div className="card" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
      <div style={{ flex: 1, minWidth: 220 }} className="sub">Quanto entrou de cada evento, quanto saiu (fornecedores, gasolina, almoço…), o imposto e o que sobrou. Para entrar aqui, ligue o dinheiro recebido e as despesas ao evento.</div>
      <label className="campo" style={{ width: 180 }}>Alíquota do imposto (%)<input inputMode="decimal" value={String(pct).replace('.', ',')} onChange={(e) => setImp(Number(e.target.value.replace(',', '.')) || 0)} onBlur={(e) => salvarPct(Number(e.target.value.replace(',', '.')) || 0)} /></label>
    </div>
    {!linhas.length && <div className="card vazio">Nenhum evento com valores ainda. Ao registrar dinheiro recebido ou uma despesa, escolha o evento.</div>}
    {linhas.map((l) => <div key={l.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <button type="button" className="link-btn" style={{ all: 'unset', cursor: 'pointer', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }} onClick={() => setAberto(aberto === l.id ? null : l.id)}>
        <div style={{ flex: 1, minWidth: 200 }}><b style={{ fontSize: 15 }}>{l.job.titulo}</b><div className="sub">{l.job.inicio ? dia(l.job.inicio.slice(0, 10)) : ''} · {l.desp.length} despesa(s)</div></div>
        <div className="sub" style={{ textAlign: 'right' }}>entrou {brl(l.recebido)} · saiu {brl(l.gasto)}{pct ? ` · imposto ${brl(l.imposto)}` : ''}</div>
        <b style={{ fontSize: 18, minWidth: 120, textAlign: 'right', color: l.resultado < 0 ? '#D92D20' : '#0E7A5F' }}>{l.resultado < 0 ? '− ' + brl(-l.resultado) : brl(l.resultado)}</b>
      </button>
      {aberto === l.id && <div style={{ display: 'flex', flexDirection: 'column', gap: 4, borderTop: '1px solid var(--line)', paddingTop: 8 }}>
        {l.rec.map((v) => <div key={v.id} className="sub" style={{ display: 'flex', gap: 8 }}><span style={{ flex: 1 }}>{dia(v.recebido_em)} · {v.pagador}{v.descricao ? ' · ' + v.descricao : ''}</span><b style={{ color: '#0E7A5F' }}>{brl(v.valor)}</b></div>)}
        {l.nosso.map((x) => <div key={x.id} className="sub" style={{ display: 'flex', gap: 8 }}><span style={{ flex: 1 }}>{dia(x.data)} · Solaira (nosso serviço) · {(x.itens || []).map((i) => i.servico).join(', ')}{x.job_ids.length > 1 ? ` (dividido em ${x.job_ids.length} eventos)` : ''} · abatido da verba, não é gasto</span><b style={{ color: '#0E7A5F' }}>{brl(x.parte)}</b></div>)}
        {l.desp.map((p) => <div key={p.id} className="sub" style={{ display: 'flex', gap: 8 }}><span style={{ flex: 1 }}>{p.status === 'a_pagar' ? '⏳' : ''} {dia(p.pago_em)} · {p.fornecedor?.nome || p.categoria || 'Despesa'} · {p.referente || ''}{p.status === 'a_pagar' ? ' (a pagar)' : ''}{idsDe(p).length > 1 ? ` (dividido em ${idsDe(p).length} eventos)` : ''}</span><b style={{ color: 'var(--ink)' }}>{brl(Number(p.valor) * fatia(p))}</b></div>)}
        {!!pct && <div className="sub" style={{ display: 'flex', gap: 8 }}><span style={{ flex: 1 }}>Imposto ({String(pct).replace('.', ',')}% da nota){l.impRepasse ? ` · ${brl(l.impRepasse)} dele é dos repasses (cobrado do cliente) e ${brl(l.imposto - l.impRepasse)} é do seu serviço` : ''}</span><b style={{ color: 'var(--ink)' }}>{brl(l.imposto)}</b></div>}
      </div>}
    </div>)}
  </div>
}

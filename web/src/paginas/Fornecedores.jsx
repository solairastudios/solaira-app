import { useRef, useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { dataCurta } from '../util'

export const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const FUNCOES = ['Brigadista', 'Eletricista', 'Carregador', 'Consultoria de áudio']
const FORMAS = ['Pix', 'Dinheiro', 'Transferência', 'Outro']
const ORIGENS = ['Conta da Solaira', 'Verba recebida (abater)', 'Dinheiro em espécie', 'Conta pessoal']
const hojeISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }
const dia = (d) => (d ? dataCurta(d + 'T12:00') : '—')
const zap = (n) => 'https://wa.me/' + (n || '').replace(/\D/g, '').replace(/^(?!55)/, '55')

function usarDados() {
  const fornecedores = useDados(() => supabase.from('fornecedores').select('*').order('nome'), ['fornecedores']).dados || []
  const verbas = useDados(() => supabase.from('verbas').select('*').order('recebido_em', { ascending: false }), ['verbas']).dados || []
  const pagamentos = useDados(() => supabase.from('fornecedor_pagamentos').select('*, fornecedor:fornecedor_id(nome,pix,whatsapp), job:job_id(titulo,inicio)').order('pago_em', { ascending: false }).order('criado_em', { ascending: false }).limit(500), ['fornecedor_pagamentos']).dados || []
  const usado = (vid) => pagamentos.filter((p) => p.verba_id === vid).reduce((s, p) => s + Number(p.valor), 0)
  return { fornecedores, verbas, pagamentos, usado }
}

export default function Fornecedores() {
  const [aba, setAba] = useState('pagamentos')
  const [pag, setPag] = useState(null)
  const [forn, setForn] = useState(null)
  const [verba, setVerba] = useState(null)
  const [busca, setBusca] = useState('')
  const d = usarDados()
  const { fornecedores, verbas, pagamentos, usado } = d
  const mesIni = hojeISO().slice(0, 8) + '01'
  const pagoMes = pagamentos.filter((p) => p.status === 'pago' && p.pago_em >= mesIni).reduce((s, p) => s + Number(p.valor), 0)
  const aPagar = pagamentos.filter((p) => p.status === 'a_pagar')
  const saldoVerbas = verbas.filter((v) => !v.encerrada).reduce((s, v) => s + Number(v.valor) - usado(v.id), 0)
  const b = busca.trim().toLowerCase()
  const lista = pagamentos.filter((p) => !b || [p.fornecedor?.nome, p.referente, p.job?.titulo, p.funcao].join(' ').toLowerCase().includes(b))

  return (
    <>
      <div className="topo">
        <div><div className="sub">Só gestão vê esta página</div><h1>Fornecedores</h1></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn sec" onClick={() => setForn({ funcoes: [] })}>+ Fornecedor</button>
          <button className="btn sec" onClick={() => setVerba({})}>+ Entrada de verba</button>
          <button className="btn" onClick={() => setPag({})}>+ Pagamento</button>
        </div>
      </div>
      <div className="kpis">
        <div className="card kpi"><span>Pago este mês</span><b>{brl(pagoMes)}</b></div>
        <div className="card kpi"><span>Ainda a pagar</span><b style={{ color: aPagar.length ? '#B54708' : undefined }}>{brl(aPagar.reduce((s, p) => s + Number(p.valor), 0))}</b><span className="sub">{aPagar.length} pagamento(s)</span></div>
        <div className="card kpi"><span>Saldo das verbas abertas</span><b style={{ color: saldoVerbas < 0 ? '#D92D20' : '#0E7A5F' }}>{brl(saldoVerbas)}</b></div>
        <div className="card kpi"><span>Fornecedores</span><b>{fornecedores.filter((f) => f.ativo).length}</b></div>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '4px 0 12px' }}>
        {[['pagamentos', 'Pagamentos'], ['fornecedores', 'Cadastro'], ['verbas', 'Verbas recebidas'], ['relatorio', 'Relatório']].map(([k, n]) => <button key={k} className={'btn peq ' + (aba === k ? '' : 'sec')} onClick={() => setAba(k)}>{n}</button>)}
      </div>

      {aba === 'pagamentos' && <div className="card" style={{ overflowX: 'auto' }}>
        <input className="delegar" style={{ width: '100%', marginBottom: 10 }} placeholder="Procurar por fornecedor, evento ou serviço…" value={busca} onChange={(e) => setBusca(e.target.value)} />
        {!lista.length && <div className="vazio">Nenhum pagamento registrado ainda. Toque em "+ Pagamento".</div>}
        {!!lista.length && <table className="tabela">
          <thead><tr><th>Data</th><th>Fornecedor</th><th>Referente a</th><th>Como / de onde</th><th style={{ textAlign: 'right' }}>Valor</th><th></th></tr></thead>
          <tbody>{lista.map((p) => <tr key={p.id}>
            <td>{dia(p.pago_em)}</td>
            <td><b>{p.fornecedor?.nome}</b>{p.funcao && <div className="sub">{p.funcao}</div>}</td>
            <td>{p.referente || '—'}{p.job && <div className="sub">📅 {p.job.titulo}</div>}</td>
            <td><span className="sub">{p.forma} · {p.verba_id ? 'abatido de: ' + (verbas.find((v) => v.id === p.verba_id)?.descricao || verbas.find((v) => v.id === p.verba_id)?.pagador || 'verba') : p.origem}</span></td>
            <td style={{ textAlign: 'right', fontWeight: 700 }}>{brl(p.valor)}{p.status === 'a_pagar' && <div><span className="pill p-amb">a pagar</span></div>}</td>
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
          return <div key={v.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8, opacity: v.encerrada ? 0.6 : 1 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', flexWrap: 'wrap' }}>
              <div style={{ flex: 1 }}><b style={{ fontSize: 16 }}>{v.descricao || v.pagador}</b><div className="sub">{v.pagador} · entrou em {dia(v.recebido_em)}{v.encerrada ? ' · encerrada' : ''}</div></div>
              <div style={{ textAlign: 'right' }}><div className="sub">entrou {brl(v.valor)} · usado {brl(u)}</div><b style={{ fontSize: 18, color: saldo < 0 ? '#D92D20' : saldo === 0 ? undefined : '#0E7A5F' }}>{saldo < 0 ? 'Faltam ' + brl(-saldo) : saldo === 0 ? 'Zerada ✓' : 'Sobra ' + brl(saldo)}</b></div>
            </div>
            <div style={{ height: 6, borderRadius: 4, background: 'var(--soft)' }}><div style={{ width: pct + '%', height: '100%', borderRadius: 4, background: saldo < 0 ? '#D92D20' : '#12B76A' }} /></div>
            {dela.map((p) => <div key={p.id} className="sub" style={{ display: 'flex', gap: 8 }}><span style={{ flex: 1 }}>{dia(p.pago_em)} · {p.fornecedor?.nome}{p.funcao ? ` (${p.funcao})` : ''} · {p.referente || p.job?.titulo || ''}</span><b style={{ color: 'var(--ink)' }}>{brl(p.valor)}</b></div>)}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button className="btn peq" onClick={() => setPag({ verba_id: v.id, origem: 'Verba recebida (abater)' })}>+ Pagamento desta verba</button>
              <button className="btn sec peq" onClick={() => setVerba(v)}>Editar</button>
              <button className="btn sec peq" onClick={() => setAba('relatorio') || sessionStorage.setItem('rel-verba', v.id)}>Relatório</button>
              <button className="btn sec peq" onClick={() => supabase.from('verbas').update({ encerrada: !v.encerrada }).eq('id', v.id)}>{v.encerrada ? 'Reabrir' : 'Encerrar'}</button>
            </div>
          </div>
        })}
      </div>}

      {aba === 'relatorio' && <Relatorio {...d} />}

      {pag && <PagamentoModal p={pag} {...d} onFechar={() => setPag(null)} onNovoFornecedor={() => setForn({ funcoes: [] })} />}
      {forn && <FornecedorModal f={forn} onFechar={() => setForn(null)} />}
      {verba && <VerbaModal v={verba} onFechar={() => setVerba(null)} />}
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

function VerbaModal({ v: inicial, onFechar }) {
  const [v, setV] = useState({ pagador: 'Teatro Maestro Franklin', recebido_em: hojeISO(), ...inicial })
  const [erro, setErro] = useState('')
  const m = (k) => (e) => setV({ ...v, [k]: e.target.value })
  async function salvar(e) {
    e.preventDefault()
    const valor = Number(String(v.valor).replace(/\./g, '').replace(',', '.'))
    if (!v.pagador?.trim() || !valor) return setErro('Preencha quem pagou e o valor.')
    const dados = { pagador: v.pagador.trim(), valor, recebido_em: v.recebido_em, descricao: v.descricao || null }
    const { error } = v.id ? await supabase.from('verbas').update(dados).eq('id', v.id) : await supabase.from('verbas').insert(dados)
    if (error) return setErro(error.message)
    onFechar()
  }
  return <div className="modal-fundo" onClick={onFechar}>
    <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
      <h2>{v.id ? 'Editar verba' : 'Entrada de verba'}</h2>
      <div className="sub" style={{ marginBottom: 10 }}>Dinheiro que entrou para pagar serviços (ex.: pagamento do teatro). Depois, cada pagamento a fornecedor pode ser abatido desta verba.</div>
      <div className="form">
        <label className="campo">Quem pagou<input value={v.pagador || ''} onChange={m('pagador')} /></label>
        <label className="campo">Valor (R$)<input inputMode="decimal" value={v.valor ?? ''} onChange={m('valor')} placeholder="0,00" /></label>
        <label className="campo">Entrou em<input type="date" value={v.recebido_em || ''} onChange={m('recebido_em')} /></label>
      </div>
      <label className="campo" style={{ marginTop: 12 }}>Para que é este dinheiro<input value={v.descricao || ''} onChange={m('descricao')} placeholder="Ex.: Repasse dezembro · eventos Sesc e espetáculos" /></label>
      {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8, marginTop: 10 }}>{erro}</div>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}><button type="button" className="btn sec" onClick={onFechar}>Cancelar</button><button className="btn">Salvar</button></div>
    </form>
  </div>
}

function PagamentoModal({ p: inicial, fornecedores, verbas, usado, onFechar, onNovoFornecedor }) {
  const { perfil } = useSessao()
  const [p, setP] = useState({ pago_em: hojeISO(), forma: 'Pix', origem: inicial.verba_id ? 'Verba recebida (abater)' : 'Conta da Solaira', status: 'pago', ...inicial, valor: inicial.valor != null ? String(inicial.valor).replace('.', ',') : '' })
  const [arq, setArq] = useState(null)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const arqRef = useRef()
  const desde = new Date(Date.now() - 120 * 86400000).toISOString(), ate = new Date(Date.now() + 30 * 86400000).toISOString()
  const jobs = useDados(() => supabase.from('jobs').select('id,titulo,inicio').neq('tipo', 'pessoal').gte('inicio', desde).lte('inicio', ate).order('inicio', { ascending: false }), ['jobs']).dados || []
  const forn = fornecedores.find((f) => f.id === p.fornecedor_id)
  const abertas = verbas.filter((v) => !v.encerrada || v.id === p.verba_id)
  const m = (k) => (e) => setP({ ...p, [k]: e.target.value })
  async function salvar(e) {
    e.preventDefault()
    const valor = Number(String(p.valor).replace(/\./g, '').replace(',', '.'))
    if (!p.fornecedor_id || !valor) return setErro('Escolha o fornecedor e coloque o valor.')
    if (p.origem === 'Verba recebida (abater)' && !p.verba_id) return setErro('Escolha de qual verba vai abater.')
    if (!p.referente?.trim() && !p.job_id) return setErro('Diga a que se refere (o serviço ou o evento).')
    setSalvando(true)
    let comprovante = p.comprovante || null
    if (arq) {
      comprovante = `fornecedores/${Date.now()}-${arq.name.replace(/[^\w.-]/g, '_')}`
      const { error } = await supabase.storage.from('anexos').upload(comprovante, arq)
      if (error) { setSalvando(false); return setErro('Não consegui subir o comprovante: ' + error.message) }
    }
    const dados = { fornecedor_id: p.fornecedor_id, valor, pago_em: p.pago_em, forma: p.forma, origem: p.origem, verba_id: p.origem === 'Verba recebida (abater)' ? p.verba_id : null, job_id: p.job_id || null, referente: p.referente?.trim() || null, funcao: p.funcao || null, status: p.status, comprovante }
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
  const saldoVerba = (v) => Number(v.valor) - usado(v.id) + (inicial.verba_id === v.id ? Number(inicial.valor || 0) : 0)
  return <div className="modal-fundo" onClick={onFechar}>
    <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
      <h2>{p.id ? 'Pagamento' : 'Registrar pagamento'}</h2>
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
        <label className="campo">De onde saiu o dinheiro<select value={p.origem} onChange={m('origem')}>{[...new Set([...ORIGENS, p.origem])].map((x) => <option key={x}>{x}</option>)}</select></label>
        {p.origem === 'Verba recebida (abater)' && <label className="campo">Abater de qual verba
          <select value={p.verba_id || ''} onChange={m('verba_id')}><option value="">— escolha —</option>{abertas.map((v) => <option key={v.id} value={v.id}>{v.descricao || v.pagador} · {dia(v.recebido_em)} · saldo {brl(saldoVerba(v))}</option>)}</select>
          {!abertas.length && <span className="sub">Nenhuma verba aberta. Registre a entrada em "+ Entrada de verba".</span>}
        </label>}
        <label className="campo">Evento<select value={p.job_id || ''} onChange={m('job_id')}><option value="">— nenhum —</option>{jobs.map((j) => <option key={j.id} value={j.id}>{dia(j.inicio.slice(0, 10))} · {j.titulo}</option>)}</select></label>
      </div>
      <label className="campo" style={{ marginTop: 12 }}>Referente a<input value={p.referente || ''} onChange={m('referente')} placeholder="Ex.: Carregadores · montagem e desmontagem do espetáculo da Liciana" /></label>
      {forn?.pix && p.status === 'a_pagar' && <div className="sub" style={{ marginTop: 8 }}>Pix de {forn.nome.split(' ')[0]}: <b style={{ color: 'var(--ink)' }}>{forn.pix}</b> <button type="button" className="btn sec peq" onClick={() => navigator.clipboard?.writeText(forn.pix)}>copiar</button></div>}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10, flexWrap: 'wrap' }}>
        <input ref={arqRef} type="file" accept="image/*,application/pdf" hidden onChange={(e) => setArq(e.target.files?.[0] || null)} />
        <button type="button" className="btn sec peq" onClick={() => arqRef.current?.click()}>📎 {arq ? arq.name : p.comprovante ? 'Trocar comprovante' : 'Anexar comprovante'}</button>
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

function Relatorio({ verbas, pagamentos, usado }) {
  const [verbaId, setVerbaId] = useState(() => { const x = sessionStorage.getItem('rel-verba') || ''; sessionStorage.removeItem('rel-verba'); return x })
  const [ini, setIni] = useState(hojeISO().slice(0, 8) + '01')
  const [fim, setFim] = useState(hojeISO())
  const [gerando, setGerando] = useState(false)
  const folha = useRef()
  const v = verbas.find((x) => x.id === verbaId)
  const itens = (v ? pagamentos.filter((p) => p.verba_id === v.id) : pagamentos.filter((p) => p.pago_em >= ini && p.pago_em <= fim)).filter((p) => p.status === 'pago').sort((a, b) => a.pago_em.localeCompare(b.pago_em))
  const total = itens.reduce((s, p) => s + Number(p.valor), 0)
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
          <div><div style={{ fontSize: 11, letterSpacing: 3 }}>SOLAIRA STUDIOS</div><div style={{ fontSize: 18, fontWeight: 800 }}>Relatório de pagamentos a fornecedores</div></div>
          <div style={{ fontSize: 11, textAlign: 'right' }}>{v ? <>Verba: <b>{v.descricao || v.pagador}</b><br />{v.pagador} · recebida em {dia(v.recebido_em)}</> : <>Período: {dia(ini)} a {dia(fim)}</>}<br />Emitido em {dia(hojeISO())}</div>
        </div>
        {!itens.length && <div style={{ fontSize: 13, color: '#666' }}>Nenhum pagamento neste filtro.</div>}
        {!!itens.length && <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr style={{ background: '#f2f2f2' }}>{['Data', 'Fornecedor', 'Função', 'Referente a / evento', 'Forma', 'Valor'].map((h) => <th key={h} style={{ ...td, textAlign: h === 'Valor' ? 'right' : 'left', fontWeight: 700 }}>{h}</th>)}</tr></thead>
          <tbody>{itens.map((p) => <tr key={p.id}><td style={td}>{dia(p.pago_em)}</td><td style={td}>{p.fornecedor?.nome}</td><td style={td}>{p.funcao || '—'}</td><td style={td}>{[p.referente, p.job?.titulo].filter(Boolean).join(' · ')}</td><td style={td}>{p.forma}</td><td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>{brl(p.valor)}</td></tr>)}</tbody>
        </table>}
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2, fontSize: 13 }}>
          {v && <div>Valor recebido: <b>{brl(v.valor)}</b></div>}
          <div>Total pago: <b>{brl(total)}</b></div>
          {v && <div>{Number(v.valor) - usado(v.id) >= 0 ? 'Saldo restante' : 'Diferença a receber'}: <b>{brl(Math.abs(Number(v.valor) - usado(v.id)))}</b></div>}
        </div>
      </div>
    </div>
  </div>
}

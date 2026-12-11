import { useState } from 'react'
import { supabase } from '../supabase'
import { UltimasAlteracoes } from '../componentes/Historico'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { dataCurta, hora } from '../util'
import { useBase } from './Agenda'

const ST_CARTAO = {
  livre: { txt: 'livre', bg: 'rgba(18,183,106,.14)', cor: 'var(--green-ink)' },
  em_uso: { txt: 'em uso', bg: 'rgba(247,144,9,.16)', cor: 'var(--amber-ink)' },
  sem_backup: { txt: 'sem backup', bg: '#D92D20', cor: '#fff' },
  backup_conferido: { txt: 'liberar', bg: 'rgba(76,125,240,.18)', cor: '#9DB8FF' },
}
const ST_MAT = { nao_definido: ['Não sabemos onde está', 'p-red'], pendente: ['Pendente', 'p-red'], hd: ['No HD', 'p-blu'], drive: ['No Drive', 'p-grn'], entregue: ['Entregue', 'p-gry'], apagado: ['Removido', 'p-gry'] }
const LOCAL = { nao_definido: ['❓', 'Não sabemos onde está'], cartao: ['🗂', 'No cartão'], hd: ['💽', 'No HD'], drive: ['☁️', 'No Drive'], link: ['🔗', 'Link de entrega'], entregue: ['📦', 'Entregue'], aviso: ['📣', 'Cliente avisado'], apagado: ['🗑', 'Removido'] }
const quando = (d) => (d ? `${dataCurta(d)} ${hora(d)}` : '—')
const diaBR = (d) => (d ? dataCurta(d + 'T12:00') : '—')
export function usePolitica() {
  const v = useDados(() => supabase.from('configuracoes').select('valor').eq('chave', 'politica_guarda').maybeSingle(), ['configuracoes']).dados?.valor
  return { dias: v?.dias_apos_entrega ?? 90, avisar: v?.avisar_dias_antes ?? 15 }
}
// situação da guarda de um material entregue
export function guarda(m, pol) {
  if (m.apagado_em) return { txt: 'Removido em ' + dataCurta(m.apagado_em), cls: 'p-gry' }
  if (!m.guardar_ate) return null
  const dias = Math.ceil((new Date(m.guardar_ate + 'T23:59') - Date.now()) / 86400000)
  if (dias < 0) return m.cliente_avisado_em ? { txt: 'Prazo acabou · pode liberar', cls: 'p-amb', liberar: true } : { txt: 'Prazo acabou · avisar o cliente', cls: 'p-red', avisar: true }
  if (dias <= pol.avisar && !m.cliente_avisado_em) return { txt: `Faltam ${dias} dia(s) · avisar o cliente`, cls: 'p-red', avisar: true }
  return { txt: `Guardar até ${diaBR(m.guardar_ate)}`, cls: 'p-grn' }
}

const paraLocal = (d) => { const x = new Date(d); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }

export default function Backups() {
  const { perfil } = useSessao()
  const { pessoas } = useBase()
  const cartoes = useDados(() => supabase.from('cartoes').select('*, jobs(titulo)').order('numero'), ['cartoes']).dados || []
  const pol = usePolitica()
  const { gestao } = useSessao()
  const materiais = useDados(() => supabase.from('materiais').select('*, cartoes(numero), jobs(titulo,inicio,fim), responsavel:responsavel_id(nome), conferente:conferido_por(nome)').order('criado_em', { ascending: false }).limit(100), ['materiais']).dados || []
  const jobs = useDados(() => supabase.from('jobs').select('id,titulo,inicio,clientes(nome,telefone)').neq('status', 'cancelado').gte('inicio', new Date(Date.now() - 120 * 86400000).toISOString()).order('inicio', { ascending: false }), ['jobs']).dados || []
  // material só aparece depois que a gravação começou
  const agoraMs = Date.now()
  const aindaNao = (m) => (m.gravado_em && new Date(m.gravado_em) > agoraMs) || (m.jobs?.inicio && new Date(m.jobs.inicio) > agoraMs)
  const visiveis = materiais.filter((m) => !aindaNao(m))
  const futuros = materiais.length - visiveis.length
  // captações que terminaram e ainda não têm material registrado
  const SEM_GRAVACAO = ['pessoal', 'ensaio', 'edicao', 'mixagem', 'reuniao', 'locacao']
  const terminados = useDados(() => supabase.from('jobs').select('id,titulo,inicio,fim,tipo').neq('status', 'cancelado').eq('sem_captacao', false).eq('de_parceiro', false).lt('fim', new Date().toISOString()).gte('fim', new Date(Date.now() - 21 * 86400000).toISOString()).order('fim', { ascending: false }), ['jobs']).dados || []
  const semMaterial = terminados.filter((j) => !SEM_GRAVACAO.includes(j.tipo) && !materiais.some((m) => m.job_id === j.id))
  const [aba, setAba] = useState('pend')
  const trocarAba = (a) => { setAba(a); setMarcados([]) }
  const pendente = (m) => m.status === 'nao_definido' || (m.status === 'pendente' && !m.hd && !m.link_drive)
  const grupos = { pend: [], hd: [], ent: [] }
  for (const m of visiveis) (m.status === 'entregue' || m.status === 'apagado' ? grupos.ent : pendente(m) ? grupos.pend : grupos.hd).push(m)
  grupos.pend.sort((x, y) => (y.status === 'nao_definido') - (x.status === 'nao_definido') || new Date(x.gravado_em || 0) - new Date(y.gravado_em || 0))
  grupos.ent.sort((x, y) => new Date(y.entregue_em || y.atualizado_em || 0) - new Date(x.entregue_em || x.atualizado_em || 0))
  const porProjeto = (lista) => { const g = {}; for (const m of lista) (g[m.job_id || 'sem'] ||= []).push(m); return Object.entries(g).sort((a, b) => new Date(b[1][0].jobs?.inicio || 0) - new Date(a[1][0].jobs?.inicio || 0)) }
  const ondeEsta = (m) => m.status === 'nao_definido' ? <span className="pill p-red" style={{ background: '#D92D20', color: '#fff' }}>❓ Não sabemos onde está</span>
    : pendente(m) ? (m.tipo === 'audio' ? <span className="pill p-amb" title="Áudio ainda sendo mixado">🎚 Pendente / mixando</span> : m.cartoes?.numero ? <span className="pill p-amb" title="Ainda só no cartão: falta o backup">🗂 No cartão {m.cartoes.numero}</span> : <span className="pill p-amb" title="Informe em qual cartão está">🗂 Qual cartão?</span>)
    : <span style={{ display: 'inline-flex', gap: 4, flexWrap: 'wrap' }}><span className={'pill ' + (ST_MAT[m.status]?.[1] || 'p-gry')}>{m.hd ? '💽 ' + m.hd : ST_MAT[m.status]?.[0] || m.status}</span>{m.link_drive && <a className="pill p-grn" href={m.link_drive} target="_blank" rel="noreferrer">☁️ Drive ↗</a>}</span>
  function Tabela({ lista, comGuardar }) {
    if (!lista.length) return <div className="vazio">Nada aqui.</div>
    const sel = lista.filter((m) => !m.apagado_em)
    return <table className="tabela">
      <thead><tr><th style={{ width: 34 }}><input type="checkbox" aria-label="Selecionar todos" checked={!!sel.length && sel.every((m) => marcados.includes(m.id))} onChange={(e) => setMarcados((l) => e.target.checked ? [...new Set([...l, ...sel.map((m) => m.id)])] : l.filter((id) => !sel.some((m) => m.id === id)))} /></th><th>Material</th><th>Gravado em</th><th>Onde está</th>{comGuardar && <th>Guardar</th>}<th>Responsável</th><th></th></tr></thead>
      <tbody>{lista.map((m) => {
        const resp = pendente(m)
        return <tr key={m.id} className={marcados.includes(m.id) ? 'marcada' : ''}>
          <td><input type="checkbox" aria-label={'Selecionar ' + m.titulo} checked={marcados.includes(m.id)} disabled={!!m.apagado_em} onChange={() => marcar(m.id)} /></td>
          <td><b>{m.titulo}</b><div className="sub">{m.tipo}{m.cartoes?.numero ? ' · cartão ' + m.cartoes.numero : ''}</div></td>
          <td>{m.gravado_em ? quando(m.gravado_em) : <span className="pill p-red">sem data</span>}<div className="sub">{m.jobs?.titulo || 'sem agendamento'}</div></td>
          <td>{ondeEsta(m)}{m.conferente && <div className="sub">conferido: {m.conferente.nome}</div>}</td>
          {comGuardar && <td>{(() => { const g = guarda(m, pol); return g ? <span className={'pill ' + g.cls} style={{ whiteSpace: 'normal' }}>{g.txt}</span> : '—' })()}</td>}
          <td>{m.responsavel?.nome || '—'}</td>
          <td><button className={'btn peq ' + (resp ? '' : 'sec')} onClick={() => setMaterial(m)}>{resp ? 'Responder' : 'Atualizar'}</button></td>
        </tr>
      })}</tbody>
    </table>
  }
  const [cartao, setCartao] = useState(null)
  const [material, setMaterial] = useState(null)
  const [marcados, setMarcados] = useState([])
  const [emLote, setEmLote] = useState(false)
  const marcar = (id) => setMarcados((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]))

  async function novoCartao() {
    const n = prompt('Número do cartão (ex.: 009)')
    if (n) await supabase.from('cartoes').insert({ numero: n.trim() })
  }

  return (
    <>
      <div className="topo">
        <div><div className="sub">Nenhum cartão é formatado sem backup</div><h1>Backups e cartões</h1></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn sec" onClick={novoCartao}>+ Cartão</button>
          <button className="btn" onClick={() => setMaterial({})}>+ Registrar material</button>
        </div>
      </div>

      <div className="card">
        <h2>Cartões de memória</h2>
        {!cartoes.length && <div className="vazio">Cadastre os cartões do estúdio (001, 002…) em "+ Cartão".</div>}
        <div className="cartoes">
          {cartoes.map((c) => {
            const s = ST_CARTAO[c.status] || ST_CARTAO.livre
            return (
              <button key={c.id} className="cartao" style={{ background: s.bg, color: s.cor, borderColor: c.status === 'sem_backup' ? '#D92D20' : undefined }} onClick={() => setCartao(c)}>
                <b>{c.numero}</b><span>{s.txt}</span>
                {c.camera && <div style={{ fontSize: 10.5, opacity: .85 }}>{c.camera}</div>}
              </button>
            )
          })}
        </div>
        <div className="pill p-red" style={{ marginTop: 12, whiteSpace: 'normal', padding: 10 }}>Regra: o cartão é liberado assim que o material dele estiver no HD. Informe o HD em "Responder" e o cartão libera sozinho.</div>
      </div>

      {!!semMaterial.length && <div className="card" style={{ borderColor: '#F79009' }}>
        <h2 style={{ marginTop: 0 }}>Gravações que terminaram · registrar materiais</h2>
        <div className="sub" style={{ marginBottom: 8 }}>Para cada material: em qual cartão ficou (ou se é áudio).</div>
        {semMaterial.map((j) => <div key={j.id} className="linha" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '8px 0' }}>
          <span style={{ flex: 1, minWidth: 180 }}><b>{j.titulo}</b><div className="sub">gravado em {quando(j.inicio)}</div></span>
          <button className="btn sec peq" onClick={() => supabase.from('jobs').update({ sem_captacao: true }).eq('id', j.id)}>Não teve gravação</button>
          <button className="btn peq" onClick={() => setMaterial({ job_id: j.id, gravado_em: j.inicio, titulo: '' })}>+ Registrar material</button>
        </div>)}
      </div>}

      <div className="card" style={{ overflowX: 'auto' }}>
        <div className="bk-abas" role="tablist">
          <button role="tab" aria-selected={aba === 'pend'} className={'bk-aba principal' + (aba === 'pend' ? ' on' : '')} onClick={() => trocarAba('pend')}><span>🗂 No cartão e pendentes</span><b>{grupos.pend.length}</b></button>
          <button role="tab" aria-selected={aba === 'hd'} className={'bk-aba' + (aba === 'hd' ? ' on' : '')} onClick={() => trocarAba('hd')}><span>💽 No HD / HD + Drive</span><b>{grupos.hd.length}</b></button>
          <button role="tab" aria-selected={aba === 'ent'} className={'bk-aba discreta' + (aba === 'ent' ? ' on' : '')} onClick={() => trocarAba('ent')}><span>📦 Entregues</span><b>{grupos.ent.length}</b></button>
        </div>
        {!!marcados.length && <div className="lote-barra"><b>{marcados.length} selecionado{marcados.length > 1 ? 's' : ''}</b><span className="sub" style={{ flex: 1 }}>Foram para o mesmo HD ou o mesmo link? Responda tudo de uma vez.</span><button className="btn sec peq" onClick={() => setMarcados([])}>Limpar</button><button className="btn peq" onClick={() => setEmLote(true)}>Responder selecionados</button></div>}
        {aba === 'pend' && <>
          <div className="sub" style={{ margin: '4px 0 8px' }}>Material que ainda não está seguro: no cartão, mixando ou que não sabemos onde está.{futuros ? ` ${futuros} de gravações que ainda não aconteceram aparecem aqui depois da gravação.` : ''}</div>
          <Tabela lista={grupos.pend} />
        </>}
        {aba === 'hd' && <>
          <div className="sub" style={{ margin: '4px 0 8px' }}>Agrupados por projeto (o mesmo da pós-produção).</div>
          {!grupos.hd.length && <div className="vazio">Nenhum material no HD.</div>}
          {porProjeto(grupos.hd).map(([pid, itens]) => <div key={pid} className="bk-projeto">
            <div className="bk-projeto-cab"><b>{itens[0].jobs?.titulo || 'Sem projeto'}</b><span className="sub">{itens[0].jobs?.inicio ? dataCurta(itens[0].jobs.inicio) + ' · ' : ''}{itens.length} {itens.length > 1 ? 'materiais' : 'material'}</span></div>
            <Tabela lista={itens} />
          </div>)}
        </>}
        {aba === 'ent' && <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '4px 0 8px' }}>
            <span className="sub" style={{ flex: 1 }}>Política: guardamos <b style={{ color: 'var(--ink)' }}>{pol.dias} dias</b> após a entrega · avisamos o cliente {pol.avisar} dias antes de remover</span>
            {gestao && <button className="btn sec peq" onClick={async () => { const d = prompt('Quantos dias guardamos o material depois da entrega?', pol.dias); const a = d && prompt('Quantos dias antes avisamos o cliente?', pol.avisar); if (d && a) await supabase.from('configuracoes').upsert({ chave: 'politica_guarda', valor: { dias_apos_entrega: +d, avisar_dias_antes: +a }, atualizado_em: new Date().toISOString() }) }}>Mudar</button>}
          </div>
          <Tabela lista={grupos.ent} comGuardar />
        </>}
      </div>

      {cartao && <CartaoModal c={cartao} jobs={jobs} pessoas={pessoas} eu={perfil} materiais={materiais} onFechar={() => setCartao(null)} />}
      {emLote && <LoteModal itens={materiais.filter((m) => marcados.includes(m.id))} eu={perfil} onFechar={(ok) => { setEmLote(false); if (ok) setMarcados([]) }} />}
      {material && <MaterialModal m={material} jobs={jobs} cartoes={cartoes} pessoas={pessoas} eu={perfil} pol={pol} gestao={gestao} onFechar={() => setMaterial(null)} />}
    </>
  )
}

function CartaoModal({ c, jobs, pessoas, eu, materiais, onFechar }) {
  const [f, setF] = useState({ job_id: c.job_id || '', camera: c.camera || '', conteudo: c.conteudo || '', responsavel_id: c.responsavel_id || '' })
  const [erro, setErro] = useState('')
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const pendente = materiais.filter((m) => m.cartao_id === c.id && m.status === 'pendente')

  async function salvar(status) {
    setErro('')
    if (status === 'em_uso' && (c.status === 'sem_backup')) { setErro(`Este cartão tem material sem backup${c.conteudo ? ': ' + c.conteudo : ''}. Faça o backup antes de usar.`); return }
    if (status === 'livre') {
      if (pendente.length) { setErro('Ainda há material deste cartão marcado como pendente. Atualize o material primeiro.'); return }
      if (!confirm('Confirma que o material deste cartão está no HD? O cartão será liberado para formatar.')) return
    }
    const dados = status === 'livre'
      ? { status, job_id: null, camera: null, conteudo: null, responsavel_id: null }
      : { status, ...f, job_id: f.job_id || null, responsavel_id: f.responsavel_id || null }
    await supabase.from('cartoes').update({ ...dados, atualizado_em: new Date().toISOString() }).eq('id', c.id)
    if (status === 'sem_backup' && !materiais.some((m) => m.cartao_id === c.id && m.status === 'pendente')) {
      const job = jobs.find((j) => j.id === f.job_id)
      await supabase.from('materiais').insert({ titulo: f.conteudo || job?.titulo || `Cartão ${c.numero}`, cartao_id: c.id, job_id: f.job_id || null, responsavel_id: f.responsavel_id || null, tipo: 'video' })
    }
    onFechar()
  }

  return (
    <div className="modal-fundo" onClick={onFechar}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Cartão {c.numero}</h2>
        {c.status === 'sem_backup' && <div className="alerta"><span className="tag">NÃO FORMATAR</span><b>Material sem backup{c.conteudo ? ': ' + c.conteudo : ''}</b></div>}
        <div className="form">
          <label className="campo">Job<select value={f.job_id} onChange={muda('job_id')}><option value="">—</option>{jobs.map((j) => <option key={j.id} value={j.id}>{dataCurta(j.inicio)} · {j.titulo}</option>)}</select></label>
          <label className="campo">Câmera<input value={f.camera} onChange={muda('camera')} placeholder="Ex.: A6400 nº3" /></label>
          <label className="campo">O que tem nele<input value={f.conteudo} onChange={muda('conteudo')} placeholder="Ex.: Fotos GCMS Rosário" /></label>
          <label className="campo">Responsável pelo backup<select value={f.responsavel_id} onChange={muda('responsavel_id')}><option value="">—</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
        </div>
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8 }}>{erro}</div>}
        <UltimasAlteracoes tabela="cartoes" id={c.id} limite={5} />
        <div className="acoes">
          <button className="btn sec" onClick={onFechar}>Fechar</button>
          {c.status === 'livre' && <button className="btn" onClick={() => salvar('em_uso')}>Pegar para um serviço</button>}
          {c.status === 'em_uso' && <button className="btn verm" onClick={() => salvar('sem_backup')}>Voltou com material</button>}
          {c.status !== 'livre' && <button className="btn sec" onClick={() => salvar('livre')}>Backup conferido · liberar</button>}
        </div>
        <div className="sub">Responsável atual: {pessoas.find((p) => p.id === c.responsavel_id)?.nome || '—'} · você: {eu.nome}</div>
      </div>
    </div>
  )
}

function MaterialModal({ m, jobs, cartoes, pessoas, eu, pol, gestao, onFechar }) {
  const novo = !m.id
  const [f, setF] = useState({ titulo: m.titulo || '', tipo: m.tipo || 'video', job_id: m.job_id || '', cartao_id: m.cartao_id || '', tamanho: m.tamanho || '', status: m.status || 'pendente', hd: m.hd || '', link_drive: m.link_drive || '', link_entrega: m.link_entrega || '', responsavel_id: m.responsavel_id || eu.id, gravado_em: m.gravado_em ? paraLocal(m.gravado_em) : '' })
  const caminho = useDados(() => m.id ? supabase.from('material_locais').select('*, quem:por(nome)').eq('material_id', m.id).order('em') : Promise.resolve({ data: [] }), ['material_locais'], [m.id]).dados || []
  const job = jobs.find((j) => j.id === f.job_id)
  const g = m.id ? guarda(m, pol) : null
  async function avisarCliente(via) {
    const nomeC = job?.clientes?.nome?.split(' ')[0] || ''
    const txt = `Olá${nomeC ? ' ' + nomeC : ''}! Aqui é da Solaira Studios. O material "${m.titulo}"${m.entregue_em ? `, entregue em ${dataCurta(m.entregue_em)},` : ''} fica guardado com a gente até ${diaBR(m.guardar_ate)}. Depois dessa data vamos removê-lo do nosso armazenamento. Se precisar de uma cópia, baixe pelo link que enviamos ou nos avise antes desse dia. Obrigado!`
    if (via === 'WhatsApp') window.open('https://wa.me/' + (job?.clientes?.telefone || '').replace(/\D/g, '').replace(/^(?=\d{10,11}$)/, '55') + '?text=' + encodeURIComponent(txt), '_blank')
    else if (!confirm('Confirmar que o cliente já foi avisado por ' + via + '?')) return
    await supabase.from('materiais').update({ cliente_avisado_em: new Date().toISOString(), cliente_avisado_por: eu.id, cliente_aviso_via: via }).eq('id', m.id)
    onFechar()
  }
  async function remover() {
    if (!m.cliente_avisado_em) { setErro('Antes de remover, o cliente precisa ter sido avisado.'); return }
    const obs = prompt('O que foi removido? (ex.: apagado do HD 2 e do Drive)')
    if (!obs) return
    await supabase.from('materiais').update({ apagado_em: new Date().toISOString(), apagado_por: eu.id, apagado_obs: obs, status: 'apagado' }).eq('id', m.id)
    onFechar()
  }
  const [erro, setErro] = useState('')
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function salvar(e) {
    e.preventDefault()
    setErro('')
    if (f.status === 'drive' && !f.link_drive) { setErro('Cole o link do Drive.'); return }
    if (f.status === 'hd' && !f.hd) { setErro('Informe em qual HD está.'); return }
    if (!f.job_id) { setErro('Ligue o material ao agendamento em que foi gravado.'); return }
    if (novo && f.status === 'pendente' && f.tipo !== 'audio' && !f.cartao_id) { setErro('Em qual cartão está? Se não souber, escolha "Não sabemos onde está" em "Onde está".'); return }
    const jSel = jobs.find((j) => j.id === f.job_id)
    if (novo && jSel && new Date(jSel.inicio) > new Date()) { setErro('Essa gravação ainda não aconteceu. O material só é registrado depois da gravação.'); return }
    if (!f.gravado_em) { setErro('Informe o dia e a hora da gravação.'); return }
    const dados = { ...f, gravado_em: new Date(f.gravado_em).toISOString(), link_entrega: f.link_entrega || null, job_id: f.job_id || null, cartao_id: f.cartao_id || null, responsavel_id: f.responsavel_id || null, atualizado_em: new Date().toISOString() }
    if (!novo && f.status !== m.status && f.status !== 'pendente' && eu.id !== f.responsavel_id) dados.conferido_por = eu.id
    const r = novo ? await supabase.from('materiais').insert(dados) : await supabase.from('materiais').update(dados).eq('id', m.id)
    if (r.error) { setErro(r.error.message); return }
    onFechar()
  }

  return (
    <div className="modal-fundo" onClick={onFechar}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
        <h2>{novo ? 'Registrar material' : 'Atualizar material'}</h2>
        <div className="form">
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Material<input required value={f.titulo} onChange={muda('titulo')} placeholder="Ex.: Fotos GCMS Rosário" /></label>
          <label className="campo">Tipo<select value={f.tipo} onChange={muda('tipo')}><option value="video">Vídeo</option><option value="audio">Áudio</option><option value="foto">Foto</option><option value="outro">Outro</option></select></label>
          <label className="campo">Agendamento (gravação)<select value={f.job_id} onChange={(e) => { const j = jobs.find((x) => x.id === e.target.value); setF({ ...f, job_id: e.target.value, gravado_em: j && !f.gravado_em ? paraLocal(j.inicio) : f.gravado_em }) }}><option value="">— escolha —</option>{jobs.map((j) => <option key={j.id} value={j.id}>{dataCurta(j.inicio)} · {j.titulo}</option>)}</select></label>
          <label className="campo">Gravado em<input type="datetime-local" value={f.gravado_em} onChange={muda('gravado_em')} /></label>
          <label className="campo">Cartão<select value={f.cartao_id} onChange={muda('cartao_id')}><option value="">—</option>{cartoes.map((c) => <option key={c.id} value={c.id}>{c.numero}</option>)}</select></label>
          <label className="campo">Tamanho<input value={f.tamanho} onChange={muda('tamanho')} placeholder="Ex.: 212 GB" /></label>
          <label className="campo">Onde está<select value={f.status} onChange={muda('status')}><option value="pendente">{f.tipo === 'audio' ? 'Pendente / mixando' : 'Pendente (só no cartão)'}</option><option value="nao_definido">❓ Não sabemos onde está</option><option value="hd">No HD</option><option value="drive">No HD + Drive</option><option value="entregue">Entregue / postado</option>{m.status === 'apagado' && <option value="apagado">Removido</option>}</select></label>
          <label className="campo">Qual HD<input value={f.hd} onChange={muda('hd')} placeholder="HD 1, HD 2, HD 3…" /></label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Link do Drive<input value={f.link_drive} onChange={muda('link_drive')} placeholder="https://drive.google.com/…" /></label>
          {f.status === 'entregue' && <label className="campo" style={{ gridColumn: '1 / -1' }}>Link enviado ao cliente<input value={f.link_entrega} onChange={muda('link_entrega')} placeholder="https://…" /></label>}
          <label className="campo">Responsável<select value={f.responsavel_id} onChange={muda('responsavel_id')}><option value="">—</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
        </div>
        {!!caminho.length && <div style={{ marginTop: 14 }}>
          <div className="rotulo" style={{ fontSize: 11, marginBottom: 6 }}>CAMINHO DO MATERIAL</div>
          <div className="caminho">{caminho.map((c) => <div key={c.id} className="caminho-passo"><span>{LOCAL[c.local]?.[0] || '•'}</span><div><b>{LOCAL[c.local]?.[1] || c.local}</b>{c.detalhe && <div className="sub" style={{ wordBreak: 'break-all' }}>{/^https?:/.test(c.detalhe) ? <a href={c.detalhe} target="_blank" rel="noreferrer">{c.detalhe}</a> : c.detalhe}</div>}<div className="sub">{quando(c.em)}{c.quem?.nome ? ' · ' + c.quem.nome.split(' ')[0] : ''}</div></div></div>)}</div>
        </div>}
        {m.entregue_em && <div className="conclui" style={{ marginTop: 14, gap: 8 }}>
          <b>Guarda depois da entrega</b>
          <div className="sub">Entregue em {dataCurta(m.entregue_em)} · guardamos até <b style={{ color: 'var(--ink)' }}>{diaBR(m.guardar_ate)}</b> ({pol.dias} dias).{m.cliente_avisado_em ? ` Cliente avisado em ${quando(m.cliente_avisado_em)} por ${m.cliente_aviso_via}.` : ' O cliente ainda não foi avisado.'}</div>
          {g && <span className={'pill ' + g.cls} style={{ alignSelf: 'flex-start' }}>{g.txt}</span>}
          {!m.apagado_em && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {!m.cliente_avisado_em && <><button type="button" className="btn peq" onClick={() => avisarCliente('WhatsApp')}>Avisar cliente pelo WhatsApp</button><button type="button" className="btn sec peq" onClick={() => avisarCliente('E-mail')}>Já avisei por e-mail</button><button type="button" className="btn sec peq" onClick={() => avisarCliente('Pessoalmente')}>Já avisei pessoalmente</button></>}
            {gestao && <button type="button" className="btn sec peq" onClick={remover} title={m.cliente_avisado_em ? '' : 'Avise o cliente primeiro'}>Registrar remoção do HD/Drive</button>}
          </div>}
        </div>}
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8, marginTop: 10 }}>{erro}</div>}
        <div className="acoes"><button type="button" className="btn sec" onClick={onFechar}>Fechar</button><button className="btn">Salvar</button></div>
      </form>
    </div>
  )
}

// Responder vários materiais de uma vez (ex.: câmeras diferentes no mesmo HD ou no mesmo Drive)
function LoteModal({ itens, eu, onFechar }) {
  const [f, setF] = useState({ status: 'drive', hd: '', link_drive: '', link_entrega: '' })
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function salvar(e) {
    e.preventDefault(); setErro('')
    if (f.status === 'hd' && !f.hd.trim()) return setErro('Informe em qual HD estão.')
    if (f.status === 'drive' && !f.link_drive.trim()) return setErro('Cole o link do Drive.')
    if (f.status === 'entregue' && !f.link_entrega.trim() && !f.link_drive.trim()) return setErro('Cole o link enviado ao cliente.')
    setSalvando(true)
    const agora = new Date().toISOString()
    for (const m of itens) {
      const d = { status: f.status, atualizado_em: agora }
      if (f.hd.trim()) d.hd = f.hd.trim()
      if (f.link_drive.trim()) d.link_drive = f.link_drive.trim()
      if (f.link_entrega.trim()) d.link_entrega = f.link_entrega.trim()
      if (m.status !== f.status && m.responsavel_id && m.responsavel_id !== eu.id) d.conferido_por = eu.id
      const { error } = await supabase.from('materiais').update(d).eq('id', m.id)
      if (error) { setSalvando(false); return setErro(`${m.titulo}: ${error.message}`) }
    }
    setSalvando(false); onFechar(true)
  }
  return (
    <div className="modal-fundo" onClick={() => onFechar(false)}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
        <h2>Responder {itens.length} materiais</h2>
        <div className="lote-lista">{itens.map((m) => <div key={m.id}>• <b>{m.titulo}</b> <span className="sub">{m.cartoes?.numero ? 'cartão ' + m.cartoes.numero + ' · ' : ''}{m.gravado_em ? quando(m.gravado_em) : ''}</span></div>)}</div>
        <div className="form">
          <label className="campo">Onde estão<select value={f.status} onChange={muda('status')}><option value="hd">No HD</option><option value="drive">No HD + Drive</option><option value="entregue">Entregue / postado</option></select></label>
          <label className="campo">Qual HD<input value={f.hd} onChange={muda('hd')} placeholder="HD 1, HD 2, HD 3…" /></label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Link do Drive<input value={f.link_drive} onChange={muda('link_drive')} placeholder="https://drive.google.com/…" /></label>
          {f.status === 'entregue' && <label className="campo" style={{ gridColumn: '1 / -1' }}>Link enviado ao cliente<input value={f.link_entrega} onChange={muda('link_entrega')} placeholder="https://…" /></label>}
        </div>
        <div className="sub" style={{ marginTop: 8 }}>O mesmo lugar vai para todos os selecionados. Cada um guarda no seu caminho quem respondeu e quando. Com o HD informado, os cartões são liberados. Campo vazio não apaga o que já estava preenchido.</div>
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8, marginTop: 10 }}>{erro}</div>}
        <div className="acoes"><button type="button" className="btn sec" onClick={() => onFechar(false)}>Cancelar</button><button className="btn" disabled={salvando}>{salvando ? 'Salvando…' : `Salvar nos ${itens.length}`}</button></div>
      </form>
    </div>
  )
}

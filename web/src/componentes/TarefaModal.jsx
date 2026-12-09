import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { dataCurta, hora, paraInput } from '../util'
import { Delegar, usePessoas } from './Delegar'
import { VIAS } from './PosProducao'

const CATS = { geral: 'Geral', job: 'Produção', backup: 'Backup', edicao: 'Edição', entrega: 'Entrega ao cliente', montagem: 'Montagem', manutencao: 'Manutenção', limpeza: 'Limpeza', social: 'Social media', cobranca: 'Cobrança' }
const quando = (d) => d ? `${dataCurta(d)} ${hora(d)}` : '—'

async function abrirAnexo(path) {
  const { data } = await supabase.storage.from('anexos').createSignedUrl(path, 3600)
  if (data?.signedUrl) window.open(data.signedUrl, '_blank')
}

// Janela da tarefa: tudo o que a pessoa precisa saber, atualizações com anexo e concluir
export default function TarefaModal({ id: idInicial, onFechar }) {
  const { perfil, gestao } = useSessao()
  const [id, setId] = useState(idInicial)
  const pessoas = usePessoas()
  const t = useDados(() => supabase.from('tarefas').select('*, jobs(id,titulo,inicio,fim,local_externo,espacos(nome)), quem:delegado_por(nome), feitoPor:concluida_por(nome), bloqueio:depende_de(titulo,status)').eq('id', id).single(), ['tarefas'], [id]).dados
  const notas = useDados(() => supabase.from('tarefa_notas').select('*, quem:autor(nome)').eq('tarefa_id', id).order('criado_em'), ['tarefa_notas'], [id]).dados || []
  const materiais = useDados(() => t?.job_id && t.categoria === 'backup' ? supabase.from('materiais').select('id,titulo,status,hd,link_drive').eq('job_id', t.job_id).order('titulo') : Promise.resolve({ data: [] }), ['materiais'], [t?.job_id, t?.categoria]).dados || []
  const refacoes = useDados(() => supabase.from('tarefas').select('id,titulo,status,criado_em').eq('refaz_de', id), ['tarefas'], [id]).dados || []
  const original = useDados(() => t?.refaz_de ? supabase.from('tarefas').select('id,titulo').eq('id', t.refaz_de).single() : Promise.resolve({ data: null }), ['tarefas'], [t?.refaz_de]).dados
  const [conc, setConc] = useState({ obs: '', link: '', via: 'WhatsApp', arquivo: null, mats: {} })
  const [devolver, setDevolver] = useState(null)
  const [agora, setAgora] = useState(new Date())
  useEffect(() => { const x = setInterval(() => setAgora(new Date()), 30000); return () => clearInterval(x) }, [])
  const [texto, setTexto] = useState('')
  const [arquivo, setArquivo] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const [concluindo, setConcluindo] = useState(false)
  const [nota, setNota] = useState('')
  const [ed, setEd] = useState(null)
  useEffect(() => { setEd(null); setConcluindo(false); setDevolver(null) }, [id])
  useEffect(() => { if (t && ed === null) setEd({ titulo: t.titulo, descricao: t.descricao || '', prazo: t.prazo ? paraInput(new Date(t.prazo)) : '' }) }, [t?.id])
  if (!t) return null

  const feita = t.status === 'feita'
  const travada = t.bloqueio && t.bloqueio.status !== 'feita'
  const atrasada = !feita && t.prazo && new Date(t.prazo) < new Date()

  async function enviar() {
    if (!texto.trim() && !arquivo) return
    setEnviando(true)
    let anexo_path = null, anexo_nome = null
    if (arquivo) {
      const limpo = arquivo.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-')
      anexo_path = `${t.id}/${Date.now()}-${limpo}`
      const { error } = await supabase.storage.from('anexos').upload(anexo_path, arquivo)
      if (error) { alertaErro(error.message); setEnviando(false); return }
      anexo_nome = arquivo.name
    }
    await supabase.from('tarefa_notas').insert({ tarefa_id: t.id, texto: texto.trim() || null, anexo_path, anexo_nome })
    if (t.status === 'a_fazer') await supabase.from('tarefas').update({ status: 'fazendo' }).eq('id', t.id)
    setTexto(''); setArquivo(null); setEnviando(false)
  }
  function alertaErro(m) { setTexto((x) => x + `\n[não consegui anexar: ${m}]`) }

  async function subir(arq) {
    const limpo = arq.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '-')
    const path = `${t.id}/${Date.now()}-${limpo}`
    const { error } = await supabase.storage.from('anexos').upload(path, arq)
    return error ? null : path
  }
  const faltaObs = conc.obs.trim().length < 3
  async function concluir() {
    if (faltaObs) return
    setEnviando(true)
    const quandoFez = new Date().toISOString()
    const anexo_path = conc.arquivo ? await subir(conc.arquivo) : null
    for (const [mid, v] of Object.entries(conc.mats)) {
      if (!v.onde?.trim()) continue
      const drive = /^https?:\/\//i.test(v.onde.trim())
      await supabase.from('materiais').update(drive ? { status: 'drive', link_drive: v.onde.trim() } : { status: 'hd', hd: v.onde.trim() }).eq('id', mid)
    }
    const linhas = [conc.obs.trim(), conc.link.trim() && 'Link: ' + conc.link.trim(), t.categoria === 'entrega' && 'Enviado por: ' + conc.via].filter(Boolean).join('\n')
    await supabase.from('tarefa_notas').insert({ tarefa_id: t.id, tipo: 'conclusao', texto: linhas, anexo_path, anexo_nome: conc.arquivo?.name || null })
    await supabase.from('tarefas').update({
      status: 'feita', concluida_em: quandoFez, concluida_por: perfil.id, nota: conc.obs.trim(), link: conc.link.trim() || t.link || null,
      ...(t.categoria === 'entrega' ? { entregue_via: conc.via, entregue_por: perfil.id } : {}),
    }).eq('id', t.id)
    if (t.espaco_id) {
      const { data: jj } = t.job_id ? await supabase.from('jobs').select('salas_extras').eq('id', t.job_id).single() : { data: null }
      const ids = [t.espaco_id, ...(jj?.salas_extras || [])]
      const quandoTxt = new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
      await supabase.from('espacos').update({ estado: 'padrao', estado_obs: `Pronta · ${perfil.nome?.split(' ')[0]} · ${quandoTxt}` }).in('id', ids)
    }
    setEnviando(false); setConcluindo(false)
  }
  async function devolverTarefa() {
    if (!devolver.motivo.trim()) return
    const { data: nova } = await supabase.from('tarefas').insert({
      titulo: 'Refazer: ' + t.titulo.replace(/^Refazer: /, ''), descricao: `${devolver.motivo.trim()}\n\n(Devolvida por ${perfil.nome?.split(' ')[0]}. Tarefa original: ${t.titulo})`,
      categoria: t.categoria, job_id: t.job_id, produto: t.produto, responsavel_id: devolver.quem || null, prazo: devolver.prazo ? new Date(devolver.prazo).toISOString() : null,
      status: 'a_fazer', prioridade: 1, refaz_de: t.id, delegado_por: perfil.id, delegado_em: new Date().toISOString(),
    }).select('id').single()
    await supabase.from('tarefa_notas').insert({ tarefa_id: t.id, tipo: 'devolvida', texto: 'Devolvida para refazer: ' + devolver.motivo.trim() })
    await supabase.from('tarefas').update({ devolvida_em: new Date().toISOString(), devolvida_por: perfil.id }).eq('id', t.id)
    setDevolver(null)
    if (nova?.id) setId(nova.id)
  }
  async function reabrir() { await supabase.from('tarefas').update({ status: 'a_fazer', concluida_em: null, concluida_por: null }).eq('id', t.id) }
  async function salvarEdicao() {
    await supabase.from('tarefas').update({ titulo: ed.titulo, descricao: ed.descricao || null, prazo: ed.prazo ? new Date(ed.prazo).toISOString() : null }).eq('id', t.id)
  }
  const mudou = ed && (ed.titulo !== t.titulo || ed.descricao !== (t.descricao || '') || ed.prazo !== (t.prazo ? paraInput(new Date(t.prazo)) : ''))

  return (
    <div className="modal-fundo" onClick={onFechar}>
      <div className="modal tarefa-modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="pill p-gry">{CATS[t.categoria] || t.categoria}</span>
          {feita ? <span className="pill p-grn">✓ Feita</span> : atrasada ? <span className="pill p-red">Atrasada</span> : travada ? <span className="pill p-gry">Esperando etapa anterior</span> : t.status === 'fazendo' ? <span className="pill p-amb">Em andamento</span> : <span className="pill p-blu">A fazer</span>}
          {t.produto && <span className="pill p-gry">{t.produto}</span>}
          <button className="btn sec peq" style={{ marginLeft: 'auto' }} onClick={onFechar} aria-label="Fechar">✕</button>
        </div>
        {gestao && ed ? <input className="tarefa-titulo" value={ed.titulo} onChange={(e) => setEd({ ...ed, titulo: e.target.value })} aria-label="Título" /> : <h2 style={{ margin: '4px 0 0', fontSize: 22, lineHeight: 1.25 }}>{t.titulo}</h2>}

        {original && <div className="pill p-amb" style={{ whiteSpace: 'normal', padding: '8px 12px' }}>↩ Refazer · veio da tarefa <button type="button" className="link-btn" onClick={() => setId(original.id)}>{original.titulo}</button>. O motivo está abaixo.</div>}
        {!!refacoes.length && <div className="pill p-gry" style={{ whiteSpace: 'normal', padding: '8px 12px' }}>Devolvida para refazer: {refacoes.map((r) => <button key={r.id} type="button" className="link-btn" style={{ marginLeft: 6 }} onClick={() => setId(r.id)}>{r.status === 'feita' ? '✓ ' : ''}{r.titulo}</button>)}</div>}
        <div className="tarefa-info">
          {t.jobs && <div><span className="sub">Evento</span><b>{t.jobs.titulo}</b><span className="sub">{dataCurta(t.jobs.inicio)} {hora(t.jobs.inicio)} · {t.jobs.local_externo || t.jobs.espacos?.nome || ''}</span></div>}
          <div><span className="sub">Quem faz</span><Delegar t={t} pessoas={pessoas} />{t.quem && <span className="sub">pedido por {t.quem.nome.split(' ')[0]}{t.delegado_em ? ' em ' + quando(t.delegado_em) : ''}</span>}</div>
          <div><span className="sub">Prazo</span>{gestao && ed ? <input type="datetime-local" value={ed.prazo} onChange={(e) => setEd({ ...ed, prazo: e.target.value })} aria-label="Prazo" /> : <b>{quando(t.prazo)}</b>}</div>
          {t.bloqueio && <div><span className="sub">Depende de</span><b>{t.bloqueio.titulo.replace(/ · .*$/, '')}</b><span className="sub">{t.bloqueio.status === 'feita' ? '✓ já foi feita' : 'ainda não foi feita'}</span></div>}
        </div>

        <div>
          <div className="rotulo" style={{ fontSize: 11, marginBottom: 4 }}>O QUE PRECISA SER FEITO</div>
          {gestao && ed
            ? <textarea rows={3} value={ed.descricao} onChange={(e) => setEd({ ...ed, descricao: e.target.value })} placeholder="Explique a tarefa: o que fazer, onde, como saber que terminou." />
            : <div style={{ whiteSpace: 'pre-wrap', fontSize: 14.5, lineHeight: 1.5 }}>{t.descricao || <span className="sub">Sem detalhes. Use as atualizações abaixo para perguntar.</span>}</div>}
          {mudou && <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}><button className="btn peq" onClick={salvarEdicao}>Salvar alterações</button></div>}
        </div>

        {!!materiais.length && (
          <div>
            <div className="rotulo" style={{ fontSize: 11, marginBottom: 4 }}>ARQUIVOS DESTE EVENTO</div>
            {materiais.map((m) => <div key={m.id} className="linha" style={{ fontSize: 13.5 }}><span style={{ flex: 1 }}>{m.titulo}</span>{m.hd || m.link_drive ? <span className="pill p-grn">{m.hd ? 'HD ' + m.hd : 'Drive'}</span> : <span className="pill p-red">? onde está</span>}</div>)}
            <Link to="/backups" className="sub" onClick={onFechar}>Informar onde está cada arquivo em Backups e cartões →</Link>
          </div>
        )}

        <div>
          <div className="rotulo" style={{ fontSize: 11, marginBottom: 4 }}>ATUALIZAÇÕES</div>
          {!notas.length && <div className="sub">Nenhuma ainda.</div>}
          {notas.map((n) => (
            <div key={n.id} className="nota" style={{ marginBottom: 6 }}>
              <div className="sub"><b style={{ color: 'var(--ink)' }}>{n.quem?.nome?.split(' ')[0] || '—'}</b> · {quando(n.criado_em)}</div>
              {n.texto && <div style={{ whiteSpace: 'pre-wrap', fontSize: 14 }}>{n.texto}</div>}
              {n.anexo_path && <button type="button" className="link-btn" onClick={() => abrirAnexo(n.anexo_path)}>📎 {n.anexo_nome}</button>}
            </div>
          ))}
          {!feita && !concluindo && <>
            <textarea rows={2} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escreva como está, uma dúvida, onde salvou, um link…" />
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 6 }}>
              <label className="btn sec peq" style={{ cursor: 'pointer' }}>📎 {arquivo ? arquivo.name.slice(0, 28) : 'Anexar arquivo'}<input type="file" hidden onChange={(e) => setArquivo(e.target.files?.[0] || null)} /></label>
              {arquivo && <button type="button" className="link-btn sub" onClick={() => setArquivo(null)}>tirar</button>}
              <button type="button" className="btn sec peq" style={{ marginLeft: 'auto' }} disabled={enviando || (!texto.trim() && !arquivo)} onClick={enviar}>{enviando ? 'Enviando…' : 'Enviar atualização'}</button>
            </div>
          </>}
        </div>

        {feita ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="pill p-grn" style={{ whiteSpace: 'normal', padding: '10px 12px' }}>
              ✓ Feita{t.feitoPor ? ' por ' + t.feitoPor.nome.split(' ')[0] : ''} em {quando(t.concluida_em)}{t.nota ? ` · ${t.nota}` : ''}{t.link && <> · <a href={t.link} target="_blank" rel="noreferrer">link ↗</a></>}
            </div>
            {devolver ? (
              <div className="conclui" style={{ borderColor: '#F04438', background: 'rgba(240,68,56,.07)' }}>
                <b>Devolver para refazer</b>
                <textarea rows={3} autoFocus value={devolver.motivo} onChange={(e) => setDevolver({ ...devolver, motivo: e.target.value })} placeholder="O que deu errado e o que precisa ser refeito" />
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <label className="sub" style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>Quem refaz<select className="delegar" value={devolver.quem} onChange={(e) => setDevolver({ ...devolver, quem: e.target.value })}><option value="">—</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
                  <label className="sub" style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>Até quando<input type="datetime-local" value={devolver.prazo} onChange={(e) => setDevolver({ ...devolver, prazo: e.target.value })} /></label>
                </div>
                <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}><button className="btn sec" onClick={() => setDevolver(null)}>Cancelar</button><button className="btn" style={{ background: '#F04438', color: '#fff' }} disabled={!devolver.motivo.trim()} onClick={devolverTarefa}>Devolver</button></div>
                <span className="sub">Cria uma nova tarefa “Refazer”, ligada a esta, e avisa a pessoa no dashboard.</span>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                {gestao && <button className="btn sec" style={{ color: '#FF9C94' }} onClick={() => setDevolver({ motivo: '', quem: t.responsavel_id || '', prazo: paraInput(new Date(Date.now() + 86400000)) })}>↩ Devolver para refazer</button>}
                <button className="btn sec" onClick={reabrir}>Reabrir</button>
              </div>
            )}
          </div>
        ) : concluindo ? (
          <div className="conclui">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
              <b>Registrar o que foi feito</b>
              <span className="sub">🕒 {agora.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })} · {agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · registrado automaticamente</span>
            </div>
            {!!materiais.length && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span className="sub">Onde ficou cada arquivo? Nome do HD ou link do Drive.</span>
                {materiais.map((m) => (
                  <label key={m.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 13.5 }}>
                    <span style={{ flex: 1, minWidth: 160 }}>{m.titulo}</span>
                    <input style={{ flex: 1, minWidth: 180 }} value={conc.mats[m.id]?.onde ?? (m.hd || m.link_drive || '')} onChange={(e) => setConc({ ...conc, mats: { ...conc.mats, [m.id]: { onde: e.target.value } } })} placeholder="HD Solaira 2  ou  https://drive…" aria-label={'Onde está ' + m.titulo} />
                  </label>
                ))}
              </div>
            )}
            <textarea rows={3} autoFocus value={conc.obs} onChange={(e) => setConc({ ...conc, obs: e.target.value })} placeholder={t.espaco_id ? 'Como ficou a sala? (obrigatório) Ex.: Estúdio 1 limpo, formação padrão, retorno e JBL no lugar' : 'O que foi feito? (obrigatório) Ex.: backup das 3 câmeras no HD Solaira 2, conferido'} />
            <input value={conc.link} onChange={(e) => setConc({ ...conc, link: e.target.value })} placeholder="Link (Drive, WeTransfer, YouTube…) · opcional" />
            {t.categoria === 'entrega' && <select className="delegar" value={conc.via} onChange={(e) => setConc({ ...conc, via: e.target.value })} aria-label="Como foi enviado">{VIAS.map((v) => <option key={v}>{v}</option>)}</select>}
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <label className="btn sec peq" style={{ cursor: 'pointer' }}>📎 {conc.arquivo ? conc.arquivo.name.slice(0, 28) : 'Anexar arquivo'}<input type="file" hidden onChange={(e) => setConc({ ...conc, arquivo: e.target.files?.[0] || null })} /></label>
              <span style={{ flex: 1 }} />
              <button className="btn sec" onClick={() => setConcluindo(false)}>Voltar</button>
              <button className="btn" disabled={faltaObs || enviando} style={{ background: '#12B76A', color: '#04210F' }} onClick={concluir}>{enviando ? 'Registrando…' : '✓ Concluir tarefa'}</button>
            </div>
          </div>
        ) : (
          <button className="btn" disabled={travada} onClick={() => setConcluindo(true)} style={{ background: travada ? undefined : '#F4F2EE', color: travada ? undefined : '#0B0C0E', minHeight: 50, fontSize: 16 }}>{travada ? 'Libera quando a etapa anterior for feita' : '▶ Fazer esta tarefa'}</button>
        )}
      </div>
    </div>
  )
}

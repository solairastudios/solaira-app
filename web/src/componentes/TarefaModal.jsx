import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { dataCurta, hora, paraInput } from '../util'
import { Delegar, usePessoas } from './Delegar'

const CATS = { geral: 'Geral', job: 'Produção', backup: 'Backup', edicao: 'Edição', entrega: 'Entrega ao cliente', montagem: 'Montagem', manutencao: 'Manutenção', limpeza: 'Limpeza', social: 'Social media', cobranca: 'Cobrança' }
const quando = (d) => d ? `${dataCurta(d)} ${hora(d)}` : '—'

async function abrirAnexo(path) {
  const { data } = await supabase.storage.from('anexos').createSignedUrl(path, 3600)
  if (data?.signedUrl) window.open(data.signedUrl, '_blank')
}

// Janela da tarefa: tudo o que a pessoa precisa saber, atualizações com anexo e concluir
export default function TarefaModal({ id, onFechar }) {
  const { perfil, gestao } = useSessao()
  const pessoas = usePessoas()
  const t = useDados(() => supabase.from('tarefas').select('*, jobs(id,titulo,inicio,fim,local_externo,espacos(nome)), quem:delegado_por(nome), feitoPor:concluida_por(nome), bloqueio:depende_de(titulo,status)').eq('id', id).single(), ['tarefas'], [id]).dados
  const notas = useDados(() => supabase.from('tarefa_notas').select('*, quem:autor(nome)').eq('tarefa_id', id).order('criado_em'), ['tarefa_notas'], [id]).dados || []
  const materiais = useDados(() => t?.job_id && t.categoria === 'backup' ? supabase.from('materiais').select('id,titulo,status,hd,link_drive').eq('job_id', t.job_id) : Promise.resolve({ data: [] }), ['materiais'], [t?.job_id, t?.categoria]).dados || []
  const [texto, setTexto] = useState('')
  const [arquivo, setArquivo] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const [concluindo, setConcluindo] = useState(false)
  const [nota, setNota] = useState('')
  const [ed, setEd] = useState(null)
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

  async function concluir() {
    const link = /^https?:\/\//i.test(nota.trim()) ? nota.trim() : t.link || null
    await supabase.from('tarefas').update({ status: 'feita', concluida_em: new Date().toISOString(), concluida_por: perfil.id, link, nota: link === nota.trim() ? t.nota : nota.trim() || t.nota || null }).eq('id', t.id)
    setConcluindo(false)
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
          {!feita && <>
            <textarea rows={2} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escreva como está, uma dúvida, onde salvou, um link…" />
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 6 }}>
              <label className="btn sec peq" style={{ cursor: 'pointer' }}>📎 {arquivo ? arquivo.name.slice(0, 28) : 'Anexar arquivo'}<input type="file" hidden onChange={(e) => setArquivo(e.target.files?.[0] || null)} /></label>
              {arquivo && <button type="button" className="link-btn sub" onClick={() => setArquivo(null)}>tirar</button>}
              <button type="button" className="btn sec peq" style={{ marginLeft: 'auto' }} disabled={enviando || (!texto.trim() && !arquivo)} onClick={enviar}>{enviando ? 'Enviando…' : 'Enviar atualização'}</button>
            </div>
          </>}
        </div>

        {feita ? (
          <div className="pill p-grn" style={{ whiteSpace: 'normal', padding: '10px 12px', display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
            <span>Feita{t.feitoPor ? ' por ' + t.feitoPor.nome.split(' ')[0] : ''} em {quando(t.concluida_em)}{t.nota ? ` · ${t.nota}` : ''}{t.link && <> · <a href={t.link} target="_blank" rel="noreferrer">link ↗</a></>}</span>
            <button className="btn sec peq" onClick={reabrir}>Reabrir</button>
          </div>
        ) : concluindo ? (
          <div className="conclui">
            <b>Concluir a tarefa</b>
            <input autoFocus value={nota} onChange={(e) => setNota(e.target.value)} placeholder="O que foi feito, onde ficou ou o link (opcional)" />
            <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}><button className="btn sec" onClick={() => setConcluindo(false)}>Voltar</button><button className="btn" style={{ background: '#12B76A', color: '#04210F' }} onClick={concluir}>✓ Confirmar: já fiz</button></div>
          </div>
        ) : (
          <button className="btn" disabled={travada} onClick={() => setConcluindo(true)} style={{ background: travada ? undefined : '#12B76A', color: travada ? undefined : '#04210F', minHeight: 50, fontSize: 16 }}>{travada ? 'Libera quando a etapa anterior for feita' : '✓ Já fiz esta tarefa'}</button>
        )}
      </div>
    </div>
  )
}

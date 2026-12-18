import RegistroTeatro from './RegistroTeatro'
import { TermoDoJob } from './TermoAcustica'
import { DemandasDoJob } from './Demandas'
import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { DIAS, dataCurta, hora, mapa, TIPOS_JOB } from '../util'
import Checklist from './Checklist'
import TarefaModal from './TarefaModal'
import { APOIO } from './JobModal'
import { BotaoCampo, RegistrosCampo } from './Campo'
import { CarimboAgendamento } from './Historico'

const CATS = { backup: 'Backup', edicao: 'Edição', entrega: 'Entrega', job: 'Produção', limpeza: 'Sala', social: 'Social media', geral: 'Geral' }
const diaLongo = (d) => { const x = new Date(d); return `${['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'][x.getDay()]}, ${x.getDate()}/${String(x.getMonth() + 1).padStart(2, '0')}` }
const zap = (t) => { let n = (t || '').replace(/\D/g, ''); if (!n) return null; if (!n.startsWith('55')) n = '55' + n; return `https://wa.me/${n}` }

// Tudo sobre um evento, para consultar (e o botão para editar)
export default function EventoModal({ id, onEditar, onFechar }) {
  const j = useDados(() => supabase.from('jobs').select('*, clientes(nome,telefone), contato:contato_id(nome,cargo,telefone,email), espacos(nome,tipo,cor), job_equipe(perfil_id, perfis(nome,cor,funcao)), job_fornecedores(id,nome,funcao,observacao,confirmado), prep:preparo_por(nome)').eq('id', id).single(), ['jobs', 'job_equipe', 'job_fornecedores'], [id]).dados
  const espacos = useDados(() => supabase.from('espacos').select('id,nome'), ['espacos']).dados || []
  const equips = useDados(() => supabase.from('equipamentos').select('id,nome,situacao,fora_destino'), ['equipamentos']).dados || []
  const tarefas = useDados(() => supabase.from('tarefas').select('id,titulo,categoria,status,prazo,produto,resp:responsavel_id(nome)').eq('job_id', id).order('prazo', { nullsFirst: false }), ['tarefas'], [id]).dados || []
  const cartoes = useDados(() => supabase.from('cartoes').select('numero,camera,status,capacidade').eq('job_id', id).order('numero'), ['cartoes'], [id]).dados || []
  const [tarefa, setTarefa] = useState(null)
  if (!j) return null

  const externo = j.espacos?.tipo === 'externo'
  const extras = (j.salas_extras || []).map((x) => espacos.find((e) => e.id === x)?.nome).filter(Boolean)
  const eqs = (j.equipamentos || []).map((x) => equips.find((e) => e.id === x)).filter(Boolean)
  const abertas = tarefas.filter((t) => t.status !== 'feita')
  const tel = j.contato?.telefone || j.clientes?.telefone

  return (
    <div className="modal-fundo" onClick={onFechar}>
      <div className="modal evento-modal" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="pill" style={{ background: j.espacos?.cor || '#D9488A', color: '#fff' }}>{externo ? 'EXTERNO' : (j.espacos?.nome || '').toUpperCase()}</span>
          <span className="pill p-gry">{TIPOS_JOB[j.tipo] || j.tipo}</span>
          {j.equipe_toda && <span className="pill" style={{ background: '#D9488A', color: '#fff' }}>EQUIPE TODA</span>}
          {j.de_parceiro && <span className="pill p-blu">PARCEIRO · PARCERIA DE UTILIZAÇÃO</span>}
          {j.status === 'aguardando_aprovacao' && <span className="pill p-amb">PRÉ-RESERVA · AGUARDANDO APROVAÇÃO</span>}
          <button className="btn sec peq" style={{ marginLeft: 'auto' }} onClick={onFechar} aria-label="Fechar">✕</button>
        </div>
        <div>
          <h2 style={{ margin: 0, fontSize: 26, lineHeight: 1.2, letterSpacing: -.5 }}>{j.titulo}</h2>
          <div className="sub" style={{ fontSize: 14.5, marginTop: 4 }}>{diaLongo(j.inicio)}{j.de_parceiro ? (j.cliente_parceiro ? ' · cliente: ' + j.cliente_parceiro : '') : j.clientes?.nome ? ' · ' + j.clientes.nome : ''}</div>
          <div className="sub" style={{ marginTop: 2 }}>Produção: <b style={{ color: 'var(--ink)' }}>{j.produtora || 'Solaira Produções Artísticas e Musicais Ltda'}</b>{j.de_parceiro && j.produtora_cnpj ? ' · CNPJ ' + j.produtora_cnpj : ''}</div>
          <CarimboAgendamento job={j} />
        </div>

        <div className="evento-horas">
          {j.montagem_inicio && <div><span>CHEGADA</span><b>{hora(j.montagem_inicio)}</b></div>}
          <div className="forte"><span>INÍCIO</span><b>{hora(j.inicio)}</b></div>
          <div><span>FIM</span><b>{hora(j.fim)}</b></div>
          {j.prep && <div><span>PREPARA A SALA</span><b style={{ fontSize: 15 }}>{j.prep.nome.split(' ')[0]}</b></div>}
        </div>

        <div className="tarefa-info">
          <div><span className="sub">Onde</span>
            {j.local_externo ? <a href={mapa(j.local_externo)} target="_blank" rel="noreferrer" style={{ color: 'var(--ink)', fontWeight: 700 }}>{j.local_externo}</a> : <b>{j.espacos?.nome}</b>}
            {!!extras.length && <span className="sub">também usa {extras.join(' e ')}</span>}
          </div>
          {(j.contato || j.clientes) && <div><span className="sub">Contato do cliente</span><b>{j.contato?.nome || j.clientes?.nome}</b>{j.contato?.cargo && <span className="sub">{j.contato.cargo}</span>}
            <span style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
              {tel && <a className="btn sec peq" href={`tel:${tel.replace(/\D/g, '')}`}>Ligar</a>}
              {zap(tel) && <a className="btn sec peq" href={zap(tel)} target="_blank" rel="noreferrer">WhatsApp</a>}
              {!tel && <span className="sub">sem telefone cadastrado</span>}
            </span>
          </div>}
        </div>

        {j.de_parceiro && <TermoDoJob job={j} />}

        {!!j.job_equipe?.length && (
          <div><div className="rotulo" style={{ fontSize: 11, marginBottom: 6 }}>EQUIPE</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{j.job_equipe.map((e) => <span key={e.perfil_id} className="pill p-gry" style={{ padding: '6px 10px' }}><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 9, background: e.perfis?.cor || '#888', marginRight: 6 }} />{e.perfis?.nome}</span>)}</div>
          </div>
        )}

        {!!j.job_fornecedores?.length && (
          <div><div className="rotulo" style={{ fontSize: 11, marginBottom: 6 }}>FORNECEDORES</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>{j.job_fornecedores.map((x) => <div key={x.id} style={{ fontSize: 14 }}><b>{x.nome}</b>{x.funcao ? ` · ${x.funcao}` : ''} <span className={'pill ' + (x.confirmado ? 'p-grn' : 'p-amb')}>{x.confirmado ? 'confirmado' : 'a confirmar'}</span>{x.observacao && <div className="sub">{x.observacao}</div>}</div>)}</div>
          </div>
        )}

        {(j.necessidades || j.observacoes) && (
          <div><div className="rotulo" style={{ fontSize: 11, marginBottom: 6 }}>O QUE VAMOS FAZER E USAR</div>
            {j.necessidades && <div style={{ whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.55 }}>{j.necessidades}</div>}
            {j.observacoes && <div style={{ whiteSpace: 'pre-wrap', fontSize: 13.5, lineHeight: 1.55, color: 'var(--muted2)', marginTop: 8 }}>{j.observacoes}</div>}
          </div>
        )}

        {(!!eqs.length || !!cartoes.length || !!(j.apoio || []).length) && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            {!!eqs.length && <div><div className="rotulo" style={{ fontSize: 11, marginBottom: 6 }}>EQUIPAMENTOS</div>{eqs.map((e) => <div key={e.id} style={{ fontSize: 13.5 }}>{e.nome}{e.situacao === 'fora' && <span className="pill p-red" style={{ marginLeft: 6 }}>fora{e.fora_destino ? ' · ' + e.fora_destino : ''}</span>}</div>)}</div>}
            {!!cartoes.length && <div><div className="rotulo" style={{ fontSize: 11, marginBottom: 6 }}>CARTÕES</div>{cartoes.map((c) => <div key={c.numero} style={{ fontSize: 13.5 }}><b>{c.numero}</b> · {c.camera || '—'} {c.status === 'sem_backup' && <span className="pill p-red">sem backup</span>}</div>)}</div>}
            {!!(j.apoio || []).length && <div><div className="rotulo" style={{ fontSize: 11, marginBottom: 6 }}>RECEPÇÃO E APOIO</div>{j.apoio.map((a) => <div key={a} style={{ fontSize: 13.5 }}>{APOIO[a] || a}</div>)}</div>}
          </div>
        )}

        <div><div className="rotulo" style={{ fontSize: 11, marginBottom: 6 }}>CHECKLIST</div><Checklist jobId={j.id} /></div>

        <RegistrosCampo jobId={j.id} />
        {!!tarefas.length && (
          <div><div className="rotulo" style={{ fontSize: 11, marginBottom: 4 }}>TAREFAS DESTE EVENTO · {abertas.length} PENDENTE{abertas.length === 1 ? '' : 'S'}</div>
            {tarefas.map((t) => {
              const atrasada = t.status !== 'feita' && t.prazo && new Date(t.prazo) < new Date()
              return (
                <button key={t.id} type="button" className="busca-item" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} onClick={() => setTarefa(t.id)}>
                  <span className={'pill ' + (t.status === 'feita' ? 'p-grn' : atrasada ? 'p-red' : 'p-gry')} style={{ flex: 'none' }}>{t.status === 'feita' ? '✓' : CATS[t.categoria] || t.categoria}</span>
                  <span style={{ flex: 1, textDecoration: t.status === 'feita' ? 'line-through' : undefined, opacity: t.status === 'feita' ? .6 : 1 }}>{t.titulo.replace(/ · .*$/, '')}</span>
                  <span className="sub" style={{ whiteSpace: 'nowrap' }}>{t.resp?.nome?.split(' ')[0] || 'sem resp.'}{t.prazo ? ' · ' + DIAS[new Date(t.prazo).getDay()] + ' ' + dataCurta(t.prazo) : ''}</span>
                </button>
              )
            })}
          </div>
        )}

        <DemandasDoJob job={j} />
        <RegistroTeatro job={j} />
        <div className="acoes">
          <button className="btn sec" onClick={onFechar}>Fechar</button>
          <BotaoCampo jobId={j.id} titulo={j.titulo} />
          <button className="btn" onClick={() => onEditar(j)}>Editar agendamento</button>
        </div>
      </div>
      {tarefa && <TarefaModal id={tarefa} onFechar={() => setTarefa(null)} />}
    </div>
  )
}

import { useRef, useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { dataCurta, hora, MESES, TIPOS_JOB } from '../util'

const SOLAIRA = 'Solaira Audiovisual'
const fmtH = (h) => (h ? h.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' h' : '—')

// Relatório mensal: horas de uso de cada sala, por produtora (Solaira e cada parceiro). Só gestão.
export default function UsoEstudio() {
  const hoje = new Date()
  const [mes, setMes] = useState(new Date(hoje.getFullYear(), hoje.getMonth(), 1))
  const [comMontagem, setComMontagem] = useState(true)
  const [aberto, setAberto] = useState(null)
  const [gerando, setGerando] = useState(false)
  const folha = useRef(null)
  const ini = mes, fim = new Date(mes.getFullYear(), mes.getMonth() + 1, 1)
  const espacos = useDados(() => supabase.from('espacos').select('id,nome,tipo,ordem').order('ordem'), ['espacos']).dados || []
  const jobs = useDados(() => supabase.from('jobs').select('id,titulo,tipo,status,inicio,fim,montagem_inicio,espaco_id,salas_extras,produtora,produtora_cnpj,de_parceiro,cliente_parceiro,clientes(nome)')
    .neq('status', 'cancelado').gte('inicio', ini.toISOString()).lt('inicio', fim.toISOString()).order('inicio'), ['jobs'], [ini.getTime()]).dados || []
  const nomeMes = `${MESES[mes.getMonth()]} de ${mes.getFullYear()}`

  const salas = espacos.filter((e) => e.tipo === 'sala')
  const usos = []
  for (const j of jobs) {
    if (j.tipo === 'pessoal' || j.status === 'aguardando_aprovacao') continue
    const comeco = comMontagem && j.montagem_inicio && new Date(j.montagem_inicio) < new Date(j.inicio) ? new Date(j.montagem_inicio) : new Date(j.inicio)
    const horas = Math.max(0, (new Date(j.fim) - comeco) / 3600000)
    const ids = [...new Set([j.espaco_id, ...(j.salas_extras || [])])].filter((id) => salas.some((s) => s.id === id))
    for (const id of ids) usos.push({ j, sala: id, horas, comeco, produtora: j.produtora || SOLAIRA })
  }
  const produtoras = [...new Set(usos.map((u) => u.produtora))].sort((a, b) => (a === SOLAIRA ? -1 : b === SOLAIRA ? 1 : a.localeCompare(b, 'pt-BR')))
  const colunas = salas.filter((s) => usos.some((u) => u.sala === s.id))
  const soma = (f) => usos.filter(f).reduce((t, u) => t + u.horas, 0)
  const cnpjDe = (p) => jobs.find((j) => j.produtora === p)?.produtora_cnpj

  function csv() {
    const linhas = [['Mês', 'Produtora', 'CNPJ', 'Parceiro?', 'Data', 'Início', 'Fim', 'Sala', 'Horas', 'Agendamento', 'Tipo', 'Cliente']]
    for (const u of usos) linhas.push([nomeMes, u.produtora, u.j.produtora_cnpj || '', u.j.de_parceiro ? 'sim' : 'não', u.comeco.toLocaleDateString('pt-BR'), hora(u.comeco), hora(u.j.fim), salas.find((s) => s.id === u.sala)?.nome || '', u.horas.toFixed(2).replace('.', ','), u.j.titulo, TIPOS_JOB[u.j.tipo] || u.j.tipo, u.j.cliente_parceiro || u.j.clientes?.nome || ''])
    const txt = '﻿' + linhas.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = `Uso do estudio ${MESES[mes.getMonth()]} ${mes.getFullYear()}.csv`; a.click()
  }
  async function pdf() {
    setGerando(true)
    const html2pdf = (await import('html2pdf.js')).default
    await html2pdf().set({ margin: 12, filename: `Uso do estudio ${MESES[mes.getMonth()]} ${mes.getFullYear()}.pdf`, html2canvas: { scale: 2, backgroundColor: '#ffffff' }, jsPDF: { unit: 'mm', format: 'a4' }, pagebreak: { avoid: ['tr'] } }).from(folha.current).save()
    setGerando(false)
  }

  return (
    <>
      <div className="topo">
        <div><div className="sub">Horas de uso de cada sala, por produtora</div><h1>Uso do estúdio · {nomeMes}</h1></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn sec" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))} aria-label="Mês anterior">‹</button>
          <button className="btn sec" onClick={() => setMes(new Date(hoje.getFullYear(), hoje.getMonth(), 1))}>Este mês</button>
          <button className="btn sec" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))} aria-label="Próximo mês">›</button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <div className="seg">
          <button className={'btn peq ' + (comMontagem ? '' : 'sec')} onClick={() => setComMontagem(true)}>Com montagem</button>
          <button className={'btn peq ' + (!comMontagem ? '' : 'sec')} onClick={() => setComMontagem(false)}>Só o horário do evento</button>
        </div>
        <span style={{ flex: 1 }} />
        <button className="btn sec peq" disabled={!usos.length} onClick={csv}>Baixar planilha (CSV)</button>
        <button className="btn peq" disabled={!usos.length || gerando} onClick={pdf}>{gerando ? 'Gerando…' : '📄 Baixar PDF'}</button>
      </div>

      <div className="grade-kpi" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
        <div className="card" style={{ padding: '12px 16px' }}><div className="sub">Total no mês</div><b style={{ fontSize: 26 }}>{fmtH(soma(() => true))}</b></div>
        <div className="card" style={{ padding: '12px 16px' }}><div className="sub">Solaira Audiovisual</div><b style={{ fontSize: 26 }}>{fmtH(soma((u) => !u.j.de_parceiro))}</b></div>
        <div className="card" style={{ padding: '12px 16px' }}><div className="sub">Parceiros</div><b style={{ fontSize: 26 }}>{fmtH(soma((u) => u.j.de_parceiro))}</b></div>
      </div>

      <div className="card" style={{ overflowX: 'auto' }}>
        {!usos.length && <div className="vazio">Nenhum uso de sala em {nomeMes}.</div>}
        {!!usos.length && (
          <table className="tabela">
            <thead><tr><th>Produtora</th>{colunas.map((s) => <th key={s.id} style={{ textAlign: 'right' }}>{s.nome}</th>)}<th style={{ textAlign: 'right' }}>Total</th><th></th></tr></thead>
            <tbody>
              {produtoras.map((p) => (
                <tr key={p} className="linha-clicavel" onClick={() => setAberto(aberto === p ? null : p)}>
                  <td><b>{p}</b>{p === SOLAIRA ? <div className="sub">produção própria</div> : <div className="sub">parceiro{cnpjDe(p) ? ' · CNPJ ' + cnpjDe(p) : ''}</div>}</td>
                  {colunas.map((s) => <td key={s.id} style={{ textAlign: 'right' }}>{fmtH(soma((u) => u.produtora === p && u.sala === s.id))}</td>)}
                  <td style={{ textAlign: 'right', fontWeight: 800 }}>{fmtH(soma((u) => u.produtora === p))}</td>
                  <td style={{ textAlign: 'right' }}><span className="sub">{aberto === p ? 'fechar' : 'detalhar'}</span></td>
                </tr>
              ))}
              <tr><td><b>Total</b></td>{colunas.map((s) => <td key={s.id} style={{ textAlign: 'right', fontWeight: 800 }}>{fmtH(soma((u) => u.sala === s.id))}</td>)}<td style={{ textAlign: 'right', fontWeight: 800 }}>{fmtH(soma(() => true))}</td><td /></tr>
            </tbody>
          </table>
        )}
      </div>

      {aberto && (
        <div className="card" style={{ overflowX: 'auto' }}>
          <h2>{aberto} · detalhado</h2>
          <Detalhe usos={usos.filter((u) => u.produtora === aberto)} salas={salas} />
        </div>
      )}
      <div className="sub">Conta cada sala usada pelo agendamento (salas extras também). {comMontagem ? 'Inclui o tempo de montagem antes do evento.' : 'Considera só do início ao fim do evento.'} Pré-reservas ainda não aprovadas, cancelados e compromissos pessoais ficam de fora.</div>

      {/* versão para o PDF */}
      <div style={{ position: 'fixed', left: -10000, top: 0 }}>
        <div ref={folha} style={{ width: 700, boxSizing: 'border-box', background: '#fff', color: '#111', fontFamily: 'Inter, sans-serif', padding: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderBottom: '2px solid #111', paddingBottom: 8 }}>
            <div><div style={{ fontSize: 10, letterSpacing: 1.5, color: '#666', fontWeight: 700 }}>RELATÓRIO DE USO DO ESTÚDIO</div><div style={{ fontSize: 22, fontWeight: 800 }}>{nomeMes}</div></div>
            <div style={{ textAlign: 'right' }}><div style={{ fontSize: 24, fontWeight: 800, letterSpacing: -1 }}>solaira</div><div style={{ fontSize: 9 }}>produtora audiovisual</div></div>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 14, fontSize: 11.5 }}>
            <thead><tr style={{ background: '#111', color: '#fff' }}><th style={{ textAlign: 'left', padding: 6 }}>Produtora</th>{colunas.map((s) => <th key={s.id} style={{ textAlign: 'right', padding: 6 }}>{s.nome}</th>)}<th style={{ textAlign: 'right', padding: 6 }}>Total</th></tr></thead>
            <tbody>
              {produtoras.map((p) => <tr key={p} style={{ borderBottom: '1px solid #ddd' }}><td style={{ padding: 6 }}><b>{p}</b>{cnpjDe(p) ? <div style={{ color: '#666' }}>CNPJ {cnpjDe(p)}</div> : null}</td>{colunas.map((s) => <td key={s.id} style={{ textAlign: 'right', padding: 6 }}>{fmtH(soma((u) => u.produtora === p && u.sala === s.id))}</td>)}<td style={{ textAlign: 'right', padding: 6, fontWeight: 800 }}>{fmtH(soma((u) => u.produtora === p))}</td></tr>)}
              <tr><td style={{ padding: 6 }}><b>Total</b></td>{colunas.map((s) => <td key={s.id} style={{ textAlign: 'right', padding: 6, fontWeight: 800 }}>{fmtH(soma((u) => u.sala === s.id))}</td>)}<td style={{ textAlign: 'right', padding: 6, fontWeight: 800 }}>{fmtH(soma(() => true))}</td></tr>
            </tbody>
          </table>
          {produtoras.map((p) => (
            <div key={p} style={{ marginTop: 18 }}>
              <div style={{ fontSize: 13, fontWeight: 800, borderBottom: '1px solid #111', paddingBottom: 3 }}>{p}</div>
              <Detalhe usos={usos.filter((u) => u.produtora === p)} salas={salas} pdf />
            </div>
          ))}
          <div style={{ marginTop: 14, fontSize: 9.5, color: '#666' }}>{comMontagem ? 'Horas contadas desde a montagem até o fim de cada agendamento.' : 'Horas contadas do início ao fim de cada agendamento.'} Gerado em {new Date().toLocaleDateString('pt-BR')}.</div>
        </div>
      </div>
    </>
  )
}

function Detalhe({ usos, salas, pdf }) {
  const td = pdf ? { padding: '4px 6px', borderBottom: '1px solid #eee', fontSize: 11 } : {}
  return (
    <table className={pdf ? '' : 'tabela'} style={pdf ? { width: '100%', borderCollapse: 'collapse' } : undefined}>
      <thead><tr>{['Data', 'Horário', 'Sala', 'Agendamento', 'Cliente', 'Horas'].map((h, i) => <th key={h} style={{ ...td, textAlign: i === 5 ? 'right' : 'left', fontWeight: 700 }}>{h}</th>)}</tr></thead>
      <tbody>{usos.map((u, i) => (
        <tr key={i}>
          <td style={td}>{dataCurta(u.comeco)}</td>
          <td style={td}>{hora(u.comeco)}–{hora(u.j.fim)}</td>
          <td style={td}>{salas.find((s) => s.id === u.sala)?.nome}</td>
          <td style={td}>{u.j.titulo}<span style={{ color: '#888' }}> · {TIPOS_JOB[u.j.tipo] || u.j.tipo}</span></td>
          <td style={td}>{u.j.cliente_parceiro || u.j.clientes?.nome || '—'}</td>
          <td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>{u.horas.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h</td>
        </tr>
      ))}</tbody>
    </table>
  )
}

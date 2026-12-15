import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { PADRAO_ENSAIO } from './JobModal'
import Estudio3, { ILUMINACAO } from './Estudio3'
import { useSessao } from '../sessao'
import { paraInput, dataCurta, hora, regra22h, MSG_BARULHO_22H, MSG_APROVACAO_22H } from '../util'
import { brl } from '../paginas/Fornecedores'

const TIPOS_PARCEIRO = { gravacao_audio: 'Gravação de áudio', mixagem: 'Mixagem', ensaio: 'Ensaio', podcast: 'Podcast', gravacao_video: 'Gravação de vídeo', outro: 'Outro' }

const MARCA_ACUSTICA = 'Ciente: sem proteção acústica nas janelas, a bateria não pode ser usada.'
// Agendamento feito por um parceiro: só sala, horário, equipamentos (com a taxa única) e observações
export default function JobParceiro({ job, espacos, onFechar }) {
  const novo = !job?.id
  const { perfil, parceriaAte } = useSessao()
  const empresa = (perfil?.empresa || '').trim()
  const agora = new Date(); agora.setMinutes(0, 0, 0); agora.setHours(agora.getHours() + 1)
  const salas = espacos.filter((e) => e.tipo === 'sala')
  const [f, setF] = useState({
    titulo: job?.titulo || '', tipo: TIPOS_PARCEIRO[job?.tipo] ? job.tipo : 'gravacao_audio',
    espaco_id: job?.espaco_id || salas.find((s) => !s.nome.startsWith('Estúdio inteiro'))?.id || '',
    inicio: paraInput(job?.inicio || agora), fim: paraInput(job?.fim || new Date(agora.getTime() + 3 * 3600000)),
    equipamentos: job?.equipamentos || [], observacoes: job?.observacoes || '', cliente_parceiro: job?.cliente_parceiro || '',
    fundo_infinito: '', fundo_pintado: null, salas_extras: job?.salas_extras || [],
  })
  const [taxa, setTaxa] = useState(90)
  useEffect(() => { supabase.from('configuracoes').select('valor').eq('chave', 'taxa_locacao_parceiro').maybeSingle().then(({ data }) => { if (data?.valor?.valor != null) setTaxa(Number(data.valor.valor)) }) }, [])
  useEffect(() => { if (job?.id) supabase.from('jobs').select('observacoes,cliente_parceiro,fundo_infinito,fundo_pintado').eq('id', job.id).single().then(({ data }) => data && setF((x) => ({ ...x, observacoes: data.observacoes || '', cliente_parceiro: data.cliente_parceiro || '', fundo_infinito: data.fundo_infinito || '', fundo_pintado: data.fundo_pintado ?? null }))) }, [job?.id])
  const [equips, setEquips] = useState([])
  const [ocup, setOcup] = useState([])
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  useEffect(() => { supabase.from('equipamentos').select('id,nome,categoria,situacao,fora_destino,cobra_locacao,preco_locacao,alto_volume,de_banda').order('nome').then(({ data }) => setEquips(data || [])) }, [])
  useEffect(() => {
    if (!f.inicio || !f.fim) return
    supabase.rpc('agenda_ocupacao', { de: new Date(f.inicio).toISOString(), ate: new Date(f.fim).toISOString() }).then(({ data }) => setOcup((data || []).filter((j) => j.id !== job?.id)))
  }, [f.inicio, f.fim])
  const [ciente, setCiente] = useState(false)
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.value })
  // câmera fica de fora para o parceiro (câmera e cartões são da operação da Solaira)
  const idE1 = espacos.find((e) => e.nome === 'Estúdio 1')?.id
  const idMix = espacos.find((e) => e.nome === 'Sala de mixagem')?.id
  const usaE1 = f.espaco_id === idE1 || f.salas_extras.includes(idE1)
  const daBanda = (e) => e.de_banda || PADRAO_ENSAIO.includes(e.nome)
  const inclusosE1 = usaE1 && ['ensaio', 'gravacao_audio'].includes(f.tipo) ? equips.filter(daBanda) : []
  const usaBateria = [...inclusosE1, ...equips.filter((e) => f.equipamentos.includes(e.id))].some((e) => /bateria/i.test(e.nome))
  const paraParceiro = equips.filter((e) => !['Câmeras', 'Lentes'].includes(e.categoria) && !daBanda(e))
  const fixos = paraParceiro.filter((e) => !e.cobra_locacao), locacao = paraParceiro.filter((e) => e.cobra_locacao)
  const escolhidosLoc = locacao.filter((e) => f.equipamentos.includes(e.id))
  const idInteiro = espacos.find((e) => e.nome?.startsWith('Estúdio inteiro'))?.id
  const usaE3 = f.espaco_id === espacos.find((e) => e.nome === 'Estúdio 3')?.id
  const usa = (j, id) => j.espaco_id === id || (j.salas_extras || []).includes(id) || j.espaco_id === idInteiro || id === idInteiro
  const choqueSala = ocup.find((j) => usa(j, f.espaco_id))
  const e1Livre = idE1 && !ocup.some((j) => usa(j, idE1))
  const choqueE1 = f.salas_extras.includes(idE1) && !e1Livre
  const ocupados = new Set(ocup.flatMap((j) => j.equipamentos || []))
  const marcar = (id) => setF({ ...f, equipamentos: f.equipamentos.includes(id) ? f.equipamentos.filter((x) => x !== id) : [...f.equipamentos, id] })
  const chip = (e) => {
    const on = f.equipamentos.includes(e.id), ocupado = ocupados.has(e.id), fora = e.situacao === 'fora'
    return <button type="button" key={e.id} disabled={ocupado && !on} className={'btn peq ' + (on ? '' : 'sec')} onClick={() => marcar(e.id)} title={ocupado ? 'Já reservado nesse horário' : fora ? 'Fora do estúdio agora' : ''}>
      {on ? '✓ ' : '+ '}{e.nome}{ocupado ? ' · reservado' : fora ? ' · fora agora' : ''}
    </button>
  }
  async function salvar(ev) {
    ev.preventDefault(); setErro('')
    if (!f.cliente_parceiro.trim()) return setErro('Diga quem é o cliente desse trabalho.')
    if (choqueE1) return setErro('O Estúdio 1 não está livre nesse horário.')
    if (usaBateria && !ciente) return setErro('Para usar a bateria, confirme que está ciente do aviso sobre a proteção acústica das janelas.')
    if (new Date(f.fim) <= new Date(f.inicio)) return setErro('O fim precisa ser depois do início.')
    if (regra22h(f, espacos, equips) === 'bloqueio') return setErro(MSG_BARULHO_22H)
    if (usaE3 && f.fundo_infinito && f.fundo_pintado == null) return setErro('Diga se o fundo infinito já está pintado.')
    if (parceriaAte && f.inicio.slice(0, 10) > parceriaAte) return setErro(`Não é possível agendar depois de ${new Date(parceriaAte + 'T12:00').toLocaleDateString('pt-BR')}.`)
    if (choqueSala) return setErro(`Essa sala já está ocupada das ${hora(choqueSala.inicio)} às ${hora(choqueSala.fim)}. Escolha outro horário ou outra sala.`)
    const ocupadoAgora = f.equipamentos.find((id) => ocupados.has(id))
    if (ocupadoAgora) return setErro(`${equips.find((e) => e.id === ocupadoAgora)?.nome} já está reservado nesse horário.`)
    setSalvando(true)
    const titulo = `${TIPOS_PARCEIRO[f.tipo] || 'Agendamento'} · ${f.cliente_parceiro.trim()}`
    const equipamentosFinal = [...new Set([...f.equipamentos.filter((id) => !equips.find((e) => e.id === id && daBanda(e))), ...inclusosE1.map((e) => e.id)])]
    const dados = { titulo, tipo: f.tipo, espaco_id: f.espaco_id, inicio: new Date(f.inicio).toISOString(), fim: new Date(f.fim).toISOString(), equipamentos: equipamentosFinal, observacoes: (usaBateria && !(f.observacoes || '').includes(MARCA_ACUSTICA) ? [f.observacoes, MARCA_ACUSTICA].filter(Boolean).join('\n') : f.observacoes) || null, salas_extras: f.espaco_id === idMix ? f.salas_extras.filter((x) => x === idE1) : [], cliente_parceiro: f.cliente_parceiro.trim() || null, fundo_infinito: usaE3 && f.fundo_infinito ? f.fundo_infinito : null, fundo_pintado: usaE3 && f.fundo_infinito ? f.fundo_pintado : null }
    if (novo) dados.status = f.espaco_id === idInteiro || regra22h(f, espacos, equips) === 'aprovacao' ? 'aguardando_aprovacao' : 'confirmado'
    const r = novo ? await supabase.from('jobs').insert(dados) : await supabase.from('jobs').update(dados).eq('id', job.id)
    setSalvando(false)
    if (r.error) return setErro(r.error.message)
    onFechar(true)
  }
  async function cancelar() {
    if (!confirm('Cancelar este agendamento?')) return
    await supabase.from('jobs').update({ status: 'cancelado' }).eq('id', job.id)
    onFechar(true)
  }
  return (
    <div className="modal-fundo" onClick={() => onFechar(false)}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
        <h2>{novo ? 'Novo agendamento' : 'Meu agendamento'}</h2>
        {job?.status === 'aguardando_aprovacao' && <div className="pill p-amb" style={{ whiteSpace: 'normal', padding: 10 }}>Aguardando a aprovação do estúdio.</div>}
        <div className="parc-produtora">
          <span className="sub">Produção</span>
          <b>{empresa || perfil?.nome}</b>
          <span className="sub">{empresa ? 'Parceria de utilização do espaço da Solaira Audiovisual para a sua produtora.' : 'Sua empresa ainda não foi cadastrada. Peça à Solaira para registrar o nome e o CNPJ.'}</span>
        </div>
        <div className="aviso-controle">Durante as operações, a Sala de controle é reservada exclusivamente para a direção.</div>
        <div className="form">
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Cliente<input required value={f.cliente_parceiro} onChange={muda('cliente_parceiro')} placeholder="Ex.: Banda X, Empresa Y" /></label>
          <label className="campo">Tipo<select value={f.tipo} onChange={muda('tipo')}>{Object.entries(TIPOS_PARCEIRO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="campo">Sala<select value={f.espaco_id} onChange={(e) => setF({ ...f, espaco_id: e.target.value, salas_extras: [] })}>{salas.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></label>
          <label className="campo">Início<input type="datetime-local" value={f.inicio} max={parceriaAte ? parceriaAte + 'T23:59' : undefined} onChange={muda('inicio')} /></label>
          <label className="campo">Fim<input type="datetime-local" value={f.fim} onChange={muda('fim')} /></label>
        </div>
        {choqueSala && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8, marginTop: 8 }}>Sala ocupada das {hora(choqueSala.inicio)} às {hora(choqueSala.fim)} ({dataCurta(choqueSala.inicio)}).</div>}
        {f.espaco_id === idInteiro && <div className="pill p-amb" style={{ whiteSpace: 'normal', padding: 8, marginTop: 8 }}>O estúdio inteiro precisa da aprovação do estúdio.</div>}
        {f.espaco_id === idMix && idE1 && <div className="campo" style={{ marginTop: 12 }}>Quer usar também o Estúdio 1?
          {e1Livre || f.salas_extras.includes(idE1)
            ? <div className="seg-linha">
                <button type="button" className={'btn peq ' + (f.salas_extras.includes(idE1) ? '' : 'sec')} onClick={() => setF({ ...f, salas_extras: [idE1] })}>Sim, o Estúdio 1 está livre</button>
                <button type="button" className={'btn peq ' + (!f.salas_extras.includes(idE1) ? '' : 'sec')} onClick={() => setF({ ...f, salas_extras: [] })}>Não, só a Sala de mixagem</button>
              </div>
            : <span className="sub">O Estúdio 1 está ocupado nesse horário. Só a Sala de mixagem.</span>}
          {choqueE1 && <span className="sub" style={{ color: 'var(--red-ink)' }}>O Estúdio 1 ficou ocupado nesse horário.</span>}
        </div>}
        {!!inclusosE1.length && <div className="campo" style={{ marginTop: 12 }}>Já incluso no Estúdio 1 para {f.tipo === 'ensaio' ? 'ensaio' : 'gravação de áudio'}<span className="sub" style={{ fontWeight: 500 }}>{inclusosE1.map((e) => e.nome).join(' · ')}</span></div>}
        {!!fixos.length && <div className="campo" style={{ marginTop: 12 }}>Equipamentos do estúdio (inclusos)<div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{fixos.map(chip)}</div></div>}
        {usaE3 && <div style={{ marginTop: 12 }}><Estudio3 f={f} setF={setF} parceiro equips={equips} ocupados={ocupados} rotulo="Iluminação da Solaira Audiovisual" /></div>}
        {!!locacao.length && <div className="campo" style={{ marginTop: 12 }}>Equipamentos da Solaira Audiovisual<div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{locacao.filter((e) => !(usaE3 && ILUMINACAO.includes(e.nome))).map(chip)}</div></div>}
        {escolhidosLoc.some((e) => e.categoria !== 'Áudio') && <div className="aviso-taxa">ℹAo usar equipamentos de vídeo e iluminação da Solaira Audiovisual, será cobrada uma taxa única de {brl(taxa)} por este trabalho.</div>}
        {usaBateria && <div className="aviso-acustica" role="alert" style={{ marginTop: 12, padding: 12, borderRadius: 12, border: '1px solid var(--red-ink)', background: 'var(--red-bg, rgba(220,60,60,.10))' }}>
          <b>Atenção: bateria e vizinhança</b>
          <div className="sub" style={{ marginTop: 4, whiteSpace: 'normal' }}>Sem proteção acústica nas janelas, não será possível realizar essa atividade, para evitar problemas com os vizinhos. A proteção precisa ser providenciada por você antes do dia.</div>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}><input type="checkbox" checked={ciente} onChange={(e) => setCiente(e.target.checked)} style={{ minHeight: 0, width: 18, height: 18 }} /> Estou ciente e vou providenciar a proteção acústica das janelas</label>
        </div>}
        <label className="campo" style={{ marginTop: 12 }}>Observações<textarea value={f.observacoes} onChange={muda('observacoes')} placeholder="O que vai precisar, quem vem, dúvidas…" /></label>
        {!erro && regra22h(f, espacos, equips) === 'bloqueio' && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8, marginTop: 8 }}>{MSG_BARULHO_22H}</div>}
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8, marginTop: 8 }}>{erro}</div>}
        <div className="acoes">
          {!novo && <button type="button" className="btn sec" style={{ marginRight: 'auto', color: 'var(--red-ink)' }} onClick={cancelar}>Cancelar agendamento</button>}
          <button type="button" className="btn sec" onClick={() => onFechar(false)}>Fechar</button>
          <button className="btn" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </div>
  )
}

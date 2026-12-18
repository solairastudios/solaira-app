import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../supabase'

const fmtDia = (iso) => new Date(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })
const fmtHora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).replace(':', 'h').replace('h00', 'h')
const FORMATO = { presencial: 'Presencial', online: 'Online' }

// Página pública (sem login): o cliente escolhe um dos horários que a Solaira sugeriu.
export default function EscolherHorario() {
  const { token } = useParams()
  const [o, setO] = useState(null)
  const [slot, setSlot] = useState(null)
  const [formato, setFormato] = useState('')
  const [nome, setNome] = useState('')
  const [tel, setTel] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [feito, setFeito] = useState(null)

  useEffect(() => { supabase.rpc('oferta_ver', { p_token: token }).then(({ data, error }) => setO(error ? { estado: 'erro' } : data)) }, [token])

  async function confirmar(e) {
    e.preventDefault()
    setErro('')
    if (!slot) return setErro('Escolha um dos horários.')
    if (o.formato === 'tanto_faz' && !formato) return setErro('Escolha se prefere presencial ou online.')
    setEnviando(true)
    const { data, error } = await supabase.rpc('oferta_escolher', { p_token: token, p_slot: slot, p_nome: nome, p_tel: tel, p_formato: formato || null })
    setEnviando(false)
    if (error) return setErro('Não foi possível confirmar agora. Tente de novo em instantes.')
    if (!data?.ok) {
      if (data?.erro === 'dados') return setErro('Preencha seu nome e o WhatsApp com DDD.')
      supabase.rpc('oferta_ver', { p_token: token }).then(({ data: d }) => setO(d))
      return setErro('Esse horário acabou de ficar indisponível. Escolha outro, por favor.')
    }
    setFeito(data)
  }

  const caixa = (filho) => <div className="centro"><div className="card" style={{ width: 'min(480px, 100%)' }}><div className="sub" style={{ letterSpacing: 1, textTransform: 'uppercase' }}>Solaira Studios</div>{filho}</div></div>
  if (!o) return caixa(<div className="sub">Carregando…</div>)
  if (feito) return caixa(<>
    <h2 style={{ marginTop: 6 }}>{feito.pendente ? 'Pedido recebido ✅' : 'Horário confirmado ✅'}</h2>
    <p style={{ fontSize: 16, margin: '6px 0' }}><b style={{ textTransform: 'capitalize' }}>{fmtDia(feito.inicio)}</b>, às <b>{fmtHora(feito.inicio)}</b> ({FORMATO[feito.formato] || 'a combinar'})</p>
    {feito.link && <p style={{ margin: '8px 0', wordBreak: 'break-all' }}>Link da reunião: <a href={/^https?:\/\//i.test(feito.link) ? feito.link : undefined} target="_blank" rel="noreferrer" style={{ color: 'var(--green-ink)' }}>{feito.link}</a></p>}
    <div className="sub" style={{ whiteSpace: 'normal' }}>{feito.pendente ? `Você escolheu o ${feito.sala}. ${o.quem} e a equipe confirmam com você pelo WhatsApp em breve, e o horário só fica garantido depois dessa confirmação. Obrigado!` : `${o.quem} já foi avisado e entra em contato pelo WhatsApp para os detalhes. Obrigado!`}</div>
  </>)
  if (o.estado === 'escolhida') return caixa(<>
    <h2 style={{ marginTop: 6 }}>Horário já confirmado</h2>
    <p style={{ margin: '6px 0' }}><b style={{ textTransform: 'capitalize' }}>{fmtDia(o.escolha.inicio)}</b>, às <b>{fmtHora(o.escolha.inicio)}</b></p>
    <div className="sub" style={{ whiteSpace: 'normal' }}>Se precisar mudar, fale direto com {o.quem}.</div>
  </>)
  if (o.estado !== 'aberta') {
    const msg = { inexistente: 'Este link não existe ou foi digitado errado.', cancelada: 'Este link foi cancelado.', expirada: 'Este link expirou.', sem_horarios: 'Os horários deste link já não estão mais disponíveis.', erro: 'Não foi possível abrir o link agora.' }[o.estado]
    return caixa(<><h2 style={{ marginTop: 6 }}>Link indisponível</h2><div className="sub" style={{ whiteSpace: 'normal' }}>{msg}{o.quem ? ` Peça um novo a ${o.quem}.` : ' Peça um novo para quem enviou.'}</div></>)
  }
  return caixa(
    <form onSubmit={confirmar}>
      <h2 style={{ marginTop: 6 }}>{o.titulo}{o.sala ? ` · ${o.sala}` : ''}</h2>
      <div className="sub" style={{ whiteSpace: 'normal', marginBottom: 12 }}>{o.quem} sugeriu estes horários ({o.duracao_min >= 60 ? `${o.duracao_min / 60 % 1 ? (o.duracao_min / 60).toFixed(1).replace('.', ',') : o.duracao_min / 60} h` : `${o.duracao_min} min`}). Toque no melhor para você.</div>
      <div style={{ display: 'grid', gap: 8 }} role="radiogroup" aria-label="Horários disponíveis">
        {o.slots.map((s) => (
          <button type="button" key={s.id} role="radio" aria-checked={slot === s.id} className={'btn ' + (slot === s.id ? '' : 'sec')} onClick={() => setSlot(s.id)} style={{ justifyContent: 'flex-start', textAlign: 'left', padding: '12px 14px' }}>
            <b style={{ textTransform: 'capitalize' }}>{fmtDia(s.inicio)}</b>&nbsp;· {fmtHora(s.inicio)} às {fmtHora(s.fim)}
          </button>
        ))}
      </div>
      {o.formato === 'tanto_faz' && <div style={{ display: 'flex', gap: 8, marginTop: 12 }} role="radiogroup" aria-label="Formato">
        {Object.entries(FORMATO).map(([k, n]) => <button type="button" key={k} role="radio" aria-checked={formato === k} className={'btn ' + (formato === k ? '' : 'sec')} onClick={() => setFormato(k)} style={{ flex: 1 }}>{n}</button>)}
      </div>}
      {o.formato !== 'tanto_faz' && <div className="sub" style={{ marginTop: 10 }}>Formato: {FORMATO[o.formato]}</div>}
      <label className="campo" style={{ marginTop: 12 }}>Seu nome<input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} autoComplete="name" required /></label>
      <label className="campo" style={{ marginTop: 8 }}>Seu WhatsApp (com DDD)<input value={tel} onChange={(e) => setTel(e.target.value)} maxLength={30} inputMode="tel" autoComplete="tel" required /></label>
      {erro && <div role="alert" style={{ color: 'var(--red-ink)', marginTop: 8 }}>{erro}</div>}
      <button className="btn" style={{ width: '100%', marginTop: 14, padding: 14 }} disabled={enviando}>{enviando ? 'Confirmando…' : 'Confirmar horário'}</button>
    </form>
  )
}

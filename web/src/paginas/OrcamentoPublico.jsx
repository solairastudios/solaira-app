import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../supabase'
import { Folha } from './Orcamentos'

const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const caixa = { width: '100%', boxSizing: 'border-box', border: '1px solid #D4D4D8', borderRadius: 10, padding: '11px 12px', fontSize: 16, fontFamily: 'inherit', background: '#fff', color: '#111214' }
const botao = (cheio) => ({ flex: 1, minHeight: 48, borderRadius: 12, border: cheio ? 'none' : '1px solid #A1A1AA', background: cheio ? '#111214' : '#fff', color: cheio ? '#fff' : '#111214', fontSize: 16, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' })
const MSG = { sem_nome: 'Diga seu nome.', sem_mensagem: 'Escreva o que você gostaria de ajustar.', inexistente: 'Este link não é válido.', encerrado: 'Este orçamento foi encerrado.', ja_aprovado: 'Este orçamento já foi aprovado.', limite: 'Muitas respostas hoje. Fale com a Solaira pelo WhatsApp.', longo: 'Texto muito longo.' }

// Página pública (sem login): o cliente vê o orçamento igual ao PDF, baixa o PDF, aprova ou pede ajuste.
export default function OrcamentoPublico() {
  const { token } = useParams()
  const [o, setO] = useState(null)
  const [modo, setModo] = useState(null) // 'ajuste' | 'aprovar'
  const [nome, setNome] = useState('')
  const [tel, setTel] = useState('')
  const [msg, setMsg] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [feito, setFeito] = useState('')
  const [baixando, setBaixando] = useState(false)
  const [larg, setLarg] = useState(window.innerWidth)
  const folha = useRef(null)

  useEffect(() => { supabase.rpc('orcamento_publico', { p_token: token }).then(({ data, error }) => setO(error ? { estado: 'erro' } : data)) }, [token])
  useEffect(() => { const r = () => setLarg(window.innerWidth); window.addEventListener('resize', r); return () => window.removeEventListener('resize', r) }, [])

  if (!o) return <Quadro><p style={{ textAlign: 'center', color: '#52525B' }}>Abrindo o orçamento…</p></Quadro>
  if (o.estado === 'inexistente' || o.estado === 'erro') return <Quadro><Aviso titulo="Link não encontrado" texto="Confira se o link está completo ou peça um novo à Solaira Studios." /></Quadro>
  if (o.estado === 'encerrado') return <Quadro><Aviso titulo="Orçamento encerrado" texto="Este orçamento não está mais disponível. Fale com a Solaira Studios para uma nova proposta." /></Quadro>

  const itens = o.itens || []
  const subtotal = itens.reduce((s, i) => s + Number(i.quantidade) * Number(i.valor_unitario), 0)
  const total = subtotal - (Number(o.desconto) || 0)
  const aprovado = o.estado === 'aprovado' || feito === 'aprovou'
  const escala = Math.min(1, (larg - 24) / 794)
  const arquivo = `Orcamento ${o.numero || ''} Solaira Studios.pdf`.replace(/\s+/g, ' ')

  async function baixar() {
    setBaixando(true)
    try {
      const html2pdf = (await import('html2pdf.js')).default
      folha.current.parentElement.style.zoom = 1
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const blob = await html2pdf().set({
        margin: 0, filename: arquivo, image: { type: 'jpeg', quality: 0.96 }, html2canvas: { scale: 2, backgroundColor: '#ffffff', useCORS: true },
        jsPDF: { unit: 'px', format: [794, 1123], hotfixes: ['px_scaling'] }, pagebreak: { mode: ['css'], avoid: ['tr', '.evitar'] },
      }).from(folha.current).outputPdf('blob')
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url; a.download = arquivo; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 4000)
    } finally { folha.current.parentElement.style.zoom = escala; setBaixando(false) }
  }

  async function enviar(e) {
    e.preventDefault()
    setErro('')
    if (!nome.trim()) return setErro(MSG.sem_nome)
    if (modo === 'ajuste' && !msg.trim()) return setErro(MSG.sem_mensagem)
    setEnviando(true)
    const { data, error } = await supabase.rpc('orcamento_responder', { p_token: token, p_tipo: modo === 'ajuste' ? 'ajuste' : 'aprovou', p_nome: nome, p_telefone: tel, p_mensagem: msg })
    setEnviando(false)
    if (error) return setErro('Não consegui enviar agora. Tente de novo em instantes.')
    if (data !== 'ok') return setErro(MSG[data] || 'Não foi possível enviar.')
    setFeito(modo === 'ajuste' ? 'ajuste' : 'aprovou'); setModo(null); setMsg('')
  }

  return (
    <Quadro>
      <div style={{ maxWidth: 794, margin: '0 auto 14px', background: '#fff', borderRadius: 14, padding: '14px 16px', boxSizing: 'border-box' }}>
        <div style={{ fontSize: 13, color: '#52525B' }}>Solaira Studios · Orçamento {o.numero}</div>
        <div style={{ fontSize: 20, fontWeight: 700, color: '#111214' }}>{o.projeto || 'Proposta'}</div>
        <div style={{ fontSize: 15, color: '#111214', marginTop: 2 }}>Total {brl(total)}</div>
        {o.validade && <div style={{ fontSize: 13, color: '#52525B' }}>Válido até {new Date(o.validade + 'T12:00').toLocaleDateString('pt-BR')}</div>}
        {aprovado && <div role="status" style={{ marginTop: 10, background: '#DCFCE7', color: '#14532D', borderRadius: 10, padding: '10px 12px', fontSize: 15 }}>Recebemos seu pedido para agendar. Vamos conferir a agenda e combinar os próximos passos com você. A data só fica confirmada depois do nosso retorno.</div>}
        {feito === 'ajuste' && <div role="status" style={{ marginTop: 10, background: '#DBEAFE', color: '#1E3A8A', borderRadius: 10, padding: '10px 12px', fontSize: 15 }}>Recebemos seu pedido de ajuste. Retornamos em breve com a nova proposta.</div>}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <div style={{ zoom: escala, boxShadow: '0 10px 40px rgba(0,0,0,.18)', background: '#fff' }}>
          <div ref={folha}><Folha numero={o.numero} f={o} cliente={o.cliente} contato={o.contato} responsavel={o.responsavel} itens={itens} subtotal={subtotal} total={total} /></div>
        </div>
      </div>

      <div style={{ maxWidth: 794, margin: '14px auto 0', background: '#fff', borderRadius: 14, padding: 16, boxSizing: 'border-box' }}>
        {!modo && <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {!aprovado && <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button style={{ ...botao(true), minWidth: 150 }} onClick={() => { setModo('aprovar'); setErro('') }}>Aprovar e pedir agendamento</button>
            <button style={{ ...botao(false), minWidth: 150 }} onClick={() => { setModo('ajuste'); setErro('') }}>Pedir ajuste</button>
          </div>}
          <button style={botao(false)} onClick={baixar} disabled={baixando}>{baixando ? 'Gerando PDF…' : 'Baixar PDF'}</button>
        </div>}
        {modo && <form onSubmit={enviar} style={{ display: 'flex', flexDirection: 'column', gap: 10 }} aria-label={modo === 'ajuste' ? 'Pedir ajuste' : 'Aprovar e pedir agendamento'}>
          <div style={{ fontSize: 17, fontWeight: 700, color: '#111214' }}>{modo === 'ajuste' ? 'O que você gostaria de ajustar?' : 'Posso pedir o agendamento?'}</div>
          {modo === 'aprovar' && <div style={{ fontSize: 14, color: '#52525B' }}>Ao aprovar, a Solaira recebe seu pedido e confirma a disponibilidade da data com você. Nada é agendado automaticamente.</div>}
          {modo === 'ajuste' && <textarea rows={4} style={caixa} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Ex.: Podemos mudar a data para o dia 22? Gostaria de incluir edição." maxLength={2000} aria-label="Sua sugestão" />}
          <input style={caixa} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Seu nome" autoComplete="name" aria-label="Seu nome" maxLength={120} />
          <input style={caixa} value={tel} onChange={(e) => setTel(e.target.value)} placeholder="Seu WhatsApp (opcional)" inputMode="tel" autoComplete="tel" aria-label="Seu WhatsApp" maxLength={40} />
          {erro && <div role="alert" style={{ color: '#B42318', fontSize: 14 }}>{erro}</div>}
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" style={botao(false)} onClick={() => setModo(null)}>Voltar</button>
            <button style={botao(true)} disabled={enviando}>{enviando ? 'Enviando…' : modo === 'ajuste' ? 'Enviar pedido' : 'Aprovar e pedir agendamento'}</button>
          </div>
        </form>}
      </div>
    </Quadro>
  )
}

function Quadro({ children }) {
  return <div style={{ minHeight: '100vh', background: '#EEEFF1', padding: '12px 12px 40px', fontFamily: 'Inter, system-ui, sans-serif', colorScheme: 'light' }}>{children}</div>
}
function Aviso({ titulo, texto }) {
  return <div style={{ maxWidth: 420, margin: '60px auto', background: '#fff', borderRadius: 14, padding: 20, textAlign: 'center' }}><div style={{ fontSize: 18, fontWeight: 700, color: '#111214' }}>{titulo}</div><p style={{ color: '#52525B' }}>{texto}</p></div>
}

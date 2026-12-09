import { useState } from 'react'
import { supabase } from '../supabase'

const seta = (cor) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={cor} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
)

export default function Login() {
  const [etapa, setEtapa] = useState('portas')
  const [email, setEmail] = useState('')
  const [enviado, setEnviado] = useState(false)
  const [erro, setErro] = useState('')

  async function google() {
    setErro('')
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })
    if (error) setErro('O login com Google ainda está sendo ativado. Use o link por e-mail.')
  }

  async function link(e) {
    e.preventDefault()
    setErro('')
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } })
    if (error) setErro(error.message.includes('rate') ? 'Muitos pedidos de link agora. Espere alguns minutos e tente de novo.' : error.message)
    else setEnviado(true)
  }

  return (
    <div className="entrada-tela">
      <div className="luz1" /><div className="luz2" /><div className="feixe" />
      <header className="entrada-topo">
        <div className="entrada-marca"><span className="selo">S</span>SOLAIRA STUDIOS</div>
        <a className="entrada-link" href="https://solairastudios.com">PORTFÓLIO</a>
      </header>

      <main className="entrada-centro">
        <div className="entrada-sobre">PRODUTORA AUDIOVISUAL</div>
        <h1 className="entrada-titulo">Solaira<br /><b>Studios</b></h1>
        <div className="entrada-linha"><span>Áudio</span><i /><span>Vídeo</span><i /><span>Foto</span><i /><span>Podcast</span><i /><span>Eventos Corporativos</span></div>
      </main>

      {etapa === 'portas' ? (
        <div className="entrada-portas">
          <button className="porta principal" onClick={() => setEtapa('login')}>
            <div><small>ÁREA DA EQUIPE</small><b>Entrar no Solaira Hub</b><span>Agenda, tarefas, backups e telão</span></div>
            <span className="porta-seta" style={{ background: '#0B0C0E' }}>{seta('#F4F2EE')}</span>
          </button>
          <button className="porta" onClick={() => setEtapa('cliente')}>
            <div><small>ÁREA DO CLIENTE · EM BREVE</small><b>Sou cliente</b><span>Orçamentos, agendamentos e entregas</span></div>
            <span className="porta-seta" style={{ border: '1px solid rgba(244,242,238,.3)' }}>{seta('#F4F2EE')}</span>
          </button>
        </div>
      ) : etapa === 'cliente' ? (
        <div className="entrada-portas">
          <div className="porta login">
            <div style={{ width: '100%' }}>
              <small>ÁREA DO CLIENTE</small>
              <b>Em breve, por aqui</b>
              <span style={{ display: 'block', marginTop: 8, lineHeight: 1.6 }}>Estamos preparando um espaço para você acompanhar seus orçamentos, agendamentos e entregas com a Solaira Studios. Ele estará no ar em breve.</span>
              <span style={{ display: 'block', marginTop: 10, lineHeight: 1.6 }}>Enquanto isso, fale com a gente pelo WhatsApp do estúdio ou conheça nossos trabalhos.</span>
              <a className="btn-claro" href="https://solairastudios.com" style={{ textDecoration: 'none', display: 'inline-flex' }}>Ver portfólio</a>
              <button className="entrada-voltar" onClick={() => setEtapa('portas')}>← voltar</button>
            </div>
          </div>
        </div>
      ) : (
        <div className="entrada-portas">
          <div className="porta login">
            <div style={{ width: '100%' }}>
              <small>ÁREA DA EQUIPE</small>
              <b>Entre com seu Gmail</b>
              <button className="btn-claro" onClick={google}>
                <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>
                Entrar com Google
              </button>
              <div className="entrada-ou">ou receba um link de acesso no e-mail</div>
              {enviado ? (
                <div className="entrada-ok">Link enviado para {email}. Abra o e-mail neste aparelho e toque no link.</div>
              ) : (
                <form onSubmit={link} style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <label style={{ flex: '1 1 220px' }}>
                    <span className="sr">E-mail</span>
                    <input className="entrada-input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seuemail@gmail.com" />
                  </label>
                  <button className="btn-claro" type="submit" style={{ flex: '0 0 auto', marginTop: 0 }}>Enviar link</button>
                </form>
              )}
              {erro && <div className="entrada-erro">{erro}</div>}
              <button className="entrada-voltar" onClick={() => { setEtapa('portas'); setEnviado(false) }}>← voltar</button>
            </div>
          </div>
        </div>
      )}
      <div className="entrada-rodape">SOLAIRA AUDIOVISUAL<br />solairastudios.com</div>
    </div>
  )
}

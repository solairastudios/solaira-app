import { useState } from 'react'
import { supabase } from '../supabase'

export default function Login() {
  const [email, setEmail] = useState('')
  const [enviado, setEnviado] = useState(false)
  const [erro, setErro] = useState('')

  async function google() {
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })
    if (error) setErro('Login com Google ainda não está ativado. Use o link por e-mail.')
  }

  async function link(e) {
    e.preventDefault()
    setErro('')
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } })
    if (error) setErro(error.message)
    else setEnviado(true)
  }

  return (
    <div className="centro">
      <div className="entrada card" style={{ padding: 28 }}>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <span style={{ width: 56, height: 56, borderRadius: 16, background: '#F2994A', color: '#fff', fontWeight: 900, fontSize: 26, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>S</span>
        </div>
        <div>
          <div style={{ fontSize: 24, fontWeight: 800 }}>Solaira Hub</div>
          <div className="sub">Área da equipe · Solaira AudioVisual</div>
        </div>
        <button className="btn sec" onClick={google}>Entrar com Google</button>
        <div className="sub">ou receba um link de acesso no e-mail</div>
        {enviado ? (
          <div className="pill p-grn" style={{ justifyContent: 'center', padding: 10, whiteSpace: 'normal' }}>Link enviado para {email}. Abra o e-mail neste aparelho.</div>
        ) : (
          <form onSubmit={link} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label className="campo" style={{ textAlign: 'left' }}>E-mail
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@gmail.com" />
            </label>
            <button className="btn" type="submit">Enviar link de acesso</button>
          </form>
        )}
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8 }}>{erro}</div>}
      </div>
    </div>
  )
}

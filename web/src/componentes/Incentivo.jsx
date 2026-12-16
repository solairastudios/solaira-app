import { useState } from 'react'
import { useSessao } from '../sessao'

const FRASES = [
  'Você consegue. Faça o seu melhor!',
  'Você faz a diferença por aqui!',
  'Cada detalhe bem feito aparece no resultado final.',
  'Time bom é o que se ajuda. E o nosso é muito bom.',
  'Um passo de cada vez, e a gente chega lá.',
  'O seu cuidado com o trabalho faz o cliente voltar.',
  'Hoje é dia de fazer bonito. Conte com a gente!',
  'Obrigado por fazer o estúdio acontecer.',
  'Capricho e atenção: é isso que nos diferencia.',
  'Seu esforço de hoje é a história que a gente conta amanhã.',
  'Errar faz parte. Aprender e seguir juntos é o que importa.',
  'Estamos juntos nessa. Bora!',
]

// Frase de incentivo uma vez por dia, ao entrar. Dispensável.
export default function Incentivo() {
  const { perfil } = useSessao()
  const hoje = new Date()
  const dia = hoje.toISOString().slice(0, 10)
  const chave = `incentivo-${perfil?.id}-${dia}`
  const [visivel, setVisivel] = useState(() => { try { return !!perfil && !localStorage.getItem(chave) } catch { return !!perfil } })
  if (!visivel) return null
  const h = hoje.getHours()
  const saudacao = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
  const frase = FRASES[Math.floor(hoje / 86400000) % FRASES.length]
  const fechar = () => { try { localStorage.setItem(chave, '1') } catch {} setVisivel(false) }
  return (
    <div className="card" role="status" style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12, border: '1px solid var(--line)' }}>
      <span aria-hidden="true" style={{ fontSize: 26 }}>💪</span>
      <div style={{ flex: 1 }}>
        <b>{saudacao}, {(perfil?.nome || '').split(' ')[0]}!</b>
        <div className="sub" style={{ whiteSpace: 'normal', fontSize: 14 }}>{frase}</div>
      </div>
      <button className="btn sec peq" onClick={fechar} aria-label="Fechar mensagem">✕</button>
    </div>
  )
}

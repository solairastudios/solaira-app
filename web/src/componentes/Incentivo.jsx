import { useState } from 'react'
import { useSessao } from '../sessao'

const FRASES = [
  { t: 'Você consegue. Faça o seu melhor!' },
  { t: 'Você faz a diferença por aqui!' },
  { t: 'Tudo parece impossível até que seja feito.', a: 'Nelson Mandela' },
  { t: 'Uma jornada de mil milhas começa com um único passo.', a: 'Lao Tsé' },
  { t: 'A qualidade nunca é um acidente; é sempre o resultado de um esforço inteligente.', a: 'John Ruskin' },
  { t: 'Faça o que puder, com o que tiver, onde estiver.', a: 'Theodore Roosevelt' },
  { t: 'O único lugar onde o sucesso vem antes do trabalho é no dicionário.', a: 'Vidal Sassoon' },
  { t: 'A excelência não é um ato, mas um hábito.', a: 'Will Durant' },
  { t: 'Grandes realizações são feitas de pequenas realizações somadas.', a: 'atribuída a Vincent van Gogh' },
  { t: 'A persistência é o caminho do êxito.', a: 'atribuída a Charles Chaplin' },
  { t: 'O talento vence jogos, mas o trabalho em equipe vence campeonatos.', a: 'atribuída a Michael Jordan' },
  { t: 'Coragem não é ausência de medo, é a decisão de que algo é mais importante que o medo.', a: 'Ambrose Redmoon' },
  { t: 'O melhor momento para plantar uma árvore foi há 20 anos. O segundo melhor é agora.', a: 'Provérbio chinês' },
  { t: 'O sucesso é a soma de pequenos esforços repetidos dia após dia.', a: 'atribuída a Robert Collier' },
  { t: 'Sozinhos vamos mais rápido, juntos vamos mais longe.', a: 'Provérbio africano' },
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
        <div className="sub" style={{ whiteSpace: 'normal', fontSize: 14 }}>{frase.t}</div>
        {frase.a && <div className="sub" style={{ marginTop: 2 }}>— {frase.a}</div>}
      </div>
      <button className="btn sec peq" onClick={fechar} aria-label="Fechar mensagem">✕</button>
    </div>
  )
}

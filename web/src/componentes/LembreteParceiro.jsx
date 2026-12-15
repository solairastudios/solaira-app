import { useState } from 'react'

const CHAVE = 'lembrete_acesso_estudio'
// segunda-feira da semana atual (horário local), como AAAA-MM-DD
function segunda() {
  const d = new Date(); d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.toLocaleDateString('sv-SE')
}

function devido() {
  try { return localStorage.getItem(CHAVE) !== segunda() } catch { return true }
}

// Lembrete de regras do estúdio para o parceiro: aparece ao entrar, uma vez por semana, na primeira entrada desde a segunda-feira
export default function LembreteParceiro() {
  const [aberto, setAberto] = useState(devido)
  if (!aberto) return null
  function fechar() {
    try { localStorage.setItem(CHAVE, segunda()) } catch { /* sem armazenamento: aparece de novo na próxima visita */ }
    setAberto(false)
  }
  return (
    <div className="modal-fundo" onClick={fechar}>
      <div className="modal" role="dialog" aria-label="Lembrete do estúdio" onClick={(e) => e.stopPropagation()}>
        <h2>Lembrete do estúdio</h2>
        <div className="aviso-controle" style={{ marginTop: 8 }}><b>Acesso ao estúdio: das 7h às 23h.</b> A fechadura eletrônica só abre nesse horário e fica trancada depois das 23h. Programe a desmontagem e a saída para antes disso. Os agendamentos vão até as 22h.</div>
        <div className="aviso-controle" style={{ marginTop: 8 }}>A Sala de controle é de acesso exclusivo da equipe e da direção da Solaira.</div>
        <div className="acoes"><button type="button" className="btn" onClick={fechar}>Entendi</button></div>
      </div>
    </div>
  )
}

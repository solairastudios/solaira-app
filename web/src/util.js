export const DIAS = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB']
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const DIAS_LONGOS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

export const mapa = (local) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(local + ', Volta Redonda RJ')

export const TIPOS_JOB = {
  locacao: 'Locação',
  podcast: 'Podcast',
  gravacao_audio: 'Gravação de áudio',
  gravacao_video: 'Gravação de vídeo',
  foto: 'Foto',
  evento_externo: 'Evento externo',
  transmissao: 'Transmissão ao vivo',
  mixagem: 'Mixagem',
  ensaio: 'Ensaio',
  edicao: 'Edição',
  reuniao: 'Reunião',
  pessoal: 'Pessoal',
  outro: 'Outro',
}

export function inicioSemana(d = new Date()) {
  const x = new Date(d)
  const dia = (x.getDay() + 6) % 7 // segunda = 0
  x.setHours(0, 0, 0, 0)
  x.setDate(x.getDate() - dia)
  return x
}

export function addDias(d, n) {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export function mesmoDia(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

export function hora(d) {
  const x = new Date(d)
  return x.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

export function dataCurta(d) {
  const x = new Date(d)
  return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}`
}

export function dataLonga(d = new Date()) {
  return `${DIAS_LONGOS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`
}

export function iniciais(nome = '') {
  return nome.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?'
}

// valor para <input type="datetime-local">
export function paraInput(d) {
  const x = new Date(d)
  const p = (n) => String(n).padStart(2, '0')
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}`
}

export function horasAtras(d) {
  return Math.floor((Date.now() - new Date(d).getTime()) / 3600000)
}

// Regra do horário de silêncio (22h) no estúdio. Espelha a trava do banco (regra_22h).
export const MSG_BARULHO_22H = 'Não é possível agendar esse horário por causa da lei do silêncio de Volta Redonda (Código Ambiental, Lei 4.438/2008). No Estúdio 1, ensaio e gravação com amplificador, bateria, retorno ou JBL vão no máximo até as 22h.'
export const MSG_APROVACAO_22H = 'Depois das 22h começa o horário de silêncio de Volta Redonda (Código Ambiental, Lei 4.438/2008). Este agendamento vai como pré-reserva e só vale com a autorização da direção.'
const semAcento = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export function regra22h(j, espacos = [], equips = []) {
  if (!j || !j.inicio || !j.fim || j.tipo === 'pessoal') return null
  const esp = espacos.find((e) => e.id === j.espaco_id)
  const inteiro = esp?.nome?.startsWith('Estúdio inteiro')
  const noEstudio = esp?.tipo === 'sala' || inteiro || (j.salas_extras || []).some((id) => espacos.find((e) => e.id === id)?.tipo === 'sala')
  if (!noEstudio) return null
  const i = new Date(j.inicio), f = new Date(j.fim)
  const passa = f > new Date(i.getFullYear(), i.getMonth(), i.getDate(), 22, 0, 0) || i.getHours() < 7
  if (!passa) return null
  const e1 = espacos.find((e) => semAcento(e.nome) === 'estudio 1')?.id
  const usaE1 = e1 && (j.espaco_id === e1 || (j.salas_extras || []).includes(e1) || inteiro)
  const alto = (j.equipamentos || []).some((id) => equips.find((q) => q.id === id)?.alto_volume)
  if (usaE1 && (j.tipo === 'ensaio' || (j.tipo !== 'podcast' && alto))) return 'bloqueio'
  return 'aprovacao'
}

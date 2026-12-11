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

// Regra do estúdio: ensaio no Estúdio 1 (ou no estúdio inteiro) só vai até as 22h
export function ensaioPassaDas22({ tipo, espaco_id, salas_extras = [], inicio, fim }, espacos = []) {
  if (tipo !== 'ensaio' || !inicio || !fim) return false
  const e1 = espacos.find((e) => (e.nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() === 'estudio 1')?.id
  const inteiro = espacos.find((e) => e.id === espaco_id)?.nome?.startsWith('Estúdio inteiro')
  if (!e1 || !(espaco_id === e1 || (salas_extras || []).includes(e1) || inteiro)) return false
  const i = new Date(inicio), limite = new Date(i.getFullYear(), i.getMonth(), i.getDate(), 22, 0, 0)
  return new Date(fim) > limite
}
export const MSG_ENSAIO_22H = 'Ensaio no Estúdio 1 só pode ir até as 22h. Ajuste o horário de término.'

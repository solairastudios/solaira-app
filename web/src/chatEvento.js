// Abre o chat da equipe, direto numa pessoa se passar o id. Fica separado para não haver import circular.
export const EVENTO_CHAT = 'chat:abrir'
export const PAPEIS_CHAT = ['equipe', 'financeiro', 'admin']
export const abrirChat = (id = null) => window.dispatchEvent(new CustomEvent(EVENTO_CHAT, { detail: id }))
export const usaChat = (perfil) => PAPEIS_CHAT.includes(perfil?.papel)

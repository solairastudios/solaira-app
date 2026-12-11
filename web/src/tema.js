// Tema do programa (escuro ou claro), salvo neste aparelho
export const temaAtual = () => { try { return localStorage.getItem('tema') || 'escuro' } catch { return 'escuro' } }
export function aplicarTema(t) {
  document.documentElement.dataset.tema = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'claro' ? '#F7F6F3' : '#0A0C10')
  try { localStorage.setItem('tema', t) } catch {}
}

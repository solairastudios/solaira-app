// Ícones do Solaira App (traço 1.6, grade 24)
export function Lupa({ tamanho = 20, ...p }) {
  return <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true" {...p}><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.3 15.3l5.2 5.2" /></svg>
}
export function Torre({ tamanho = 20, ...p }) {
  return <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" {...p}>
    <path d="M7.5 9h9l-1.8 3.6H9.3z" />
    <path d="M10.6 12.6l-.6 7.9h4l-.6-7.9" />
    <path d="M8.5 20.5h7" />
    <path d="M12 9V6.6" />
    <path d="M5.6 5.4a6.2 6.2 0 0 0 0 7.6" />
    <path d="M18.4 5.4a6.2 6.2 0 0 1 0 7.6" />
    <path d="M3.2 3.4a9.4 9.4 0 0 0 0 11.6" />
    <path d="M20.8 3.4a9.4 9.4 0 0 1 0 11.6" />
  </svg>
}

// Ícones desenhados, de uma cor só. Substituem os emojis, que não combinam com o tom do app.
const D = {
  sino: 'M6 8a6 6 0 1 1 12 0c0 4 1 5 2 6H4c1-1 2-2 2-6M9.5 20a2.5 2.5 0 0 0 5 0',
  lua: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z',
  sol: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4',
  lupa: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16M21 21l-4.3-4.3',
  microfone: 'M12 15a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v7a3 3 0 0 0 3 3M19 11a7 7 0 0 1-14 0M12 18v4',
  olho: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
  olhoOff: 'M4 4l16 16M10.6 10.6A3 3 0 0 0 12 15a3 3 0 0 0 2.4-1.2M6.5 6.6C3.8 8.3 2 12 2 12s3.6 7 10 7c1.9 0 3.5-.6 4.9-1.4M19.5 15.4C21.2 13.9 22 12 22 12s-3.6-7-10-7c-.7 0-1.3.1-1.9.2',
  elo: 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1.5 1.5M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7L12.5 19.5',
  celular: 'M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1M11 18h2',
  computador: 'M3 4h18v12H3zM8 20h8M12 16v4',
  cadeado: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  setaCima: 'M6 14l6-6 6 6',
  setaBaixo: 'M6 10l6 6 6-6',
  balao: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12',
  enviar: 'M22 2 11 13M22 2l-7 20-4-9-9-4Z',
}

export default function Icone({ nome, tam = 17, cor = 'currentColor', style }) {
  const d = D[nome]
  if (!d) return null
  return <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke={cor} strokeWidth="1.7"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"
    style={{ flexShrink: 0, verticalAlign: '-2px', ...style }}>
    {d.split(' M').map((parte, i) => <path key={i} d={(i ? 'M' : '') + parte} />)}
  </svg>
}

import { useNavigate, useParams } from 'react-router-dom'
import PortalCliente from './PortalCliente'

// Gestão vê o portal exatamente como o cliente vê, em tela cheia
export default function VerCliente() {
  const { id } = useParams()
  const ir = useNavigate()
  return <div className="ver-cliente"><PortalCliente verComoId={id} onSairVer={() => ir('/clientes/' + id)} /></div>
}

import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { LifeBuoy, LogOut, User } from 'lucide-react'
import logo from '../assets/logo.png'
import { clearAuth, getAuth, roleLabels } from '../lib/auth'
import NotificationBell from './NotificationBell'
import SupportModal from './SupportModal'

const menus: Record<string, { label: string; to: string }[]> = {
  ADMIN: [
    { label: 'Accueil', to: '/dashboard' },
    { label: 'Salles', to: '/salles' },
    { label: 'Réservations', to: '/admin/reservations' },
    { label: 'Demandes amphi', to: '/demandes' },
    { label: 'Incidents', to: '/admin/incidents' },
    { label: 'Utilisateurs', to: '/admin/users' },
    { label: 'Matériel', to: '/stock' },
    { label: 'Feedbacks', to: '/admin/feedbacks' },
  ],
  ENSEIGNANT: [
    { label: 'Accueil', to: '/dashboard' },
    { label: 'Salles', to: '/salles' },
    { label: 'Planning', to: '/planning' },
    { label: 'Réserver', to: '/reserver' },
    { label: 'Mes réservations', to: '/reservations' },
    { label: 'Signaler', to: '/incidents/signaler' },
    { label: 'Feedback', to: '/feedback' },
  ],
  ETUDIANT: [
    { label: 'Accueil', to: '/dashboard' },
    { label: 'Salles', to: '/salles' },
    { label: 'Planning', to: '/planning' },
    { label: 'Réserver', to: '/reserver' },
    { label: 'Mes réservations', to: '/reservations' },
    { label: 'Signaler', to: '/incidents/signaler' },
    { label: 'Feedback', to: '/feedback' },
  ],
  SUPERVISEUR: [
    { label: 'Accueil', to: '/dashboard' },
    { label: 'Salles', to: '/salles' },
    { label: 'Stock', to: '/stock' },
    { label: 'Signaler', to: '/incidents/signaler' },
    { label: 'Feedback', to: '/feedback' },
  ],
}

export default function Navbar() {
  const auth = getAuth()
  const navigate = useNavigate()
  const [support, setSupport] = useState(false)
  if (!auth) return null

  const logout = () => {
    clearAuth()
    navigate('/login', { replace: true })
  }

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <img src={logo} alt="Smart Campus" className="h-9 w-auto" />
          <ul className="flex items-center gap-4">
            {(menus[auth.role] ?? []).map((m) => (
              <li key={m.to}>
                <NavLink
                  to={m.to}
                  className={({ isActive }) =>
                                        `whitespace-nowrap text-sm font-medium transition-colors ${
                      isActive ? 'text-bordeaux-600' : 'text-slate-600 hover:text-bordeaux-600'
                    }`
                  }
                >
                  {m.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center gap-3">
                    <NavLink
            to="/profil"
            aria-label="Mon profil"
            className={({ isActive }) =>
              `flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition ${
                isActive
                  ? 'border-gold text-bordeaux-600'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-gold hover:text-bordeaux-600'
              }`
            }
          >
            <User size={16} />
            <span className="hidden 2xl:inline">Profil</span>
          </NavLink>
          <button
            onClick={() => setSupport(true)}
            aria-label="Aide et support"
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 transition hover:border-gold hover:text-bordeaux-600"
          >
            <LifeBuoy size={16} />
                        <span className="hidden 2xl:inline">Aide et support</span>
          </button>
          <NotificationBell />
                    <NavLink to="/profil" className="hidden text-right sm:block" title="Mon profil">
            <p className="text-sm font-semibold text-slate-900 hover:text-bordeaux-600">{auth.nom}</p>
            <p className="text-xs text-slate-500">{roleLabels[auth.role] ?? auth.role}</p>
          </NavLink>
          <button
            onClick={logout}
            className="flex items-center gap-2 rounded-lg bg-bordeaux-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-bordeaux-700"
          >
            <LogOut size={16} /> Déconnexion
          </button>
        </div>
      </nav>

      {support && <SupportModal onClose={() => setSupport(false)} />}
    </header>
  )
}
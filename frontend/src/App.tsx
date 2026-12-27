import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import LoginPage from './pages/LoginPage'
import WelcomePage from './pages/WelcomePage'
import StockPage from './pages/StockPage'
import SallesPage from './pages/SallesPage'
import SalleDetailPage from './pages/SalleDetailPage'
import ReserverPage from './pages/ReserverPage'
import MesReservationsPage from './pages/MesReservationsPage'
import DemandesAmphiPage from './pages/DemandesAmphiPage'
import UsersPage from './pages/UsersPage'
import AlternativesPage from './components/AlternativesPage'
import SignalerIncidentPage from './pages/SignalerIncidentPage'
import AdminIncidentsPage from './pages/AdminIncidentsPage'
import { getAuth } from './lib/auth'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import AdminReservationsPage from './pages/AdminReservationsPage'
import FeedbackPage from './pages/FeedbackPage'
import AdminFeedbacksPage from './pages/AdminFeedbacksPage'
import ProfilPage from './pages/ProfilPage'

function Protected({ children, roles }: { children: ReactNode; roles?: string[] }) {
  const auth = getAuth()
  if (!auth) return <Navigate to="/login" replace />
  if (roles && !roles.includes(auth.role)) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/login" element={getAuth() ? <Navigate to="/dashboard" replace /> : <LoginPage />} />
        <Route path="/dashboard" element={<Protected><WelcomePage /></Protected>} />
        <Route path="/stock" element={
          <Protected roles={['SUPERVISEUR', 'ADMIN']}><StockPage /></Protected>
        } />
        <Route path="/salles" element={<Protected><SallesPage /></Protected>} />
        <Route path="/salles/:id" element={<Protected><SalleDetailPage /></Protected>} />
        <Route path="/reserver" element={
          <Protected roles={['ETUDIANT', 'ENSEIGNANT', 'ADMIN']}><ReserverPage /></Protected>
        } />
        {/* S5-B2 : choix de l'heure, salles alternatives, calendrier de la semaine */}
        <Route path="/planning" element={
          <Protected roles={['ETUDIANT', 'ENSEIGNANT', 'ADMIN']}><AlternativesPage /></Protected>
        } />
        <Route path="/reservations" element={
          <Protected roles={['ETUDIANT', 'ENSEIGNANT', 'ADMIN']}><MesReservationsPage /></Protected>
        } />
        <Route path="/demandes" element={
          <Protected roles={['ADMIN']}><DemandesAmphiPage /></Protected>
        } />
        <Route path="/admin/users" element={
          <Protected roles={['ADMIN']}><UsersPage /></Protected>
        } />
        <Route path="/incidents/signaler" element={<Protected><SignalerIncidentPage /></Protected>} />
        <Route path="/admin/incidents" element={
          <Protected roles={['ADMIN']}><AdminIncidentsPage /></Protected>
        } />
        <Route path="*" element={<Navigate to="/login" replace />} />
        <Route path="/admin/reservations" element={
          <Protected roles={['ADMIN']}><AdminReservationsPage /></Protected>
        } />
        {/* S6-C1 : feedback (tous sauf admin) et liste administrative */}
        <Route path="/feedback" element={
          <Protected roles={['ETUDIANT', 'ENSEIGNANT', 'SUPERVISEUR']}><FeedbackPage /></Protected>
        } />
        <Route path="/admin/feedbacks" element={
          <Protected roles={['ADMIN']}><AdminFeedbacksPage /></Protected>
        } />
        <Route path="/profil" element={<Protected><ProfilPage /></Protected>} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </HashRouter>
  )
}
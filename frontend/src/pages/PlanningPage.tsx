import Navbar from '../components/Navbar'
import CalendrierSemaine from '../components/CalendrierSemaine'

export default function PlanningPage() {
  return (
    <div className="min-h-screen bg-ivory">
      <Navbar />
      <div className="p-6 md:p-10">
        <div className="mx-auto max-w-6xl">
          <h1 className="font-display text-3xl font-bold text-bordeaux-900">Planning des salles</h1>
          <div className="mt-2 h-0.5 w-16 bg-gold" />
          <p className="mt-3 text-sm text-slate-600">
            Toutes les salles réservées, semaine par semaine. Cliquez sur une salle pour voir son agenda et savoir
            exactement quand elle est libre.
          </p>
          <div className="mt-6">
            <CalendrierSemaine />
          </div>
        </div>
      </div>
    </div>
  )
}
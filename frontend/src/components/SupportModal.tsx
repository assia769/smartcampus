import { useEffect, useState } from 'react'
import { LifeBuoy, Phone, UserRound } from 'lucide-react'
import { btnPrimary, ErrorBox, Overlay } from './ui'
import { supportApi, type ContactSupport } from '../lib/support'

export default function SupportModal({ onClose }: { onClose: () => void }) {
  const [contact, setContact] = useState<ContactSupport | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    supportApi.contact().then(setContact).catch((e) => setError((e as Error).message))
  }, [])

  return (
    <Overlay title="Aide et support" onClose={onClose}>
      <div className="space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-bordeaux-600/10 text-bordeaux-600">
          <LifeBuoy size={26} />
        </div>
        <p className="text-center text-sm text-slate-600">
          Un problème technique ? Contactez le technicien de SmartCampus.
        </p>

        <ErrorBox message={error} />

        {contact ? (
          <div className="space-y-3 rounded-2xl bg-ivory p-5">
            <p className="flex items-center gap-3 text-sm text-slate-800">
              <UserRound size={18} className="text-gold" />
              <span className="font-semibold">{contact.nomTechnicien}</span>
            </p>
            <a
              href={`tel:${contact.telephone.replace(/[^+\d]/g, '')}`}
              className="flex items-center gap-3 text-sm font-semibold text-bordeaux-600 hover:underline"
            >
              <Phone size={18} className="text-gold" />
              {contact.telephone}
            </a>
          </div>
        ) : (
          !error && <p className="text-center text-sm text-slate-500">Chargement…</p>
        )}

        <button onClick={onClose} className={btnPrimary + ' w-full'}>Fermer</button>
      </div>
    </Overlay>
  )
}
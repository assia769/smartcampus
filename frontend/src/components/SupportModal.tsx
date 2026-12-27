import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Copy, LifeBuoy, Phone, RefreshCw, X } from 'lucide-react'
import { supportApi, type ContactSupport } from '../lib/support'

/** « Said wirati » -> « SW » ; un seul mot -> ses deux premières lettres. */
function initiales(nom: string) {
  const mots = nom.trim().split(/\s+/).filter(Boolean)
  if (mots.length === 0) return '?'
  const lettres = mots.length > 1 ? mots[0][0] + mots[mots.length - 1][0] : mots[0].slice(0, 2)
  return lettres.toUpperCase()
}

/**
 * Fenêtre « Aide et support » : nom et numéro du technicien unique.
 * Utilisée dans la barre de navigation ET sur la page de connexion (mêmes coordonnées partout).
 *
 * Elle est rendue dans document.body (portail) : à l'intérieur de la navbar, l'effet de flou
 * (backdrop-blur) transformait le positionnement « fixed » et la fenêtre apparaissait coupée.
 */
export default function SupportModal({ onClose }: { onClose: () => void }) {
  const [ouvert, setOuvert] = useState(true)
  const [contact, setContact] = useState<ContactSupport | null>(null)
  const [erreur, setErreur] = useState('')
  const [chargement, setChargement] = useState(true)
  const [copie, setCopie] = useState(false)
  const boutonFermer = useRef<HTMLButtonElement>(null)

  const fermer = useCallback(() => setOuvert(false), [])

  const charger = useCallback(() => {
    setChargement(true)
    setErreur('')
    supportApi
      .contact()
      .then(setContact)
      .catch((e: unknown) =>
        setErreur(e instanceof Error ? e.message : 'Les coordonnées sont momentanément indisponibles.'),
      )
      .finally(() => setChargement(false))
  }, [])

  useEffect(() => {
    charger()
  }, [charger])

  // Échap ferme la fenêtre ; la page derrière ne défile pas tant qu'elle est ouverte
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fermer()
    }
    window.addEventListener('keydown', surTouche)
    const ancien = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    boutonFermer.current?.focus()
    return () => {
      window.removeEventListener('keydown', surTouche)
      document.body.style.overflow = ancien
    }
  }, [fermer])

  async function copier() {
    if (!contact) return
    try {
      await navigator.clipboard.writeText(contact.telephone)
    } catch {
      const zone = document.createElement('textarea')
      zone.value = contact.telephone
      document.body.appendChild(zone)
      zone.select()
      document.execCommand('copy')
      zone.remove()
    }
    setCopie(true)
    setTimeout(() => setCopie(false), 2000)
  }

  return createPortal(
    // onExitComplete : la fenêtre se ferme en douceur, puis le parent la retire
    <AnimatePresence onExitComplete={onClose}>
      {ouvert && (
        <motion.div
          key="support"
          className="fixed inset-0 z-[80] flex items-end justify-center bg-bordeaux-900/60 p-4 backdrop-blur-sm sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={fermer}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="support-titre"
            className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/20 bg-white shadow-[0_30px_90px_-20px_rgba(51,0,13,0.7)]"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* En-tête */}
            <div className="relative overflow-hidden bg-gradient-to-br from-bordeaux-900 via-bordeaux-900 to-bordeaux-600 px-8 pb-12 pt-8 text-center text-white">
              <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-gold/25 blur-2xl" />
              <div className="pointer-events-none absolute -bottom-12 -left-8 h-36 w-36 rounded-full bg-white/10 blur-2xl" />

              <button
                ref={boutonFermer}
                onClick={fermer}
                aria-label="Fermer"
                className="absolute right-4 top-4 cursor-pointer rounded-full p-2 text-white/70 transition hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
              >
                <X size={18} />
              </button>

              <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/10 ring-1 ring-gold/60 backdrop-blur">
                <LifeBuoy size={28} className="text-gold" />
              </div>
              <h2 id="support-titre" className="relative mt-4 font-display text-2xl font-bold">
                Aide et support
              </h2>
              <div className="relative mx-auto mt-3 h-0.5 w-12 rounded-full bg-gradient-to-r from-transparent via-gold to-transparent" />
              <p className="relative mx-auto mt-3 max-w-xs text-sm text-ivory/80">
                Un problème technique ? Contactez le technicien de SmartCampus.
              </p>
            </div>

            {/* Contenu */}
            <div className="relative -mt-6 rounded-t-3xl bg-white px-6 pb-6 pt-6">
              {chargement && (
                <div className="flex items-center gap-4 rounded-2xl bg-ivory p-5" aria-busy="true">
                  <div className="h-16 w-16 shrink-0 animate-pulse rounded-full bg-slate-200" />
                  <div className="flex-1 space-y-3">
                    <div className="h-3 w-1/2 animate-pulse rounded bg-slate-200" />
                    <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200" />
                    <div className="h-4 w-1/2 animate-pulse rounded bg-slate-200" />
                  </div>
                </div>
              )}

              {!chargement && erreur && (
                <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-center">
                  <p className="text-sm text-red-700">{erreur}</p>
                  <button
                    onClick={charger}
                    className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-50"
                  >
                    <RefreshCw size={14} /> Réessayer
                  </button>
                </div>
              )}

              {!chargement && !erreur && contact && (
                <div className="rounded-2xl border border-gold/30 bg-ivory p-5">
                  <div className="flex items-center gap-4">
                    <div
                      aria-hidden="true"
                      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-bordeaux-600 to-bordeaux-900 font-display text-xl font-bold text-white ring-2 ring-gold ring-offset-2 ring-offset-ivory"
                    >
                      {initiales(contact.nomTechnicien)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                        Technicien SmartCampus
                      </p>
                      <p className="truncate font-display text-lg font-bold text-bordeaux-900">
                        {contact.nomTechnicien}
                      </p>
                      <p className="mt-0.5 flex items-center gap-2 text-base font-semibold tracking-wide text-bordeaux-600">
                        <Phone size={15} className="text-gold" />
                        {contact.telephone}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <a
                      href={`tel:${contact.telephone.replace(/[^+\d]/g, '')}`}
                      className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-bordeaux-600 to-bordeaux-700 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-bordeaux-600/30 transition hover:-translate-y-0.5 hover:shadow-xl focus:outline-none focus-visible:ring-4 focus-visible:ring-bordeaux-600/30"
                    >
                      <Phone size={16} /> Appeler
                    </a>
                    <button
                      type="button"
                      onClick={copier}
                      aria-live="polite"
                      className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-gold hover:text-bordeaux-600 focus:outline-none focus-visible:ring-4 focus-visible:ring-gold/30"
                    >
                      {copie ? (
                        <>
                          <Check size={16} className="text-emerald-600" /> Copié
                        </>
                      ) : (
                        <>
                          <Copy size={16} /> Copier
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              <button
                onClick={fermer}
                className="mt-4 w-full cursor-pointer rounded-xl py-2.5 text-sm font-medium text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
              >
                Fermer
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
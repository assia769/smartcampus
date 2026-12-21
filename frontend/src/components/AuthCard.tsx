import type { ReactNode } from 'react'
import bg from '../assets/bg.png'
import logo from '../assets/logo.png'

export default function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div
      className="relative flex min-h-screen items-center justify-center bg-cover bg-center bg-fixed px-4 py-12"
      style={{ backgroundImage: `url(${bg})` }}
    >
      <div className="absolute inset-0 bg-gradient-to-b from-bordeaux-900/60 via-black/50 to-black/80" />
      <div className="relative z-10 w-full max-w-md rounded-3xl border border-white/40 bg-white/85 p-8 shadow-2xl backdrop-blur-xl sm:p-10">
        <div className="flex justify-center">
          <img src={logo} alt="Logo Smart Campus" className="h-auto w-28 drop-shadow-md" />
        </div>
        <h1 className="mt-6 text-center font-display text-xl font-bold tracking-wide text-slate-900">
          {title}
        </h1>
        <div className="mx-auto mt-3 h-0.5 w-14 rounded-full bg-gradient-to-r from-transparent via-gold to-transparent" />
        {children}
      </div>
    </div>
  )
}
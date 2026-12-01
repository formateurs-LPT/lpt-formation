'use client'
// Écran de diffusion de l'atelier SAV (01/12) : adresse courte à taper sur le navigateur
// de la télé (comme le diffuseur de l'app formation). Renvoie vers la page de diffusion
// statique en lui donnant l'accès à la connexion en direct de l'atelier (clé publique).
import { useEffect } from 'react'

export default function DiffusionSav() {
  useEffect(() => {
    const p = new URLSearchParams({
      sb: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
      k: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
    })
    // En ligne, Vercel sert la page sans extension (/maquette-sav/diffusion/) ; en local, avec (.html)
    fetch('/maquette-sav/diffusion/', { method: 'HEAD', cache: 'no-store' })
      .then(r => r.ok ? '/maquette-sav/diffusion/' : '/maquette-sav/diffusion.html')
      .catch(() => '/maquette-sav/diffusion.html')
      .then(adresse => window.location.replace(adresse + '?' + p.toString()))
  }, [])
  return <div style={{ position: 'fixed', inset: 0, background: '#10141f' }} />
}

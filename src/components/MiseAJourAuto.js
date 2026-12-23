'use client'
// Mise à jour automatique (23/12, test Lipto avec Thomas et Valentine) : une
// page déjà ouverte — surtout l'app installée sur l'écran d'accueil d'un
// téléphone, sans bouton pour recharger — gardait l'ancienne version après
// une mise en ligne (les vrai/faux restaient refusés alors que la correction
// était en ligne). Toutes les minutes et à chaque réveil de l'écran, on lit
// /version.json ; si la version a changé, on recharge la page, sauf pendant
// qu'un formé écrit (on attend qu'il ait fini).
// Seulement sur les téléphones des formés et la TV : leur état est dans la
// salle, un rechargement les remet au même endroit. Jamais sur l'écran du
// formateur (une partie de simulation en cours serait perdue).
import { useEffect } from 'react'

const MA_VERSION = process.env.NEXT_PUBLIC_VERSION || ''

const enTrainDEcrire = () => {
  const e = document.activeElement
  return !!e && (e.tagName === 'TEXTAREA' || (e.tagName === 'INPUT' && !['button', 'checkbox', 'radio'].includes(e.type))) && !!e.value
}

export default function MiseAJourAuto() {
  useEffect(() => {
    if (!MA_VERSION || MA_VERSION.startsWith('local-')) return
    let vivant = true
    let nouvelle = false
    const recharger = () => { if (vivant && nouvelle && !enTrainDEcrire()) window.location.reload() }
    const verifier = async () => {
      try {
        const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
        if (!r.ok) return
        const { version } = await r.json()
        if (version && version !== MA_VERSION) { nouvelle = true; recharger() }
      } catch {}
    }
    verifier()
    const t = setInterval(() => { if (nouvelle) recharger(); else verifier() }, 60 * 1000)
    const reveil = () => { if (document.visibilityState === 'visible') verifier() }
    document.addEventListener('visibilitychange', reveil)
    return () => { vivant = false; clearInterval(t); document.removeEventListener('visibilitychange', reveil) }
  }, [])
  return null
}

'use client'
// Espace de Kevin (03/12) : à la connexion de Kevin — et de lui seul — un
// accueil sobre à deux tuiles : « Formation » (le tableau de bord formateur
// habituel) et « Applications » (les apps lunettes.com de Paul + le suivi en
// direct des formateurs). Les autres formateurs ne passent jamais par ici.
// Suivi : une seule lecture groupée toutes les 30 s, et seulement quand la
// page est affichée à l'écran (rien quand l'onglet est en arrière-plan).
import { useEffect, useState } from 'react'
import { sbSelect } from '@/lib/supabase'
import { MODULE_DATA } from '@/lib/modulesData'
import { trainerLoginFromDisplayName } from '@/lib/sessionRoom'
import { chargerSemaine, debutSemaine, debutJour, compteRenduOuvert, recapOuvert, etatRapports, jourRecap, jourRapports, semaineSpeciale, HEURE_COMPTE_RENDU, HEURE_RAPPORTS } from '@/lib/semaineFormateurs'

export const estKevin = (nom) => trainerLoginFromDisplayName(nom) === 'kevin'

const COULEURS = ['#5e5ce6', '#ff9f0a', '#30b0c7', '#34c759', '#ff375f', '#af52de', '#0a84ff']

const nomModule = (m) => {
  if (!m) return 'Accueil'
  if (m.startsWith('lipto-')) return 'Apprendre avec Lipto'
  if (m === 'mini-jeux') return 'Mini-jeux'
  return MODULE_DATA[m]?.label || m
}
const heure = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ')
const duree = (ms) => {
  const min = Math.max(0, Math.round(ms / 60000))
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`
}
// Jour de formation : jours ouvrés depuis l'ouverture de la salle
function jourDeFormation(debut) {
  const d = new Date(debut); d.setHours(0, 0, 0, 0)
  const auj = new Date(); auj.setHours(0, 0, 0, 0)
  let n = 1
  for (const x = new Date(d); x < auj; x.setDate(x.getDate() + 1)) { const j = x.getDay(); if (j !== 0 && j !== 6) n++ }
  return Math.min(n, 5)
}
// Où en est le module : page, question, résultats…
function position(s) {
  const p = s.module_page ?? 0, m = s.active_module
  const data = MODULE_DATA[m]
  if (!m) return null
  if (p === -1) return { texte: 'Accueil du module', pc: 0 }
  if (p >= 200) return { texte: 'Résultats', pc: 100 }
  if (p >= 100 && data?.quiz?.length) return { texte: `Question ${p - 99} sur ${data.quiz.length}`, pc: ((p - 99) / data.quiz.length) * 100 }
  if (data?.pages?.length) return { texte: `Page ${p + 1} sur ${data.pages.length}`, pc: ((p + 1) / data.pages.length) * 100 }
  return null
}
// Aucune action dans la salle depuis 20 min : le formateur n'est plus en train de former
const inactive = (s) => !s.activite || Date.now() - s.activite > 20 * 60000

function useSuiviDirect() {
  const [salles, setSalles] = useState(null)
  const [maj, setMaj] = useState(null)
  const [, setTic] = useState(0)
  useEffect(() => {
    let vivant = true
    const lire = async () => {
      if (document.hidden) return
      // Salles ouvertes cette semaine et rattachées à un formateur (les vieilles
      // salles jamais fermées et les anciens codes fixes sont ignorés)
      const depuis = new Date(Date.now() - 7 * 86400000).toISOString()
      const ouvertes = await sbSelect('sessions', `status=eq.active&label=not.is.null&created_at=gte.${depuis}&select=code,label,active_module,module_page,room_type,created_at&order=created_at.asc`).catch(() => null)
      if (!vivant || !ouvertes) return
      const codes = ouvertes.map(s => encodeURIComponent(s.code)).join(',')
      const [etats, presents] = ouvertes.length ? await Promise.all([
        sbSelect('trainer_state', `trainer=in.(${codes})&select=trainer,updated_at,journal:state->journal_modules`).catch(() => []),
        sbSelect('participants', `session_code=in.(${codes})&select=session_code,left_at`).catch(() => []),
      ]) : [[], []]
      if (!vivant) return
      const journal = Object.fromEntries((etats || []).map(e => [e.trainer, Array.isArray(e.journal) ? e.journal : []]))
      const activite = Object.fromEntries((etats || []).map(e => [e.trainer, e.updated_at ? new Date(e.updated_at).getTime() : 0]))
      // formes : formés connectés en ce moment ; passes : formés entrés au moins
      // une fois dans la salle (0 = salle ouverte mais jamais utilisée)
      const nb = {}, passes = {}
      for (const p of presents || []) {
        passes[p.session_code] = (passes[p.session_code] || 0) + 1
        if (!p.left_at) nb[p.session_code] = (nb[p.session_code] || 0) + 1
      }
      setSalles(ouvertes.map(s => ({ ...s, journal: journal[s.code] || [], formes: nb[s.code] || 0, passes: passes[s.code] || 0, activite: activite[s.code] || 0 })))
      setMaj(Date.now())
    }
    lire()
    const t = setInterval(lire, 30000)
    const tic = setInterval(() => setTic(x => x + 1), 15000)
    const vis = () => { if (!document.hidden) lire() }
    document.addEventListener('visibilitychange', vis)
    return () => { vivant = false; clearInterval(t); clearInterval(tic); document.removeEventListener('visibilitychange', vis) }
  }, [])
  return { salles, maj }
}

// Comptes rendus de la semaine (07/12) : relus toutes les 5 min, page affichée
function useSemaine() {
  const [semaine, setSemaine] = useState(null)
  useEffect(() => {
    let vivant = true
    const lire = async () => {
      if (document.hidden) return
      const x = await chargerSemaine().catch(() => null)
      if (vivant && x) setSemaine(x)
    }
    lire()
    const t = setInterval(lire, 300000)
    const vis = () => { if (!document.hidden) lire() }
    document.addEventListener('visibilitychange', vis)
    return () => { vivant = false; clearInterval(t); document.removeEventListener('visibilitychange', vis) }
  }, [])
  return semaine
}
const jourLong = (t) => new Date(t).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
const jourChip = (t) => new Date(t).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })

const SVG = {
  retrait: <><path d="M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1z" /><path d="M8 6H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-2" /><path d="M9 13l2 2 4-4" /></>,
  formation: <><path d="M2 9l10-5 10 5-10 5z" /><path d="M6 11v5c3 2.5 9 2.5 12 0v-5" /><path d="M22 9v6" /></>,
  apps: <><rect x="3" y="3" width="7" height="7" rx="2" /><rect x="14" y="3" width="7" height="7" rx="2" /><rect x="3" y="14" width="7" height="7" rx="2" /><rect x="14" y="14" width="7" height="7" rx="2" /></>,
  sav: <path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L4 16.8 7.2 20l5.3-5.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.4-.6-.6-2.4z" />,
  starlink: <><circle cx="12" cy="12" r="2.2" /><path d="M5 19c-2.5-2.5-2.5-11.5 7-14" /><path d="M19 5c2.5 2.5 2.5 11.5-7 14" /></>,
  labo: <><path d="M9 3h6" /><path d="M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3" /><path d="M7.5 15h9" /></>,
  merch: <><path d="M3 12V4h8l9 9-8 8z" /><circle cx="7.5" cy="8.5" r="1.2" /></>,
  lens: <><circle cx="12" cy="12" r="8" /><path d="M8.5 9.5a4 4 0 0 1 3-2.5" /></>,
  frames: <><circle cx="6.5" cy="14" r="3.5" /><circle cx="17.5" cy="14" r="3.5" /><path d="M10 14c1.2-1 2.8-1 4 0" /><path d="M3 14 4.5 7h2M21 14l-1.5-7h-2" /></>,
  ship: <><path d="M2 7h11v9H2z" /><path d="M13 10h4l3 3v3h-7" /><circle cx="6" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></>,
  planning: <><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="M8 14h2M14 14h2M8 17h2" /></>,
  pilotage: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  fournitures: <><path d="M3 7h18l-1.5 12.5a1 1 0 0 1-1 .9H5.5a1 1 0 0 1-1-.9z" /><path d="M8 7V5a4 4 0 0 1 8 0v2" /></>,
  supervision: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  hardware: <><rect x="4" y="5" width="16" height="11" rx="1.5" /><path d="M2 19h20" /></>,
  suivi: <><path d="M4 5h16v14H4z" /><path d="M8 10l2.5 2.5L16 7" /><path d="M8 16h8" /></>,
  granit: <><path d="M3 19l6-10 4 6 2.5-3.5L21 19z" /><path d="M9 9l1.5 4" /></>,
  stock: <><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M4 7.5l8 4.5 8-4.5" /><path d="M12 12v9" /></>,
  people: <><circle cx="9" cy="8" r="3.2" /><path d="M3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5" /><path d="M16 4.8a3.2 3.2 0 0 1 0 6.4M18 14.8c1.6.7 2.7 2.4 3 5.2" /></>,
}

// Les apps lunettes.com de Paul (reprises du tableau de bord « Apps LPT »),
// précédées des outils de Kevin dans l'app (`vue` : ouverts ici, pas d'URL)
const GROUPES = [
  { titre: 'Mes outils', apps: [
    { nom: 'Test connaissance retrait', desc: 'Équipe retrait · Châtelet', vue: 'kevin-retrait', i: 'retrait', c: '#0a84ff' },
  ] },
  { titre: 'Magasin et clients', apps: [
    { nom: 'SAV', desc: 'Suivi des dossiers après-vente', url: 'https://sav.lunettes.com/login', i: 'sav', c: '#ff9500' },
    { nom: 'Starlink', desc: 'Espace Starlink du SAV', url: 'https://sav.lunettes.com/starlink/', i: 'starlink', c: '#5856d6' },
    { nom: 'Commandes labo', desc: 'Commandes passées au laboratoire', url: 'https://retail.lunettes.com/commandes-labo', i: 'labo', c: '#30b0c7' },
    { nom: 'Merch', desc: 'Merchandising des magasins', url: 'https://merch.lunettes.com/', i: 'merch', c: '#ff2d55' },
  ] },
  { titre: 'Produits', apps: [
    { nom: 'Lens', desc: 'Catalogue des verres', url: 'https://lens.lunettes.com/login', i: 'lens', c: '#007aff' },
    { nom: 'Frames', desc: 'Catalogue des montures', url: 'https://frames.lunettes.com/login', i: 'frames', c: '#1d1d1f' },
  ] },
  { titre: 'Logistique', apps: [
    { nom: 'Ship', desc: 'Expéditions et suivi des envois', url: 'https://ship.lunettes.com/', i: 'ship', c: '#a2845e' },
    { nom: 'Stock', desc: 'Stock des magasins (verres)', url: 'https://stock.lunettes.com/#magasin=75_TURBIGO&type=verres', i: 'stock', c: '#ffcc00' },
    { nom: 'Suivi verre fabrication', desc: 'Verres externes, de B95 au magasin', url: 'https://suivi.lunettes.com/', i: 'suivi', c: '#5ac8fa' },
    { nom: 'Planning', desc: 'Plannings des équipes', url: 'https://planning.lunettes.com/login?return_to=%2F', i: 'planning', c: '#ff3b30' },
    { nom: 'Fournitures', desc: 'Commandes de fournitures Beauchamps', url: 'https://fournitures.lunettes.com/', i: 'fournitures', c: '#ff9f0a' },
    { nom: 'Déclaration matériel', desc: 'Déclarer mon matériel', url: 'https://hardware.lunettes.com/mon-materiel', i: 'hardware', c: '#8e8e93' },
  ] },
  { titre: 'Pilotage et équipes', apps: [
    { nom: 'Pilotage', desc: 'Indicateurs et suivi de l’activité', url: 'https://pilotage.lunettes.com/login', i: 'pilotage', c: '#34c759' },
    { nom: 'Supervision', desc: 'Vue d’ensemble du réseau', url: 'https://supervision.lunettes.com/', i: 'supervision', c: '#636366' },
    { nom: 'People', desc: 'Équipes et collaborateurs', url: 'https://people.lunettes.com/', i: 'people', c: '#af52de' },
    { nom: 'Formation', desc: 'Parcours et sessions de formation', url: 'https://formation.lunettes.com/', i: 'formation', c: '#0a84ff' },
    { nom: 'Granit', desc: 'Plateforme Granit', url: 'https://app.getgranit.ai/login?next=%2F', i: 'granit', c: '#48484a' },
  ] },
]

const Ico = ({ i, c, grand }) => (
  <span className={`ek-ico${grand ? ' grand' : ''}`} style={{ '--c': c }}><svg viewBox="0 0 24 24">{SVG[i]}</svg></span>
)

export function AccueilKevin({ pName, onFormation, onApplications }) {
  const { salles } = useSuiviDirect()
  const enCours = (salles || []).filter(s => s.room_type !== 'test' && s.passes > 0 && !inactive(s)).length
  const prenom = (pName || 'Kevin').split(/\s+/)[0]
  return (
    <div className="ek"><style>{CSS}</style>
      <div className="ek-in ek-centre">
        <div className="ek-dom">LPT Formation</div>
        <h1>Bonjour {prenom}</h1>
        <p className="ek-sub">Où veux-tu aller ?</p>
        <div className="ek-tuiles">
          <button className="ek-tuile" onClick={onFormation}>
            <Ico i="formation" c="#2c2c2e" grand />
            <h2>Formation</h2>
            <p>Ton tableau de bord formateur : ouvrir une salle, lancer les modules, les quiz, Lipto, les rapports.</p>
            <div className="ek-pied"><span>Comme d’habitude</span><b>Ouvrir ›</b></div>
          </button>
          <button className="ek-tuile" onClick={onApplications}>
            <Ico i="apps" c="#0071e3" grand />
            <h2>Applications</h2>
            <p>Les apps lunettes.com de Paul et le suivi en direct de tes formateurs.</p>
            <div className="ek-pied">
              {salles === null ? <span>…</span>
                : enCours ? <span className="ek-vivant"><span className="ek-pulse" />{enCours} formation{enCours > 1 ? 's' : ''} en cours</span>
                : <span>Aucune formation en cours</span>}
              <b>Ouvrir ›</b>
            </div>
          </button>
        </div>
      </div>
    </div>
  )
}

export function AppsKevin({ onAccueil, onOutil }) {
  const { salles, maj } = useSuiviDirect()
  const semaine = useSemaine()
  const [fenetre, setFenetre] = useState(null) // { f, jour } ; jour null = récap de la semaine
  const aujourdhui = new Date(); aujourdhui.setHours(0, 0, 0, 0)
  const rapports = etatRapports()
  const lundi17h = rapports === 'verifie'
  const recapJour = jourRecap()
  return (
    <div className="ek"><style>{CSS}</style>
      <div className="ek-in">
        <button className="ek-retour" onClick={onAccueil}>‹ Accueil</button>
        <h1 style={{ marginTop: 14 }}>Applications</h1>
        <p className="ek-sub">Tes formateurs en direct et tous les outils internes.</p>

        <div className="ek-rub"><h3>Formations de la semaine</h3><span className="ek-vivant"><span className="ek-pulse" />En direct</span><span className="ek-maj">{maj ? `Mis à jour à ${new Date(maj).toLocaleTimeString('fr-FR')}` : 'Chargement…'}</span></div>
        {(() => {
          // Vraies sessions seulement : ni salle test, ni salle où aucun formé
          // n'est jamais entré. Celles sans activité aujourd'hui passent en fin
          // de liste, en grisé avec la date de leur dernière activité.
          // Une carte par formateur de la semaine (du mardi au lundi) : sa salle
          // en direct si elle est ouverte, puis ses comptes rendus
          const debutSem = debutSemaine().getTime()
          const vraies = (salles || []).map((s, i) => ({ s, i, vieille: !s.activite || s.activite < aujourdhui.getTime() }))
            .filter(x => x.s.room_type !== 'test' && x.s.passes > 0 && x.s.activite >= debutSem)
          const prenomDe = (s) => (s.label || '').split(' — ')[1] || s.code
          const noms = [...new Set([...vraies.map(x => prenomDe(x.s)), ...(semaine?.formateurs || []).map(f => f.prenom)])]
          const cartes = noms.map((nom, i) => ({ nom, i, live: vraies.find(x => prenomDe(x.s) === nom), f: semaine?.formateurs.find(f => f.prenom === nom) }))
            .sort((a, b) => (a.live && !a.live.vieille ? 0 : 1) - (b.live && !b.live.vieille ? 0 : 1) || a.nom.localeCompare(b.nom))
          const blocSemaine = (f) => {
            const tous = f.rapports.manquants.length === 0
            return (
              <div className="ek-sem">
                <div className="ek-sem-t">Comptes rendus</div>
                <div className="ek-chips">
                  {f.jours.map(j => {
                    const ouvert = compteRenduOuvert(j.jour)
                    return <button key={j.jour} className="ek-chip" disabled={!ouvert} title={ouvert ? 'Compte rendu de la journée' : `Disponible à ${HEURE_COMPTE_RENDU} h`} onClick={() => setFenetre({ f, jour: j.jour })}>
                      {j.jour === aujourdhui.getTime() ? 'Aujourd’hui' : jourChip(j.jour)}{ouvert ? '' : ` · ${HEURE_COMPTE_RENDU} h`}
                    </button>
                  })}
                  <button className="ek-chip fort" disabled={!recapOuvert()} title={recapOuvert() ? 'Récap de la semaine' : `Disponible ${recapJour} à ${HEURE_COMPTE_RENDU} h`} onClick={() => setFenetre({ f, jour: null })}>
                    Récap de la semaine{recapOuvert() ? '' : ` · ${recapJour.slice(0, 3)}. ${HEURE_COMPTE_RENDU} h`}
                  </button>
                </div>
                <div className="ek-quiz3">
                  {f.quiz.map(q => <span key={q.cle} className={q.fait ? 'ok' : ''}>{q.fait ? '✓' : '○'} {q.nom.replace('Quiz ', '')}</span>)}
                </div>
                {rapports && (
                  lundi17h
                    ? <div className={`ek-rapports ${tous ? 'vert' : 'rouge'}`}>{tous ? '✓ Rapports envoyés' : '✗ Rapports non envoyés'} · {f.rapports.envoyes.length} / {f.formes.length}</div>
                    : <div className="ek-rapports attente">Rapports de la semaine : vérification à {HEURE_RAPPORTS} h</div>
                )}
              </div>
            )
          }
          const carteTerminee = ({ nom, i, f }) => (
            <div key={nom} className="ek-carte">
              <div className="ek-haut">
                <span className="ek-ini" style={{ background: COULEURS[i % COULEURS.length] }}>{nom[0]}</span>
                <div className="ek-qui"><div className="ek-nom">{nom}</div><div className="ek-mode">{f.mode} · {f.formes.length} formé{f.formes.length > 1 ? 's' : ''}</div></div>
                <span className="ek-etat off"><span className="ek-pulse" />Salle fermée</span>
              </div>
              {blocSemaine(f)}
            </div>
          )
          const carte = ({ s, i, vieille }, f) => {
            const [mode, prenom] = (s.label || '').split(' — ')
            const pos = position(s)
            const duJour = s.journal.filter(e => e.t >= aujourdhui.getTime())
            const dernier = s.journal[s.journal.length - 1]
            const depuis = dernier && (dernier.m ?? null) === (s.active_module ?? null) ? dernier.t : null
            const lignes = duJour.map((e, k) => ({ ...e, fin: duJour[k + 1]?.t || Date.now() }))
            const faits = new Set(duJour.filter(e => e.m).map(e => e.m)).size
            const jour = jourDeFormation(s.created_at)
            const test = s.room_type === 'test'
            const dort = inactive(s)
            const heureCourte = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
            const jourCourt = (t) => new Date(t).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
            return (
              <div key={s.code} className={`ek-carte${test ? ' test' : ''}${dort ? ' dort' : ''}${vieille ? ' vieille' : ''}`}>
                <div className="ek-haut">
                  <span className="ek-ini" style={{ background: COULEURS[i % COULEURS.length] }}>{(prenom || s.code)[0]}</span>
                  <div className="ek-qui"><div className="ek-nom">{prenom || s.code}</div><div className="ek-mode">{mode}{test ? '' : ` · ${s.formes} formé${s.formes > 1 ? 's' : ''}`}</div></div>
                  <span className={`ek-etat${s.active_module && !dort ? '' : ' off'}`}><span className="ek-pulse" />{vieille ? 'Pas aujourd’hui' : dort ? `Inactif · ${heureCourte(s.activite)}` : s.active_module ? 'En direct' : 'À l’accueil'}</span>
                </div>
                <div className="ek-module">{nomModule(s.active_module)}</div>
                <div className="ek-s">{vieille
                  ? (s.activite ? `Dernière activité : ${jourCourt(s.activite)} à ${heureCourte(s.activite)}` : 'Aucune activité enregistrée')
                  : [pos?.texte, depuis ? `depuis ${duree(Date.now() - depuis)}` : null].filter(Boolean).join(' · ') || 'Aucun module lancé'}</div>
                {pos && <><div className="ek-barre"><i style={{ width: `${Math.min(100, pos.pc)}%` }} /></div>
                  <div className="ek-bas"><span>{depuis ? `Débuté à ${heure(depuis)}` : ''}</span><span>{Math.round(pos.pc)} %</span></div></>}
                <div className="ek-jour">{[1, 2, 3, 4, 5].map(j => <i key={j} className={j < jour ? 'f' : j === jour ? 'c' : ''} />)}</div>
                <div className="ek-jt">Jour {jour} sur 5 · {faits} module{faits > 1 ? 's' : ''} aujourd’hui · salle {s.code}</div>
                {lignes.length > 0 && (
                  <details className="ek-hist">
                    <summary>La journée</summary>
                    {lignes.map((e, k) => (
                      <div key={k} className={`ek-ligne${e.m ? '' : ' pause'}`}><span>{heure(e.t)}</span><span>{e.m ? nomModule(e.m) : 'Accueil / pause'}</span><span>{duree(e.fin - e.t)}{k === lignes.length - 1 ? '…' : ''}</span></div>
                    ))}
                  </details>
                )}
                {f && blocSemaine(f)}
              </div>
            )
          }
          return (
            <>
              {salles && semaine && !cartes.length && <div className="ek-vide">☕<b>Aucune formation cette semaine</b>Les sessions de tes formateurs s’afficheront ici dès que leurs formés se connecteront.</div>}
              <div className="ek-grille">{cartes.map(c => c.live ? carte({ ...c.live, i: c.i }, c.f) : c.f ? carteTerminee(c) : null)}</div>
            </>
          )
        })()}

        <div className="ek-groupes">
          {GROUPES.map(g => (
            <section key={g.titre} className={`ek-groupe${g.demi ? ' demi' : ''}`}>
              <div className="ek-rub"><h3>{g.titre}</h3></div>
              <div className="ek-apps">
                {g.apps.map(a => a.vue ? (
                  <button key={a.nom} className="ek-app" onClick={() => onOutil(a.vue)}>
                    <Ico i={a.i} c={a.c} />
                    <div><b>{a.nom}</b><span>{a.desc}</span></div>
                  </button>
                ) : (
                  <a key={a.nom} className="ek-app" href={a.url} target="_blank" rel="noopener noreferrer">
                    <Ico i={a.i} c={a.c} />
                    <div><b>{a.nom}</b><span>{a.desc}</span></div>
                  </a>
                ))}
              </div>
            </section>
          ))}
        </div>
        {fenetre && <FenetreCompteRendu f={fenetre.f} jour={fenetre.jour} onFermer={() => setFenetre(null)} />}
        <div className="ek-note">Comptes rendus : chaque journée à partir de {HEURE_COMPTE_RENDU} h, le récap de la semaine le {recapJour} à {HEURE_COMPTE_RENDU} h, les rapports aux managers vérifiés le {jourRapports()} à {HEURE_RAPPORTS} h ; {semaineSpeciale() ? 'semaine de Noël : formation du lundi au jeudi.' : 'nouvelle semaine le mardi matin.'} Le temps par module est compté à partir de son lancement par le formateur. Une lecture toutes les 30 s, seulement quand cette page est affichée.</div>
      </div>
    </div>
  )
}

// Compte rendu d'une journée (jour) ou récap de la semaine (jour null)
function FenetreCompteRendu({ f, jour, onFermer }) {
  useEffect(() => {
    const t = (e) => { if (e.key === 'Escape') onFermer() }
    window.addEventListener('keydown', t)
    return () => window.removeEventListener('keydown', t)
  }, [onFermer])
  const j = jour != null ? f.jours.find(x => x.jour === jour) : null
  const hh = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ')
  const hm = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  const ligneQuiz = (q) => (
    <div key={q.cle} className={`ek-cr-quiz ${q.fait ? 'ok' : 'non'}`}>
      <span className="ic">{q.fait ? '✓' : '✗'}</span>
      <div style={{ flex: 1 }}><b>{q.nom}</b>
        <span>{q.fait ? `Fait le ${jourLong(q.le)} à ${hh(q.le)} · ${q.formes} / ${q.sur} formés · ${q.questions} questions` : 'Pas réalisé'}</span></div>
      {q.fait && <span className="pc">{q.reussite} %</span>}
    </div>
  )
  const modules = (liste) => (
    <div className="ek-cr-table">
      {liste.map(x => (
        <div key={x.m} className="ek-ligne"><span>{x.debut ? hh(x.debut) : `${x.jours} j`}</span><span>{nomModule(x.m)}</span><span>{duree(x.temps)}</span></div>
      ))}
      {!liste.length && <div className="ek-cr-vide">Aucun module enregistré</div>}
    </div>
  )
  return (
    <div className="ek-voile" onClick={onFermer}>
      <div className="ek-fen" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="ek-fen-haut">
          <div><div className="ek-dom">{j ? 'Compte rendu de la journée' : 'Récap de la semaine'}</div>
            <h2>{f.prenom} · {j ? jourLong(j.jour) : `${f.jours.length} jour${f.jours.length > 1 ? 's' : ''} de formation`}</h2>
            <div className="ek-mode">{f.mode} · {f.formes.length} formé{f.formes.length > 1 ? 's' : ''} · salle {f.codes.join(', ')}</div></div>
          <button className="ek-x" onClick={onFermer} aria-label="Fermer">✕</button>
        </div>

        {j ? (
          <>
            <div className="ek-cr-stats">
              <div><b>{hh(j.debut)}</b><span>Première action</span></div>
              <div><b>{hh(j.fin)}</b><span>Dernière action</span></div>
              <div><b>{duree(j.tempsModules)}</b><span>Dans les modules</span></div>
              <div><b>{j.formesActifs} / {f.formes.length}</b><span>Formés actifs</span></div>
            </div>
            <h4>Déroulé de la journée</h4>
            <div className="ek-cr-table">
              {j.deroule.map((x, k) => (
                <div key={k} className={`ek-ligne deroule${x.m ? '' : ' pause'}`}><span>{hm(x.debut)} – {hm(x.fin)}</span><span>{x.m ? nomModule(x.m) : 'Accueil / pause'}</span><span>{duree(x.fin - x.debut)}</span></div>
              ))}
              {!j.deroule.length && <div className="ek-cr-vide">Aucun module enregistré</div>}
            </div>
            <h4>Temps par module</h4>
            {modules([...j.modules].sort((a, b) => b.temps - a.temps))}
            {j.pause > 0 && <div className="ek-cr-note">Accueil ou pause : {duree(j.pause)}</div>}
            <h4>Quiz du jour</h4>
            {j.quiz.length ? j.quiz.map(ligneQuiz) : <div className="ek-cr-vide">Aucun quiz Jour 1, 2 ou 3 aujourd’hui</div>}
          </>
        ) : (
          <>
            <div className="ek-cr-stats">
              <div><b>{f.jours.length}</b><span>Jours de formation</span></div>
              <div><b>{duree(f.tempsModules)}</b><span>Dans les modules</span></div>
              <div><b>{f.quiz.filter(q => q.fait).length} / 3</b><span>Quiz J1 · J2 · J3</span></div>
              <div className={f.rapports.manquants.length ? 'rouge' : 'vert'}><b>{f.rapports.envoyes.length} / {f.formes.length}</b><span>Rapports envoyés</span></div>
            </div>
            <h4>Quiz Jour 1, 2 et 3</h4>
            {f.quiz.map(ligneQuiz)}
            <h4>Jour par jour</h4>
            <div className="ek-cr-table">
              {f.jours.map(x => (
                <div key={x.jour} className="ek-ligne jours"><span>{jourChip(x.jour)}</span><span>{hh(x.debut)} → {hh(x.fin)} · {x.modules.length} module{x.modules.length > 1 ? 's' : ''}</span><span>{duree(x.tempsModules)}</span></div>
              ))}
            </div>
            <h4>Temps par module sur la semaine</h4>
            {modules(f.modules)}
            {f.connexion.length > 0 && <>
              <h4>Temps de connexion des formés</h4>
              <div className="ek-cr-table">
                {f.connexion.map(c => <div key={c.nom} className="ek-ligne deux"><span>{c.nom}</span><span>{duree(c.secondes * 1000)}</span></div>)}
              </div>
            </>}
            {f.rapports.manquants.length > 0 && <div className="ek-cr-note rouge">Rapport pas encore envoyé : {f.rapports.manquants.join(', ')}</div>}
          </>
        )}
        <div className="ek-cr-note">Heures de la salle : première et dernière action enregistrées (modules lancés, réponses des formés). Temps par module compté de son lancement à l’action suivante.</div>
      </div>
    </div>
  )
}

const CSS = `
.ek { min-height: 100vh; background: #f5f5f7; color: #1d1d1f; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif; -webkit-font-smoothing: antialiased; letter-spacing: -.01em; }
.ek-in { max-width: 1080px; margin: 0 auto; padding: 48px 16px 80px; }
.ek-centre { min-height: 100vh; display: flex; flex-direction: column; justify-content: center; }
.ek-dom { font-size: 15px; font-weight: 600; color: #6e6e73; }
.ek h1 { font-size: clamp(34px, 5vw, 52px); font-weight: 700; letter-spacing: -1.5px; margin: 4px 0 0; }
.ek-sub { font-size: 17px; color: #6e6e73; margin: 10px 0 0; }
.ek-tuiles { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 44px; }
.ek-tuile { all: unset; box-sizing: border-box; cursor: pointer; background: #fff; border-radius: 28px; padding: 36px 34px; min-height: 340px; display: flex; flex-direction: column; transition: transform .25s, box-shadow .25s; }
.ek-tuile:hover { transform: translateY(-3px); box-shadow: 0 1px 2px rgba(0,0,0,.04), 0 12px 32px rgba(0,0,0,.08); }
.ek-tuile:focus-visible { box-shadow: 0 0 0 3px rgba(0,113,227,.45); }
.ek-tuile h2 { font-size: 30px; font-weight: 700; letter-spacing: -.8px; margin: 64px 0 6px; }
.ek-tuile p { margin: 0; flex: 1; color: #6e6e73; font-size: 15px; line-height: 1.45; }
.ek-pied { margin-top: 22px; padding-top: 16px; border-top: .5px solid #e5e5ea; display: flex; justify-content: space-between; font-size: 13px; color: #6e6e73; }
.ek-pied b { color: #0071e3; font-weight: 600; }
.ek-ico { width: 42px; height: 42px; border-radius: 11px; display: grid; place-items: center; flex-shrink: 0; background: linear-gradient(180deg, color-mix(in srgb, var(--c) 82%, white), var(--c)); }
.ek-ico.grand { width: 64px; height: 64px; border-radius: 16px; }
.ek-ico svg { width: 22px; height: 22px; stroke: #fff; fill: none; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.ek-ico.grand svg { width: 32px; height: 32px; }
.ek-vivant { display: inline-flex; align-items: center; gap: 6px; color: #248a3d; font-weight: 600; font-size: 12.5px; }
.ek-pulse { width: 7px; height: 7px; border-radius: 50%; background: currentColor; animation: ekp 1.8s infinite; }
@keyframes ekp { 0% { box-shadow: 0 0 0 0 rgba(48,161,78,.45) } 70% { box-shadow: 0 0 0 8px rgba(48,161,78,0) } 100% { box-shadow: 0 0 0 0 rgba(48,161,78,0) } }
.ek-retour { all: unset; cursor: pointer; color: #0071e3; font-size: 15px; font-weight: 500; }
.ek-rub { display: flex; align-items: center; gap: 10px; margin: 40px 4px 12px; }
.ek-rub h3 { font-size: 13px; font-weight: 600; color: #6e6e73; text-transform: uppercase; letter-spacing: .06em; margin: 0; }
.ek-maj { margin-left: auto; color: #a1a1a6; font-size: 12.5px; }
.ek-grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 16px; }
.ek-carte { background: #fff; border-radius: 22px; padding: 20px 22px; }
.ek-carte.test { opacity: .6; }
.ek-carte.dort .ek-module, .ek-carte.dort .ek-barre i { opacity: .45; }
.ek-carte.vieille { opacity: .55; }

.ek-haut { display: flex; align-items: center; gap: 12px; }
.ek-ini { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; color: #fff; font-weight: 700; flex-shrink: 0; }
.ek-qui { min-width: 0; }
.ek-nom { font-size: 17px; font-weight: 700; }
.ek-mode { font-size: 12px; color: #6e6e73; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ek-etat { margin-left: auto; font-size: 12px; font-weight: 600; color: #248a3d; display: flex; align-items: center; gap: 6px; white-space: nowrap; }
.ek-etat.off { color: #a1a1a6; } .ek-etat.off .ek-pulse { animation: none; }
.ek-module { font-size: 21px; font-weight: 700; letter-spacing: -.4px; margin-top: 16px; line-height: 1.15; }
.ek-s { font-size: 13.5px; color: #6e6e73; margin-top: 3px; }
.ek-barre { height: 6px; background: #e5e5ea; border-radius: 6px; overflow: hidden; margin-top: 12px; }
.ek-barre i { display: block; height: 100%; border-radius: 6px; background: #1d1d1f; transition: width .6s; }
.ek-bas { display: flex; justify-content: space-between; font-size: 12.5px; color: #6e6e73; margin-top: 8px; }
.ek-jour { margin-top: 14px; padding-top: 12px; border-top: .5px solid #e5e5ea; display: flex; gap: 4px; }
.ek-jour i { flex: 1; height: 4px; border-radius: 4px; background: #e5e5ea; }
.ek-jour i.f { background: #34c759; } .ek-jour i.c { background: #0071e3; }
.ek-jt { font-size: 12px; color: #a1a1a6; margin-top: 6px; }
.ek-hist { margin-top: 10px; font-size: 13px; }
.ek-hist summary { cursor: pointer; color: #0071e3; font-weight: 500; list-style: none; }
.ek-hist summary::-webkit-details-marker { display: none; }
.ek-hist summary::after { content: ' ›'; }
.ek-hist[open] summary::after { content: ' ⌄'; }
.ek-ligne { display: grid; grid-template-columns: 62px 1fr auto; gap: 8px; padding: 7px 0; border-bottom: .5px solid #e5e5ea; font-variant-numeric: tabular-nums; }
.ek-ligne span:first-child, .ek-ligne span:last-child { color: #6e6e73; }
.ek-ligne.pause { color: #a1a1a6; }
.ek-vide { background: #fff; border-radius: 22px; padding: 32px 24px; text-align: center; color: #6e6e73; display: flex; flex-direction: column; gap: 6px; font-size: 15px; }
.ek-vide b { color: #1d1d1f; font-size: 18px; }
.ek-groupes { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); column-gap: 16px; }
.ek-groupe { grid-column: span 4; min-width: 0; }
.ek-groupe.demi { grid-column: span 2; }
.ek-apps { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
.ek-groupe.demi .ek-apps { grid-template-columns: repeat(2, minmax(0, 1fr)); }
button.ek-app { border: none; font: inherit; text-align: left; cursor: pointer; }
.ek-app { background: #fff; border-radius: 18px; padding: 18px; display: flex; flex-direction: column; gap: 12px; color: inherit; text-decoration: none; transition: transform .25s, box-shadow .25s; min-width: 0; }
.ek-app:hover { transform: translateY(-2px); box-shadow: 0 1px 2px rgba(0,0,0,.04), 0 8px 24px rgba(0,0,0,.06); }
.ek-app b { font-size: 16px; font-weight: 600; }
.ek-app span:not(.ek-ico) { font-size: 12.5px; color: #6e6e73; display: block; margin-top: 2px; }
.ek-note { font-size: 12px; color: #a1a1a6; margin: 28px 6px 0; }
.ek-sem { margin-top: 14px; padding-top: 12px; border-top: .5px solid #e5e5ea; }
.ek-sem-t { font-size: 12px; font-weight: 600; color: #6e6e73; text-transform: uppercase; letter-spacing: .05em; }
.ek-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.ek-chip { all: unset; cursor: pointer; font-size: 12.5px; font-weight: 600; color: #0071e3; background: #f0f6ff; border-radius: 20px; padding: 5px 11px; }
.ek-chip.fort { background: #0071e3; color: #fff; }
.ek-chip:disabled { cursor: default; color: #a1a1a6; background: #f2f2f4; }
.ek-quiz3 { display: flex; gap: 12px; margin-top: 10px; font-size: 12.5px; color: #a1a1a6; font-weight: 600; }
.ek-quiz3 .ok { color: #248a3d; }
.ek-rapports { margin-top: 10px; font-size: 13px; font-weight: 700; border-radius: 10px; padding: 8px 12px; }
.ek-rapports.vert { background: #e8f8ec; color: #1f7a36; }
.ek-rapports.rouge { background: #fdecec; color: #c4271c; }
.ek-rapports.attente { background: #f2f2f4; color: #6e6e73; font-weight: 600; }
.ek-voile { position: fixed; inset: 0; z-index: 500; background: rgba(0,0,0,.32); display: flex; align-items: center; justify-content: center; padding: 16px; }
.ek-fen { background: #fff; border-radius: 24px; width: min(640px, 100%); max-height: calc(100vh - 32px); overflow-y: auto; padding: 26px 26px 22px; box-shadow: 0 24px 70px rgba(0,0,0,.25); }
.ek-fen-haut { display: flex; align-items: flex-start; gap: 12px; }
.ek-fen-haut > div { flex: 1; min-width: 0; }
.ek-fen h2 { font-size: 24px; font-weight: 700; letter-spacing: -.5px; margin: 2px 0 2px; }
.ek-fen h4 { font-size: 12px; font-weight: 600; color: #6e6e73; text-transform: uppercase; letter-spacing: .05em; margin: 22px 0 6px; }
.ek-x { all: unset; cursor: pointer; width: 32px; height: 32px; border-radius: 50%; background: #f2f2f4; display: grid; place-items: center; color: #6e6e73; flex-shrink: 0; }
.ek-cr-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-top: 18px; }
.ek-cr-stats > div { background: #f5f5f7; border-radius: 14px; padding: 12px; display: flex; flex-direction: column; gap: 2px; }
.ek-cr-stats b { font-size: 19px; font-weight: 700; letter-spacing: -.3px; font-variant-numeric: tabular-nums; }
.ek-cr-stats span { font-size: 12px; color: #6e6e73; }
.ek-cr-stats .vert { background: #e8f8ec; } .ek-cr-stats .vert b { color: #1f7a36; }
.ek-cr-stats .rouge { background: #fdecec; } .ek-cr-stats .rouge b { color: #c4271c; }
.ek-cr-table { font-size: 14px; }
.ek-ligne.jours { grid-template-columns: 70px 1fr auto; }
.ek-ligne.deroule { grid-template-columns: 112px 1fr auto; }
.ek-ligne.deroule span:first-child { white-space: nowrap; }
.ek-ligne.deux { grid-template-columns: 1fr auto; }
.ek-cr-quiz { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 12px; margin-top: 6px; }
.ek-cr-quiz.ok { background: #e8f8ec; } .ek-cr-quiz.non { background: #fdecec; }
.ek-cr-quiz .ic { width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; color: #fff; font-weight: 800; flex-shrink: 0; }
.ek-cr-quiz.ok .ic { background: #34c759; } .ek-cr-quiz.non .ic { background: #ff3b30; }
.ek-cr-quiz b { display: block; font-size: 14.5px; }
.ek-cr-quiz span:not(.ic):not(.pc) { font-size: 12.5px; color: #6e6e73; }
.ek-cr-quiz .pc { font-size: 17px; font-weight: 700; }
.ek-cr-vide { color: #a1a1a6; font-size: 13.5px; padding: 6px 0; }
.ek-cr-note { font-size: 12px; color: #a1a1a6; margin-top: 14px; }
.ek-cr-note.rouge { color: #c4271c; font-weight: 600; font-size: 13px; }
@media (max-width: 800px) {
  .ek-tuiles { grid-template-columns: 1fr; }
  .ek-tuile { min-height: 0; padding: 26px 24px; }
  .ek-tuile h2 { margin-top: 28px; }
  .ek-apps, .ek-groupe.demi .ek-apps { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .ek-groupe.demi { grid-column: span 4; }
}
@media (max-width: 480px) {
  .ek-cr-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .ek-fen { padding: 20px 16px; }
  .ek-apps, .ek-groupe.demi .ek-apps { grid-template-columns: 1fr; }
  .ek-app { flex-direction: row; align-items: center; padding: 14px 16px; }
}
`

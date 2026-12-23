'use client'
import { useState, useEffect, useRef } from 'react'
import Login from '@/components/Login'
import Topbar from '@/components/Topbar'
import Toast, { useToast } from '@/components/Toast'
import Dashboard from '@/components/Dashboard'
import ParticipantView from '@/components/ParticipantView'
import MiseAJourAuto from '@/components/MiseAJourAuto'
import { AccueilKevin, AppsKevin, estKevin } from '@/components/kevin/EspaceKevin'
import AuditRetrait from '@/components/kevin/AuditRetrait'
import { sbUpsert, sbUpdate, SESSION_CODE, getTrainerFromDB, ensureSession, getRuntimeSessionCode, getActiveSessionCode, setRoomSharedState, setSharedState, noterDansJournal } from '@/lib/supabase'
import { resolveParticipantName } from '@/lib/participantNames'
import { resolveParticipantSessionCode, participantJoinBlockedMessage } from '@/lib/participantSession'
import { canParticipantJoinSession, getCategoryJoinDeniedMessage } from '@/lib/formationCategories'
import { TRAINER_CANONICAL } from '@/lib/constants'
import { getTrainerCredentials } from '@/lib/env'
import { captureParticipantRoomFromUrl, captureTvRoomFromUrl, buildTvUrl, isDynamicRoomCode, setParticipantSessionCode, getLegacySessionCode } from '@/lib/sessionCode'
import { useIsMobile } from '@/lib/useIsMobile'
import { getLiveTrainerRoomCode, trainerLoginFromDisplayName } from '@/lib/sessionRoom'
import { useOnlineCount } from '@/lib/useOnlineCount'
import ModuleTypesVerres from '@/components/modules/ModuleTypesVerres'
import ModuleProgressif from '@/components/modules/ModuleProgressif'
import ModulePDM from '@/components/modules/ModulePDM'
import ModuleOptique from '@/components/modules/ModuleOptique'
import ModuleOffres from '@/components/modules/ModuleOffres'
import ModuleEntreprise from '@/components/modules/ModuleEntreprise'
import ModuleTrameAccueil from '@/components/modules/ModuleTrameAccueil'
import ModuleTrameComplete from '@/components/modules/ModuleTrameComplete'
import { TRAME_FRANCE_DECK } from '@/lib/trameAccueilFranceData'
import ModuleReveilAcquis from '@/components/modules/ModuleReveilAcquis'
import ModuleMontures from '@/components/modules/ModuleMontures'
import ModuleMiniJeux from '@/components/modules/ModuleMiniJeux'
import ModuleQuizFinal from '@/components/modules/ModuleQuizFinal'
import ModuleQuizFinalBelgique from '@/components/modules/ModuleQuizFinalBelgique'
import ModuleSimulationAccueil from '@/components/modules/ModuleSimulationAccueil'
import ModuleQuizJ1 from '@/components/modules/ModuleQuizJ1'
import ModuleQuizJ2 from '@/components/modules/ModuleQuizJ2'
import ModuleMutuelles from '@/components/modules/ModuleMutuelles'
import ModuleRemboursementFrance from '@/components/modules/ModuleRemboursementFrance'
import ModuleParcoursRembourses from '@/components/modules/ModuleParcoursRembourses'
import ModuleLptSante from '@/components/modules/ModuleLptSante'
import ModuleAtelierPEC from '@/components/modules/ModuleAtelierPEC'
import ModuleApresFormationFormateur from '@/components/modules/ModuleApresFormationSession'
import ModuleRetraits from '@/components/modules/ModuleRetraits'
import ModuleAjustages from '@/components/modules/ModuleAjustages'
import ModuleRAZ from '@/components/modules/ModuleRAZ'
import ModuleMontage from '@/components/modules/ModuleMontage'
import ModuleMonturesOutlet from '@/components/modules/ModuleMonturesOutlet'
import IdeesButton from '@/components/IdeesButton'
import TrainerQuestionsPanel from '@/components/TrainerQuestionsPanel'
import PlanningPage from '@/components/PlanningPage'
import TVView from '@/components/TVView'
import ParticipantModuleView from '@/components/ParticipantModuleView'

export default function Page() {
  const isMobile = useIsMobile(640)
  const [view, setView] = useState('landing') // landing | dashboard | participant | module-types-verres
  const scrollAreaRef = useRef(null)
  // Remonte en haut à chaque changement d'écran — sur mobile, le conteneur
  // de défilement est partagé entre toutes les vues (coquille d'app fixe),
  // donc sans ça la position de scroll d'une vue reste collée à la suivante
  // (ex: contenu masqué sous la barre du haut en arrivant sur "Suivi magasin"
  // si le tableau de bord avait été défilé avant de cliquer dessus).
  useEffect(() => { if (scrollAreaRef.current) scrollAreaRef.current.scrollTop = 0 }, [view])

  // L'ordre des quiz de journée change chaque lundi (quizOrdreSemaine.js) et
  // il est calculé au chargement : une TV ou un téléphone resté ouvert depuis
  // la semaine passée afficherait une autre question que les autres. On
  // recharge donc la page au changement de semaine (aucun appel serveur).
  useEffect(() => {
    const lundi = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime() }
    const semaine = lundi()
    const verifier = () => { if (lundi() !== semaine) window.location.reload() }
    const t = setInterval(verifier, 10 * 60 * 1000)
    document.addEventListener('visibilitychange', verifier)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', verifier) }
  }, [])
  const [pName, setPName] = useState('')
  const [pPrenom, setPPrenom] = useState('')
  const [isTrainer, setIsTrainer] = useState(false)
  const [onlineCount, setOnlineCount] = useState(0)
  const [mode, setMode] = useState(null)
  const [appReady, setAppReady] = useState(false)
  const [displaySessionCode, setDisplaySessionCode] = useState('')
  const [moduleReturnTo, setModuleReturnTo] = useState('onboarding-modules')
  const [rembfrPartie, setRembfrPartie] = useState(null) // Remboursement coupé en deux (jour 2)
  const [returnJourneeBelgique, setReturnJourneeBelgique] = useState(null)
  // Quel écran d'onboarding (sidebar, dans Dashboard.js) retrouver quand on
  // revient d'un module ou qu'on ouvre une salle — Dashboard se démonte
  // entièrement tant qu'un module plein écran est affiché (vue 'module-xxx'
  // au niveau de cette page), donc son propre état interne (activeView) est
  // perdu ; ce prop lui redit où se replacer dès qu'il remonte.
  const [dashboardResume, setDashboardResume] = useState(null)
  const { message, toast } = useToast()

  useOnlineCount({
    enabled: appReady && isTrainer && view === 'dashboard',
    onCount: setOnlineCount,
  })

  // Reconnexion automatique des formés sur un simple rafraîchissement (F5,
  // verrouillage/déverrouillage du tel...) : sessionStorage survit à un
  // rechargement de page mais est vidé quand l'onglet/l'appli est fermé — ça
  // reproduit exactement "refresh = je reste connecté, fermeture = déconnexion"
  // sans avoir à garder les formés connectés indéfiniment d'une session à l'autre.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const urlMode = params.get('mode')

    const finishBootstrap = async () => {
      let savedTrainer = null

      captureParticipantRoomFromUrl()
      captureTvRoomFromUrl()

      if (urlMode === 'tv' || urlMode === 'participant') {
        setMode(urlMode)
      } else {
        savedTrainer = localStorage.getItem('trainer_name')
        if (savedTrainer) {
          setPName(savedTrainer)
          setIsTrainer(true)
          // Kevin arrive sur son accueil à deux tuiles ; un simple rechargement
          // le laisse là où il était (choix gardé le temps de l'onglet)
          setView(estKevin(savedTrainer) ? (sessionStorage.getItem('kevin_espace') || 'kevin-accueil') : 'dashboard')
        } else if (sessionStorage.getItem('participant_tab_alive') && localStorage.getItem('participant_name')) {
          // Reconnexion silencieuse sur rafraîchissement : on fait confiance au
          // localStorage (comme un "rester connecté" classique) plutôt que de
          // revalider la salle en réseau avant d'afficher quoi que ce soit — un
          // simple aléa réseau pendant cette revalidation forçait sinon une
          // reconnexion manuelle, un problème pire que celui qu'on voulait
          // corriger (incident du 13/08). Si la salle est réellement terminée,
          // useParticipantPresence le détecte une fois monté (isSessionEnded)
          // et affiche l'écran "Session terminée" — pas besoin de le vérifier
          // avant coup.
          setPName(localStorage.getItem('participant_name'))
          setPPrenom(localStorage.getItem('participant_prenom') || '')
          setIsTrainer(false)
          setView('participant')
        }
      }

      if (savedTrainer) {
        const code = await getLiveTrainerRoomCode(trainerLoginFromDisplayName(savedTrainer), savedTrainer)
        setDisplaySessionCode(code || getLegacySessionCode())
      } else if (urlMode !== 'participant') {
        setDisplaySessionCode(getRuntimeSessionCode('participant') || getLegacySessionCode())
      }
      setAppReady(true)
    }

    finishBootstrap()
  }, [])

  useEffect(() => {
    if (!appReady || !isTrainer || view === 'landing') return

    let cancelled = false
    const syncTrainerRoom = async () => {
      const code = await getLiveTrainerRoomCode(trainerLoginFromDisplayName(pName), pName)
      if (!cancelled) setDisplaySessionCode(code || getLegacySessionCode())
    }
    syncTrainerRoom()
    return () => { cancelled = true }
  }, [view, appReady, isTrainer, pName])

  const handleTrainerLogin = async (id, code) => {
    const idRaw = id.trim().toLowerCase()
    const normalized = TRAINER_CANONICAL[idRaw] || idRaw
    if (!normalized) { toast('Entrez votre identifiant'); return }

    const pin = code.trim()
    // Vérification du PIN via .env (comme avant) — pin_hash en BDD est bcrypt, non vérifiable côté navigateur
    let trainers = {}
    try {
      trainers = getTrainerCredentials()
    } catch {
      toast('Configuration formateur manquante (.env)'); return
    }
    if (!trainers[normalized]) { toast('Identifiant inconnu'); return }
    if (trainers[normalized] !== pin) { toast('Code incorrect'); return }

    const dbTrainer = await getTrainerFromDB(normalized)
    const name = dbTrainer?.display_name
      || normalized.charAt(0).toUpperCase() + normalized.slice(1)
    setPName(name)
    setIsTrainer(true)
    localStorage.setItem('trainer_name', name)
    localStorage.removeItem('participant_name')
    localStorage.removeItem('participant_prenom')
    setParticipantSessionCode('')
    try {
      await sbUpsert('sessions', { code: SESSION_CODE, current_step: -1, active_scenario: 0 }, 'code')
      await sbUpdate('sessions', { current_step: -1, active_module: null, module_page: 0 }, 'code=eq.' + SESSION_CODE)
    } catch (e) {
      console.warn('Supabase session init failed (non-blocking):', e)
    }
    const roomCode = await getLiveTrainerRoomCode(normalized, name)
    setDisplaySessionCode(roomCode || getLegacySessionCode())
    sessionStorage.removeItem('kevin_espace')
    setView(estKevin(name) ? 'kevin-accueil' : 'dashboard')
  }

  const handleParticipantJoin = async (nom, prenom) => {
    const nomT = (nom || '').trim()
    const prenomT = (prenom || '').trim()
    if (!nomT || !prenomT) {
      toast('Entrez votre nom et votre prénom')
      return
    }
    const raw = `${nomT} ${prenomT}`

    const resolved = await resolveParticipantName(raw)
    if (!resolved.ok) {
      if (resolved.reason === 'no_session_code') {
        toast('Application mal configurée (code session manquant). Contactez le formateur.')
      } else if (resolved.reason === 'no_list') {
        toast('Liste RH indisponible. Le formateur doit importer « Entrées de la semaine ».')
      } else if (resolved.reason === 'need_full_name') {
        toast('Saisissez nom et prénom (comme sur la ligne bleue « Connexion : … »).')
      } else if (resolved.reason === 'ambiguous_prenom') {
        toast('Plusieurs personnes portent ce prénom — précisez aussi votre nom de famille.')
      } else {
        toast('Nom non reconnu. Vérifiez nom et prénom comme sur « Connexion : … » (Entrées de la semaine).')
      }
      return
    }

    const roomResolved = await resolveParticipantSessionCode(resolved.entry)
    if (!roomResolved.ok) {
      toast(participantJoinBlockedMessage(roomResolved.reason, roomResolved.message))
      return
    }
    if (roomResolved.autoPicked) {
      toast(`Connexion à la salle ${roomResolved.code}`)
    }

    const sessionCode = roomResolved.code
    const session = roomResolved.session
    if (session?.status === 'ended') {
      toast('Cette session est terminée.')
      return
    }

    if (!canParticipantJoinSession(session, resolved.entry)) {
      toast(getCategoryJoinDeniedMessage(session, resolved.entry))
      return
    }

    const canonical = resolved.canonicalName
    const prenomDisplay = resolved.prenom || prenomT || ''
    setPName(canonical)
    setPPrenom(prenomDisplay)
    setIsTrainer(false)
    localStorage.setItem('participant_name', canonical)
    localStorage.setItem('participant_prenom', prenomDisplay)
    localStorage.setItem('participant_joined_at', Date.now().toString())
    sessionStorage.setItem('participant_tab_alive', '1')
    setParticipantSessionCode(sessionCode)
    try {
      await ensureSession(sessionCode)
      await sbUpsert('participants', {
        session_code: sessionCode,
        name: canonical,
        joined_at: new Date().toISOString(),
        left_at: null,
        last_seen_at: new Date().toISOString(),
      }, 'session_code,name')
    } catch (e) {
      console.warn('Supabase participant upsert failed (non-blocking):', e)
    }
    setDisplaySessionCode(sessionCode)
    setView('participant')
  }

  const handleLogout = () => {
    setIsTrainer(false)
    setPName('')
    localStorage.removeItem('trainer_name')
    sessionStorage.removeItem('kevin_espace')
    setView('landing')
  }

  // Espace de Kevin (lui seul) : accueil à deux tuiles ⇄ Formation / Applications
  const allerEspaceKevin = (v) => {
    if (v === 'kevin-accueil') sessionStorage.removeItem('kevin_espace')
    else sessionStorage.setItem('kevin_espace', v)
    setView(v)
  }

  const handleParticipantDisconnect = () => {
    localStorage.removeItem('participant_name')
    localStorage.removeItem('participant_prenom')
    sessionStorage.removeItem('participant_tab_alive')
    setPName('')
    setPPrenom('')
    setView('landing')
    setMode(null)
  }

  const handleOpenTv = async () => {
    const code = getActiveSessionCode()
    // Ouvrir la fenêtre en premier (geste utilisateur direct, avant tout await)
    const path = isDynamicRoomCode(code) ? buildTvUrl(code) : '/?mode=tv'
    const url = `${window.location.origin}${path}`
    const opened = window.open(url, 'lpt-tv-diffusion', 'noopener,noreferrer')
    if (!opened) {
      toast('Autorisez les pop-ups pour ouvrir l\'écran Diffusion')
    }
    // Met à jour tv_screen sans toucher active_module
    // (réinitialiser active_module bloquerait le diffuseur si un module est déjà en cours)
    try {
      if (isDynamicRoomCode(code)) {
        await setRoomSharedState({ tv_screen: 'qr' }, code)
      } else {
        await setSharedState({ tv_screen: 'qr' })
      }
    } catch (e) {
      console.warn('tv_screen qr', e)
    }
  }

  const handleExitTv = () => {
    window.history.replaceState(null, '', '/')
    setMode(null)
    const savedName = localStorage.getItem('trainer_name')
    if (savedName) {
      setPName(savedName)
      setIsTrainer(true)
      setDashboardResume(null)
      setView('dashboard')
    }
  }

  useEffect(() => {
    const onPopState = () => {
      const m = new URLSearchParams(window.location.search).get('mode')
      setMode(m === 'tv' || m === 'participant' ? m : null)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  // "Créer une salle" ouvre désormais le même écran d'onboarding (intégré à
  // la sidebar, dans Dashboard.js) que la bannière "Onboarding LPT" — avant,
  // ça pointait vers l'ancien écran plein écran sans sidebar, un doublon.
  const handleOpenRoom = ({ code }) => {
    if (code) setDisplaySessionCode(code)
  }
  const handleLaunchModule = async (moduleId, returnTo = 'onboarding-modules', journeeId = null, options = null) => {
    setModuleReturnTo(returnTo)
    setRembfrPartie(moduleId === 'remboursement-france' ? (options?.partie ?? null) : null)
    setReturnJourneeBelgique(returnTo === 'onboarding-modules-belgique' ? journeeId : null)
    setView('module-' + moduleId)
    // Le réveil des acquis n'est pas un vrai module (pas dans MODULE_DATA) — il est piloté
    // uniquement via faq_journee dans sharedState. Ne jamais écrire active_module=reveil-acquis
    // en base, sinon la TV retourne null (page blanche) car elle ne reconnaît pas ce module.
    if (moduleId === 'reveil-acquis') return
    // Mini-jeux piloté par minijeu_phase dans sharedState (pas dans MODULE_DATA)
    // On efface active_module pour que la TV affiche la roulette via !activeModule
    if (moduleId === 'mini-jeux') {
      try {
        const code = getActiveSessionCode()
        if (isDynamicRoomCode(code)) {
          await sbUpdate('sessions', { active_module: null, module_page: 0 }, 'code=eq.' + code)
          await noterDansJournal(code, 'mini-jeux')
        } else if (SESSION_CODE) {
          await sbUpdate('sessions', { active_module: null, module_page: 0 }, 'code=eq.' + SESSION_CODE)
        }
      } catch {}
      return
    }
    // Affiche le lobby du module sur le diffuseur immediatement
    // Efface aussi tout minijeu_game résiduel : sans ça, un mini-jeu quitté
    // sans repasser par le bouton "Retour" (ex: le formateur lance directement
    // un autre module depuis le dashboard) laissait les formés bloqués sur
    // l'écran du jeu en boucle, car leur vue le vérifie indépendamment du
    // module réellement actif (incident du 14/08).
    const minijeuReset = {
      tv_screen: null,
      minijeu_game: null, minijeu_phase: null, minijeu_vendeur: null, minijeu_client: null,
      mjq_q: null, mjq_vf_correct: null, mjq_clear_ts: null, mjq_custom_q_text: null,
      mjq2_q: null, mjq2_vf_correct: null, mjq2_clear_ts: null, mjq2_custom_q_text: null,
      // Salle belge : la TV et les téléphones affichent la version Belgique
      // des modules partagés (trame, offres, quiz J2). (30/11)
      session_belgique: returnTo === 'onboarding-modules-belgique',
    }
    // Quiz Jour 1 / Jour 2 : c'est l'écran du quiz qui place la salle (accueil
    // du quiz, ou reprise à la question en cours après un rechargement — cf.
    // QuizJourneeFormateur) ; le remettre ici sur l'accueil renvoyait la TV
    // et les téléphones au début en plein quiz.
    const reprenable = moduleId === 'quiz-j1' || moduleId === 'quiz-j2'
    try {
      const code = getActiveSessionCode()
      if (isDynamicRoomCode(code)) {
        if (!reprenable) await sbUpdate('sessions', { active_module: moduleId, module_page: -1 }, 'code=eq.' + code)
        // + journal de la journée (suivi en direct de Kevin) dans la même écriture
        await noterDansJournal(code, moduleId, minijeuReset)
      } else if (SESSION_CODE) {
        if (!reprenable) await sbUpdate('sessions', { active_module: moduleId, module_page: -1 }, 'code=eq.' + SESSION_CODE)
        await setSharedState(minijeuReset)
      }
    } catch (e) {
      console.warn('handleLaunchModule tv sync', e)
    }
  }

  const tvBackToQr = async (retriesLeft = 2) => {
    try {
      const code = getActiveSessionCode()
      if (isDynamicRoomCode(code)) {
        await sbUpdate('sessions', { active_module: null, module_page: 0 }, 'code=eq.' + code)
        await noterDansJournal(code, null, { tv_screen: 'qr' }) // retour à l'accueil : fin du module en cours
      } else if (SESSION_CODE) {
        await sbUpdate('sessions', { active_module: null, module_page: 0 }, 'code=eq.' + SESSION_CODE)
        await setSharedState({ tv_screen: 'qr' })
      }
    } catch (e) {
      console.warn('tvBackToQr', e)
      // Sans ce reset, le formé reste bloqué sur la page du module quitté — on retente
      // avant d'abandonner (coupure réseau ponctuelle plutôt qu'erreur permanente).
      if (retriesLeft > 0) {
        setTimeout(() => tvBackToQr(retriesLeft - 1), 1000)
      }
    }
  }

  const handleBackToDashboard = () => { setDashboardResume(null); setView('dashboard'); tvBackToQr() }
  // Retour d'un module vers l'écran d'onboarding (sidebar) qui l'a lancé —
  // Dashboard s'étant démonté entre-temps, on lui redit où se replacer via
  // dashboardResume plutôt que de rebasculer sur l'ancien écran plein écran.
  const resumeDashboardOnboarding = (journeeId) => {
    setDashboardResume({
      activeView: moduleReturnTo === 'apprendre-lipto' ? 'apprendre-lipto' : moduleReturnTo === 'onboarding-modules-belgique' ? 'onboarding-belgique' : 'onboarding',
      journeeId,
    })
    setView('dashboard')
    tvBackToQr()
  }
  const handleBackToModules = () => {
    resumeDashboardOnboarding(moduleReturnTo === 'onboarding-modules-belgique' ? returnJourneeBelgique : null)
  }
  const handleTerminateToJournee1 = () => resumeDashboardOnboarding('journee1')
  // En Belgique, les modules SAV sont en Journée 5 (montage et outlet restent
  // en Journée 4) : on revient sur la journée qui a lancé le module.
  const handleTerminateToJournee4 = () => resumeDashboardOnboarding(moduleReturnTo === 'onboarding-modules-belgique' ? (returnJourneeBelgique || 'journee4') : 'journee4')
  const handleOpenPlanning = () => setView('planning')

  if (!appReady) {
    return <div style={{ minHeight: '100vh', background: '#03112a' }} aria-busy="true" />
  }

  if (mode === 'tv') return <><MiseAJourAuto /><TVView onExit={handleExitTv} /></>
  if (mode === 'participant') {
    return <><MiseAJourAuto /><ParticipantModuleView pName={pName || undefined} onDisconnect={handleParticipantDisconnect} /></>
  }

  if (view === 'landing') {
    return (
      <>
        <Login onTrainerLogin={handleTrainerLogin} onParticipantJoin={handleParticipantJoin} />
        <Toast message={message} />
      </>
    )
  }

  if ((view === 'kevin-accueil' || view === 'kevin-apps' || view === 'kevin-retrait') && isTrainer && estKevin(pName)) {
    if (view === 'kevin-retrait') return <AuditRetrait auteur={pName} onRetour={() => allerEspaceKevin('kevin-apps')} />
    return view === 'kevin-accueil'
      ? <AccueilKevin pName={pName} onFormation={() => allerEspaceKevin('dashboard')} onApplications={() => allerEspaceKevin('kevin-apps')} />
      : <AppsKevin onAccueil={() => allerEspaceKevin('kevin-accueil')} onOutil={allerEspaceKevin} />
  }

  return (
    <div style={isMobile ? { height: '100dvh', overflow: 'hidden', display: 'flex', flexDirection: 'column' } : { minHeight: '100vh' }}>
      <Topbar
        pName={pName}
        isTrainer={isTrainer}
        onlineCount={onlineCount}
        sessionCode={displaySessionCode || getRuntimeSessionCode('trainer') || SESSION_CODE}
        onLogout={handleLogout}
        onTVMode={handleOpenTv}
        onAccueil={isTrainer && estKevin(pName) && view === 'dashboard' ? () => allerEspaceKevin('kevin-accueil') : undefined}
      />
      <div ref={scrollAreaRef} data-app-scroll style={isMobile ? { flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', position: 'relative' } : {}}>
      {view === 'dashboard' && (
        <Dashboard
          pName={pName}
          onLaunchModule={handleLaunchModule}
          onOpenRoom={handleOpenRoom}
          onOpenTv={handleOpenTv}
          onToast={toast}
          onOnlineCount={setOnlineCount}
          onOpenPlanning={handleOpenPlanning}
          dashboardResume={dashboardResume}
        />
      )}
      {view === 'participant' && <MiseAJourAuto />}
      {view === 'participant' && (
        <ParticipantView
          pName={pName}
          pPrenom={pPrenom || localStorage.getItem('participant_prenom') || ''}
          onToast={toast}
          onOnlineCount={setOnlineCount}
          onDisconnect={handleParticipantDisconnect}
        />
      )}
      {view === 'module-types-verres' && (
        <ModuleTypesVerres
          pName={pName}
          onBack={handleBackToModules}
          onTerminate={handleTerminateToJournee1}
        />
      )}
      {view === 'module-pdm' && (
        <ModulePDM
          pName={pName}
          onBack={handleBackToModules}
        />
      )}
      {view === 'module-optique' && (
        <ModuleOptique
          pName={pName}
          onBack={handleBackToModules}
          onTerminate={handleTerminateToJournee1}
        />
      )}
      {view === 'module-offres' && (
        <ModuleOffres
          pName={pName}
          onBack={handleBackToModules}
          isBelgique={moduleReturnTo === 'onboarding-modules-belgique'}
        />
      )}
      {view === 'module-entreprise' && (
        <ModuleEntreprise
          pName={pName}
          onBack={handleBackToModules}
          onTerminate={handleTerminateToJournee1}
        />
      )}
      {view === 'module-verre-progressif' && (
        <ModuleProgressif
          pName={pName}
          onBack={handleBackToModules}
        />
      )}
      {view === 'module-trame-complete' && (
        <ModuleTrameComplete onBack={handleBackToModules} />
      )}
      {/* France (07/12) : nouvelle trame d'accueil en slides ; la Belgique garde ses 4 points */}
      {view === 'module-trame-accueil' && moduleReturnTo !== 'onboarding-modules-belgique' && (
        <ModuleTrameComplete onBack={handleBackToModules} deck={TRAME_FRANCE_DECK} moduleId="trame-accueil" />
      )}
      {view === 'module-trame-accueil' && moduleReturnTo === 'onboarding-modules-belgique' && (
        <ModuleTrameAccueil
          pName={pName}
          onBack={handleBackToModules}
          isBelgique={moduleReturnTo === 'onboarding-modules-belgique'}
        />
      )}
      {view === 'module-reveil-acquis' && (
        <ModuleReveilAcquis
          pName={pName}
          onBack={handleBackToModules}
        />
      )}
      {view === 'module-montures' && (
        <ModuleMontures
          pName={pName}
          onBack={handleBackToModules}
          onTerminate={handleTerminateToJournee1}
        />
      )}
      {view === 'module-mini-jeux' && (
        <ModuleMiniJeux
          pName={pName}
          onBack={handleBackToModules}
        />
      )}
      {view === 'module-quiz-final' && (
        <ModuleQuizFinal
          pName={pName}
          onBack={handleBackToModules}
        />
      )}
      {view === 'module-quiz-final-belgique' && (
        <ModuleQuizFinalBelgique
          pName={pName}
          onBack={handleBackToModules}
        />
      )}
      {view === 'module-quiz-j1' && (
        <ModuleQuizJ1
          pName={pName}
          onBack={handleBackToModules}
        />
      )}
      {view === 'module-simulation-accueil' && (
        <ModuleSimulationAccueil
          pName={pName}
          onBack={handleBackToModules}
        />
      )}
      {view === 'module-quiz-j2' && (
        <ModuleQuizJ2
          pName={pName}
          onBack={handleBackToModules}
          isBelgique={moduleReturnTo === 'onboarding-modules-belgique'}
        />
      )}
      {view === 'module-mutuelles-inami' && (
        <ModuleMutuelles
          pName={pName}
          onBack={handleBackToModules}
        />
      )}
      {view === 'module-remboursement-france' && (
        <ModuleRemboursementFrance
          key={`rembfr-${rembfrPartie ?? 'tout'}`}
          pName={pName}
          onBack={handleBackToModules}
          partie={rembfrPartie}
        />
      )}
      {view === 'module-parcours-rembourses' && (
        <ModuleParcoursRembourses
          pName={pName}
          onBack={handleBackToModules}
        />
      )}
      {view === 'module-lpt-sante' && (
        <ModuleLptSante
          pName={pName}
          onBack={handleBackToModules}
        />
      )}
      {view === 'module-atelier-pec' && (
        <ModuleAtelierPEC
          pName={pName}
          onBack={handleBackToModules}
        />
      )}
      {view === 'module-retraits' && (
        <ModuleRetraits
          pName={pName}
          onBack={handleBackToModules}
          onTerminate={handleTerminateToJournee4}
        />
      )}
      {view === 'module-ajustages' && (
        <ModuleAjustages
          pName={pName}
          onBack={handleBackToModules}
          onTerminate={handleTerminateToJournee4}
        />
      )}
      {view === 'module-raz' && (
        <ModuleRAZ
          pName={pName}
          onBack={handleBackToModules}
          onTerminate={handleTerminateToJournee4}
        />
      )}
      {view === 'module-montage' && (
        <ModuleMontage
          pName={pName}
          onBack={handleBackToModules}
          onTerminate={handleTerminateToJournee4}
        />
      )}
      {view === 'module-montures-outlet' && (
        <ModuleMonturesOutlet
          pName={pName}
          onBack={handleBackToModules}
          onTerminate={handleTerminateToJournee4}
        />
      )}
      {view === 'planning' && (
        <PlanningPage
          pName={pName}
          onBack={handleBackToDashboard}
        />
      )}
      {view.startsWith('module-apf-') && (
        <ModuleApresFormationFormateur moduleId={view.slice(7)} onBack={() => resumeDashboardOnboarding('journee3')} />
      )}
      {view.startsWith('module-') && (
        <IdeesButton moduleId={view.slice(7)} pName={pName} />
      )}
      {view.startsWith('module-') && (
        <TrainerQuestionsPanel moduleId={view.slice(7)} />
      )}
      <Toast message={message} />
      </div>
    </div>
  )
}

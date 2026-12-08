'use client'
// Quiz de fin de journée de la formation face à face Jour 1 — écran formateur
// commun (QuizJourneeFormateur.js), joué sur téléphone dans la salle du formateur.
import QuizJourneeFormateur from '@/components/modules/QuizJourneeFormateur'
import { QUIZ_FACE_A_FACE } from '@/lib/quizFaceAFaceData'

export default function ModuleQuizFaceAFace({ pName, onBack }) {
  return (
    <QuizJourneeFormateur
      pName={pName} onBack={onBack}
      moduleId="quiz-face-a-face" quiz={QUIZ_FACE_A_FACE} titre="Quiz de fin de journée"
      lobbyTitre={<>Le test de la journée</>}
      lobbySous="Problèmes de vue · Types de verres · Entreprise"
    />
  )
}

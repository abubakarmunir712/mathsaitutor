import { PageHeader } from '../components/ui'

export default function Privacy() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <PageHeader title="Privacy notice" back="/" />
      <div className="space-y-3 text-slate-700">
        <p>Maths AI Bridge is built for secondary school students, so we collect as little as possible.</p>
        <ul className="list-disc space-y-2 pl-5">
          <li><strong>What we store:</strong> your name, email or username, your class, a scrambled (hashed) password, your answers and scores, and the questions you ask the tutor.</li>
          <li><strong>Photos of your work:</strong> we send them to our AI provider (Google Gemini) to read your working, then <strong>delete them straight away</strong>. We keep only the text of your steps and the feedback.</li>
          <li><strong>Payments:</strong> handled by Paystack. We never see or store your card details.</li>
          <li><strong>No ads.</strong> We do not sell your data or show adverts.</li>
          <li><strong>Your rights:</strong> ask your school or the Maths AI Bridge admin to see or delete your account and data.</li>
        </ul>
      </div>
    </div>
  )
}

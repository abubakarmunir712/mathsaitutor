import { useMe } from '../lib/auth'
import { Card } from '../components/ui'

export default function Home() {
  const { data: me } = useMe()
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Hi {me?.name.split(' ')[0]} 👋</h1>
      <Card>
        <p>You have {me?.creditBalance} credits.</p>
      </Card>
    </div>
  )
}

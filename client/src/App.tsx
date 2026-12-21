import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { Layout } from './components/Layout'
import { ErrorState, PageSkeleton } from './components/ui'
import { useMe } from './lib/auth'
import { errorMessage } from './lib/api'
import Landing from './pages/Landing'
import { Login, Register } from './pages/AuthPages'

const Home = lazy(() => import('./pages/Home'))
const Privacy = lazy(() => import('./pages/Privacy'))
const Learn = lazy(() => import('./pages/Learn'))
const Topic = lazy(() => import('./pages/Topic'))
const Lesson = lazy(() => import('./pages/Lesson'))
const RetestRun = lazy(() => import('./pages/Retest').then((m) => ({ default: m.RetestRun })))
const RetestResult = lazy(() => import('./pages/Retest').then((m) => ({ default: m.RetestResultPage })))
const Tutor = lazy(() => import('./pages/Tutor'))
const Practice = lazy(() => import('./pages/Practice'))
const ExamsIndex = lazy(() => import('./pages/Exams').then((m) => ({ default: m.ExamsIndex })))
const ExamHub = lazy(() => import('./pages/Exams').then((m) => ({ default: m.ExamHub })))
const MockRun = lazy(() => import('./pages/Exams').then((m) => ({ default: m.MockRun })))
const MockResult = lazy(() => import('./pages/Exams').then((m) => ({ default: m.MockResultPage })))
const Checker = lazy(() => import('./pages/Checker'))
const CheckerResult = lazy(() => import('./pages/Checker').then((m) => ({ default: m.CheckerResultPage })))
const Progress = lazy(() => import('./pages/Progress'))
const Credits = lazy(() => import('./pages/Credits'))
const PaymentCallback = lazy(() => import('./pages/Credits').then((m) => ({ default: m.PaymentCallback })))
const DiagnosticIntro = lazy(() => import('./pages/Diagnostic').then((m) => ({ default: m.DiagnosticIntro })))
const DiagnosticRun = lazy(() => import('./pages/Diagnostic').then((m) => ({ default: m.DiagnosticRun })))
const AdminOverview = lazy(() => import('./pages/admin/Overview'))
const AdminStudents = lazy(() => import('./pages/admin/Students'))
const AdminStudentDetail = lazy(() => import('./pages/admin/StudentDetail'))
const AdminPayments = lazy(() => import('./pages/admin/Payments'))
const AdminPricing = lazy(() => import('./pages/admin/Pricing'))
const DiagnosticResult = lazy(() => import('./pages/Diagnostic').then((m) => ({ default: m.DiagnosticResult })))

function RequireAuth({ children }: { children: ReactNode }) {
  const { data: me, isPending, isError, error, refetch } = useMe()
  if (isPending) return <PageSkeleton />
  if (isError) return <div className="p-4"><ErrorState message={errorMessage(error)} onRetry={() => refetch()} /></div>
  if (!me) return <Navigate to="/login" replace />
  return children
}

/** Admin pages are also protected on the server; this only keeps students from landing on an empty screen. */
function RequireAdmin({ children }: { children: ReactNode }) {
  const { data: me } = useMe()
  return me?.role === 'admin' ? children : <Navigate to="/home" replace />
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { data: me, isPending } = useMe()
  if (isPending) return <PageSkeleton />
  if (me) return <Navigate to="/home" replace />
  return children
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<PageSkeleton />}>
        <Routes>
          <Route path="/" element={<GuestOnly><Landing /></GuestOnly>} />
          <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
          <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />
          <Route path="/privacy" element={<Privacy />} />
          <Route element={<RequireAuth><Layout /></RequireAuth>}>
            <Route path="/home" element={<Home />} />
            <Route path="/tutor" element={<Tutor />} />
            <Route path="/check" element={<Checker />} />
            <Route path="/check/:id" element={<CheckerResult />} />
            <Route path="/progress" element={<Progress />} />
            <Route path="/credits" element={<Credits />} />
            <Route path="/credits/callback" element={<PaymentCallback />} />
            <Route path="/learn" element={<Learn />} />
            <Route path="/topics/:slug" element={<Topic />} />
            <Route path="/lessons/:id" element={<Lesson />} />
            <Route path="/exams" element={<ExamsIndex />} />
            <Route path="/exams/:exam" element={<ExamHub />} />
            <Route path="/mocks/:id" element={<MockRun />} />
            <Route path="/mocks/:id/result" element={<MockResult />} />
            <Route path="/practice" element={<Practice />} />
            <Route path="/practice/:slug" element={<Practice />} />
            <Route path="/retest/:id" element={<RetestRun />} />
            <Route path="/retest/:id/result" element={<RetestResult />} />
            <Route path="/admin" element={<RequireAdmin><AdminOverview /></RequireAdmin>} />
            <Route path="/admin/students" element={<RequireAdmin><AdminStudents /></RequireAdmin>} />
            <Route path="/admin/students/:id" element={<RequireAdmin><AdminStudentDetail /></RequireAdmin>} />
            <Route path="/admin/payments" element={<RequireAdmin><AdminPayments /></RequireAdmin>} />
            <Route path="/admin/pricing" element={<RequireAdmin><AdminPricing /></RequireAdmin>} />
            <Route path="/diagnostic" element={<DiagnosticIntro />} />
            <Route path="/diagnostic/:id" element={<DiagnosticRun />} />
            <Route path="/diagnostic/:id/result" element={<DiagnosticResult />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}

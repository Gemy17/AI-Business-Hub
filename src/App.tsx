import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import { useStore } from './lib/store'
import { useAutoUpdate, useThemeSync } from './lib/system'
import { useEffect } from 'react'
import { scopeToolsTo } from './lib/toolScope'
import { Toaster } from './components/ui/Toast'
import { Intro } from './screens/Intro'
import { SignUp, LogIn } from './screens/Auth'
import { Onboarding } from './screens/Onboarding'
import { AppShell } from './screens/AppShell'
import { Dashboard } from './screens/Dashboard'
import { ToolsPage } from './screens/Tools'
import { ToolSection } from './screens/ToolSection'
import { NotificationsPage } from './screens/Notifications'
import { SettingsPage } from './screens/Settings'
import { TeamPage } from './screens/Team'
import { startSync } from './lib/sync'

export default function App() {
  useThemeSync()
  useAutoUpdate()
  const location = useLocation()
  const { signedIn, onboarded, account, introSeen } = useStore()
  // A different business on this computer: start its tools fresh, so they never see the last business's info.
  const businessId = useStore((st) => st.business?.id ?? '')
  useEffect(() => { if (scopeToolsTo(businessId)) window.location.reload() }, [businessId])
  useEffect(startSync, [])
  const top = location.pathname.split('/')[1] || 'home'

  let routes: React.ReactNode
  if (!signedIn) {
    routes = (
      <Routes location={location} key={top}>
        <Route path="/welcome" element={<Intro />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="/login" element={<LogIn />} />
        <Route path="*" element={<Navigate to={account && introSeen ? '/login' : '/welcome'} replace />} />
      </Routes>
    )
  } else if (!onboarded) {
    routes = (
      <Routes location={location} key="onb">
        <Route path="/onboarding" element={<Onboarding />} />
        <Route path="*" element={<Navigate to="/onboarding" replace />} />
      </Routes>
    )
  } else {
    routes = (
      <Routes location={location}>
        <Route element={<AppShell />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/tools" element={<ToolsPage />} />
          <Route path="/tools/:toolId/*" element={<ToolSection />} />
          <Route path="/team" element={<TeamPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/settings/*" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    )
  }

  return (
    <>
      <AnimatePresence mode="wait" initial={false}>{routes}</AnimatePresence>
      <Toaster />
    </>
  )
}

import { Outlet } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { useAppSelector } from '@/store/hooks'
import Sidebar from '@/components/layout/Sidebar'
import Header from '@/components/layout/Header'
import Footer from '@/components/layout/Footer'
import OfflineBanner from '@/components/common/OfflineBanner'
import KeyboardShortcuts from '@/components/common/KeyboardShortcuts'
import OnboardingTour from '@/components/common/OnboardingTour'
import MilestoneTracker from '@/components/common/MilestoneTracker'
import AccessibilityMenu from '@/components/common/AccessibilityMenu'
import LiveCursors from '@/components/common/LiveCursors'

export default function MainLayout() {
  const sidebarOpen = useAppSelector((state) => state.ui.sidebarOpen)
  const emergencyActive = useAppSelector((state) => state.emergency.active)

  return (
    <div className={cn('min-h-screen bg-background relative', emergencyActive && 'ring-2 ring-red-600 ring-inset')}>
      {/* Emergency red glow overlay */}
      {emergencyActive && (
        <div className="pointer-events-none fixed inset-0 z-50 border-4 border-red-600 animate-pulse rounded-none" />
      )}
      <KeyboardShortcuts />
      <OnboardingTour />
      <MilestoneTracker />
      <AccessibilityMenu />
      <LiveCursors />
      <Sidebar />
      <div
        className={cn(
          'flex min-h-screen flex-col transition-all duration-300',
          sidebarOpen ? 'md:ml-64' : 'md:ml-16',
          'ml-0'
        )}
      >
        <Header />
        <OfflineBanner />
        {emergencyActive && (
          <div className="mx-3 sm:mx-4 md:mx-6 mt-2 flex items-center gap-2 rounded-lg bg-red-600/15 border border-red-600/30 px-4 py-2 text-red-500 text-sm font-semibold">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-600" />
            </span>
            CODE BLUE ACTIVE -- Non-urgent tasks paused. Idle robots dispatched to Emergency Ward.
          </div>
        )}
        <main className="flex-1 p-3 sm:p-4 md:p-6 pb-20 md:pb-6">
          <Outlet />
        </main>
        <div className="hidden md:block">
          <Footer />
        </div>
      </div>
    </div>
  )
}

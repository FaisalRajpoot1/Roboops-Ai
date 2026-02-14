import { useState, useRef, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Bell, User, Bot, LogOut, ChevronDown, Shield, Wifi, Command, ShieldAlert, Sun, Moon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAppSelector, useAppDispatch } from '@/store/hooks'
import { useAuth } from '@/hooks/useAuth'
import { setEmergencyActive, setEmergencyInactive } from '@/store/slices/emergencySlice'
import { setTheme } from '@/store/slices/uiSlice'
import api from '@/services/api'
import VoiceCommandButton from '@/components/voice/VoiceCommandButton'
import NotificationCenter from '@/components/common/NotificationCenter'

export default function Header() {
  const [searchQuery, setSearchQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [emergencyLoading, setEmergencyLoading] = useState(false)
  const [notificationOpen, setNotificationOpen] = useState(false)
  const unreadCount = useAppSelector((state) => state.alerts.unreadCount)
  const emergencyActive = useAppSelector((state) => state.emergency.active)
  const theme = useAppSelector((state) => state.ui.theme)
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const menuRef = useRef<HTMLDivElement>(null)

  // Close menu on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleLogout = () => {
    setUserMenuOpen(false)
    logout()
    navigate('/login', { replace: true })
  }

  const handleEmergencyToggle = useCallback(async () => {
    if (emergencyLoading) return
    setEmergencyLoading(true)
    try {
      if (emergencyActive) {
        const res = await api.post('/emergency/deactivate')
        if (res.data?.data?.deactivated) {
          dispatch(setEmergencyInactive())
        }
      } else {
        const res = await api.post('/emergency/activate')
        if (res.data?.data?.activated) {
          dispatch(setEmergencyActive({
            activatedAt: new Date().toISOString(),
            pausedTasks: res.data.data.pausedTasks ?? 0,
          }))
        }
      }
    } catch (err) {
      console.error('Emergency toggle failed:', err)
    } finally {
      setEmergencyLoading(false)
    }
  }, [emergencyActive, emergencyLoading, dispatch])

  // Fetch initial emergency status on mount
  useEffect(() => {
    api.get('/emergency/status').then((res) => {
      if (res.data?.data?.active) {
        dispatch(setEmergencyActive({
          activatedAt: res.data.data.activatedAt ?? new Date().toISOString(),
          pausedTasks: res.data.data.pausedTasks ?? 0,
        }))
      }
    }).catch(() => {})
  }, [dispatch])

  const roleColorMap: Record<string, string> = {
    admin: 'bg-destructive/20 text-destructive',
    operator: 'bg-warning/20 text-warning',
    viewer: 'bg-info/20 text-info',
  }

  const roleBadgeClass = roleColorMap[user?.role?.toLowerCase() ?? ''] ?? 'bg-secondary text-muted-foreground'

  return (
    <header className="sticky top-0 z-30 flex h-14 md:h-16 items-center border-b border-border bg-card/80 backdrop-blur-sm animate-fade-in">
      <div className="flex w-full items-center justify-between px-3 sm:px-4 md:px-6">
        {/* Left - Brand / Page context */}
        <div className="flex items-center gap-2">
          <Bot className="h-5 w-5 text-primary md:hidden" />
          <span className="text-sm font-medium text-muted-foreground md:hidden">
            RoboOps AI
          </span>
        </div>

        {/* Center - Search bar (hidden on mobile) */}
        <div className="mx-4 hidden md:flex max-w-md flex-1">
          <div className="relative w-full">
            <Search
              className={cn(
                'absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 transition-colors duration-200',
                searchFocused ? 'text-primary' : 'text-muted-foreground'
              )}
            />
            <input
              type="text"
              placeholder="Search robots, tasks, logs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              className={cn(
                'h-9 w-full rounded-lg border bg-secondary pl-10 pr-4 text-sm text-foreground',
                'placeholder:text-muted-foreground focus:outline-none transition-all duration-200',
                searchFocused
                  ? 'border-primary ring-1 ring-primary/30 shadow-sm shadow-primary/10'
                  : 'border-border'
              )}
            />
          </div>
        </div>

        {/* Right - Connection, Notifications & User */}
        <div className="flex items-center gap-1.5 sm:gap-2 md:gap-3">
          {/* Command bar trigger */}
          <button
            onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))}
            className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-secondary border border-border text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-all duration-200 text-xs"
            title="Command Bar (Ctrl+K)"
          >
            <Command className="h-3.5 w-3.5" />
            <span className="font-medium">Command</span>
            <kbd className="ml-1 px-1 py-0.5 rounded bg-card text-[10px] font-mono border border-border">⌘K</kbd>
          </button>

          {/* CODE BLUE - Emergency Mode toggle */}
          <button
            onClick={handleEmergencyToggle}
            disabled={emergencyLoading}
            className={cn(
              'flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all duration-200 border',
              emergencyActive
                ? 'bg-red-600 text-white border-red-500 hover:bg-red-700 animate-pulse shadow-lg shadow-red-500/25'
                : 'bg-secondary text-muted-foreground border-border hover:bg-red-600/10 hover:text-red-500 hover:border-red-500/40'
            )}
            title={emergencyActive ? 'Deactivate Emergency Mode' : 'Activate Emergency Mode (Code Blue)'}
          >
            <ShieldAlert className="h-4 w-4" />
            <span className="hidden sm:inline">
              {emergencyActive ? 'CODE BLUE' : 'Emergency'}
            </span>
          </button>

          {/* Voice command - hidden on small mobile */}
          <div className="hidden sm:block">
            <VoiceCommandButton />
          </div>

          {/* Live connection indicator */}
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success/10 border border-success/20">
            <Wifi className="h-3 w-3 text-success animate-live-pulse" />
            <span className="text-[10px] font-medium text-success uppercase tracking-wider">
              Live
            </span>
          </div>

          {/* Theme toggle */}
          <button
            onClick={() => dispatch(setTheme(theme === 'dark' ? 'light' : 'dark'))}
            className="relative rounded-lg p-2 text-muted-foreground transition-all duration-200 hover:bg-secondary hover:text-foreground hover:scale-105"
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>

          {/* Notification bell */}
          <button
            onClick={() => setNotificationOpen(!notificationOpen)}
            className="relative rounded-lg p-2 text-muted-foreground transition-all duration-200 hover:bg-secondary hover:text-foreground hover:scale-105"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground animate-badge-bounce">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {/* User avatar / dropdown menu */}
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setUserMenuOpen(!userMenuOpen)}
              className="flex items-center gap-2 rounded-lg p-1.5 transition-all duration-200 hover:bg-secondary hover:scale-[1.02]"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/20 ring-2 ring-primary/10 transition-all duration-200 hover:ring-primary/30">
                {user?.avatar ? (
                  <img
                    src={user.avatar}
                    alt={user.name}
                    className="h-8 w-8 rounded-full object-cover"
                  />
                ) : (
                  <User className="h-4 w-4 text-primary" />
                )}
              </div>
              <div className="hidden text-left md:block">
                <p className="text-sm font-medium leading-tight text-foreground">
                  {user?.name ?? 'Guest'}
                </p>
                <p className="text-xs leading-tight text-muted-foreground">
                  {user?.role ?? 'viewer'}
                </p>
              </div>
              <ChevronDown className={cn(
                'hidden h-4 w-4 text-muted-foreground transition-transform duration-200 md:block',
                userMenuOpen && 'rotate-180'
              )} />
            </button>

            {/* Dropdown menu */}
            {userMenuOpen && (
              <div className="absolute right-0 top-full mt-2 w-64 overflow-hidden rounded-xl border border-border bg-card shadow-2xl animate-scale-in">
                {/* User info section */}
                <div className="border-b border-border px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/20">
                      {user?.avatar ? (
                        <img
                          src={user.avatar}
                          alt={user.name}
                          className="h-10 w-10 rounded-full object-cover"
                        />
                      ) : (
                        <User className="h-5 w-5 text-primary" />
                      )}
                    </div>
                    <div className="flex-1 overflow-hidden">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {user?.name ?? 'Guest'}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {user?.email ?? ''}
                      </p>
                    </div>
                  </div>
                  {user?.role && (
                    <div className="mt-2 flex items-center gap-1.5">
                      <Shield className="h-3 w-3 text-muted-foreground" />
                      <span className={cn(
                        'inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                        roleBadgeClass
                      )}>
                        {user.role}
                      </span>
                    </div>
                  )}
                </div>

                {/* Menu actions */}
                <div className="p-1.5">
                  <button
                    onClick={handleLogout}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      <NotificationCenter isOpen={notificationOpen} onClose={() => setNotificationOpen(false)} />
    </header>
  )
}

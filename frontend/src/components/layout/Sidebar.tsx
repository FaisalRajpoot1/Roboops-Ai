import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  ClipboardList,
  BarChart3,
  Brain,
  AlertTriangle,
  FileText,
  Settings,
  ChevronLeft,
  Bot,
  LogOut,
  User,
  MoreHorizontal,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAppSelector, useAppDispatch } from '@/store/hooks'
import { toggleSidebar } from '@/store/slices/uiSlice'
import { useAuth } from '@/hooks/useAuth'

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/tasks', label: 'Tasks', icon: ClipboardList },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/ai-copilot', label: 'AI Copilot', icon: Brain },
  { to: '/alerts', label: 'Alerts', icon: AlertTriangle },
  { to: '/logs', label: 'Logs', icon: FileText },
  { to: '/settings', label: 'Settings', icon: Settings },
]

// First 4 items shown in bottom bar; rest go into "More" menu
const MOBILE_PRIMARY_COUNT = 4

export default function Sidebar() {
  const sidebarOpen = useAppSelector((state) => state.ui.sidebarOpen)
  const dispatch = useAppDispatch()
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [moreOpen, setMoreOpen] = useState(false)

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  const primaryItems = navItems.slice(0, MOBILE_PRIMARY_COUNT)
  const overflowItems = navItems.slice(MOBILE_PRIMARY_COUNT)

  return (
    <>
      {/* Desktop sidebar - hidden on mobile */}
      <aside
        className={cn(
          'fixed left-0 top-0 z-40 h-screen border-r border-border bg-card transition-all duration-300 ease-in-out hidden md:block',
          sidebarOpen ? 'w-64' : 'w-16'
        )}
      >
        {/* Logo area */}
        <div className="flex h-16 items-center justify-between border-b border-border px-4">
          <div className="flex items-center gap-2 overflow-hidden">
            <Bot className="h-7 w-7 shrink-0 text-primary transition-transform duration-300 hover:scale-110" />
            <span
              className={cn(
                'text-lg font-bold tracking-tight text-foreground transition-all duration-300',
                sidebarOpen
                  ? 'opacity-100 translate-x-0'
                  : 'opacity-0 -translate-x-2 w-0 overflow-hidden'
              )}
            >
              RoboOps
            </span>
          </div>
          <button
            onClick={() => dispatch(toggleSidebar())}
            className="rounded-md p-1.5 text-muted-foreground transition-all duration-200 hover:bg-secondary hover:text-foreground hover:scale-105"
          >
            <ChevronLeft
              className={cn(
                'h-4 w-4 transition-transform duration-300',
                !sidebarOpen && 'rotate-180'
              )}
            />
          </button>
        </div>

        {/* Navigation links */}
        <nav className="flex flex-col gap-1 p-3">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                cn(
                  'group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200',
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground hover:scale-[1.02]',
                  !sidebarOpen && 'sidebar-tooltip justify-center px-0'
                )
              }
              data-tooltip={!sidebarOpen ? item.label : undefined}
            >
              {({ isActive }) => (
                <>
                  {/* Active left border indicator */}
                  {isActive && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-primary animate-slide-in-left" />
                  )}
                  <item.icon
                    className={cn(
                      'h-5 w-5 shrink-0 transition-transform duration-200',
                      isActive && 'scale-110'
                    )}
                  />
                  <span
                    className={cn(
                      'truncate transition-all duration-300',
                      sidebarOpen
                        ? 'opacity-100 translate-x-0'
                        : 'opacity-0 w-0 overflow-hidden'
                    )}
                  >
                    {item.label}
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Bottom section - User info & Logout */}
        <div className="absolute bottom-0 left-0 right-0 border-t border-border">
          {sidebarOpen ? (
            <div className="p-3 space-y-2">
              {/* User info */}
              <div className="flex items-center gap-3 rounded-lg bg-secondary/50 px-3 py-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/20">
                  {user?.avatar ? (
                    <img src={user.avatar} alt={user.name} className="h-8 w-8 rounded-full object-cover" />
                  ) : (
                    <User className="h-4 w-4 text-primary" />
                  )}
                </div>
                <div className="flex-1 overflow-hidden">
                  <p className="truncate text-sm font-medium text-foreground">{user?.name ?? 'Guest'}</p>
                  <p className="truncate text-xs text-muted-foreground capitalize">{user?.role ?? 'viewer'}</p>
                </div>
              </div>
              {/* Logout button */}
              <button
                onClick={handleLogout}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1 p-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/20">
                {user?.avatar ? (
                  <img src={user.avatar} alt={user?.name} className="h-8 w-8 rounded-full object-cover" />
                ) : (
                  <User className="h-4 w-4 text-primary" />
                )}
              </div>
              <button
                onClick={handleLogout}
                className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                title="Sign Out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile bottom tab bar - visible only on mobile */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 flex md:hidden items-center justify-around border-t border-border bg-card/95 backdrop-blur-sm px-1 py-1 safe-area-bottom">
        {primaryItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center gap-0.5 rounded-lg px-3 py-1.5 text-[10px] font-medium transition-colors',
                isActive
                  ? 'text-primary'
                  : 'text-muted-foreground'
              )
            }
          >
            {({ isActive }) => (
              <>
                <item.icon className={cn('h-5 w-5', isActive && 'scale-110')} />
                <span>{item.label}</span>
              </>
            )}
          </NavLink>
        ))}

        {/* More menu trigger */}
        <div className="relative">
          <button
            onClick={() => setMoreOpen(!moreOpen)}
            className={cn(
              'flex flex-col items-center gap-0.5 rounded-lg px-3 py-1.5 text-[10px] font-medium transition-colors',
              moreOpen ? 'text-primary' : 'text-muted-foreground'
            )}
          >
            {moreOpen ? <X className="h-5 w-5" /> : <MoreHorizontal className="h-5 w-5" />}
            <span>More</span>
          </button>

          {/* Overflow menu */}
          {moreOpen && (
            <div className="absolute bottom-full right-0 mb-2 w-48 rounded-xl border border-border bg-card p-1.5 shadow-2xl animate-scale-in">
              {overflowItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setMoreOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-primary/10 text-primary'
                        : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                    )
                  }
                >
                  <item.icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </NavLink>
              ))}
              <div className="my-1 border-t border-border" />
              <button
                onClick={() => {
                  setMoreOpen(false)
                  handleLogout()
                }}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </nav>
    </>
  )
}

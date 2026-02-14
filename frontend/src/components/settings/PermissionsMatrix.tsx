import { Shield, Check, X, Info } from 'lucide-react'
import { cn } from '@/lib/utils'

// ── Permission Data ──────────────────────────────────────────────────────

interface Permission {
  action: string
  admin: boolean
  operator: boolean
  viewer: boolean
}

const PERMISSIONS: Permission[] = [
  { action: 'View Dashboard', admin: true, operator: true, viewer: true },
  { action: 'Manage Tasks', admin: true, operator: true, viewer: false },
  { action: 'Control Robots', admin: true, operator: true, viewer: false },
  { action: 'Send Commands', admin: true, operator: true, viewer: false },
  { action: 'Activate Emergency', admin: true, operator: false, viewer: false },
  { action: 'View Logs', admin: true, operator: true, viewer: true },
  { action: 'Export Data', admin: true, operator: true, viewer: false },
  { action: 'Manage Settings', admin: true, operator: false, viewer: false },
  { action: 'View Audit Trail', admin: true, operator: true, viewer: true },
]

type Role = 'admin' | 'operator' | 'viewer'

const ROLE_HEADERS: { key: Role; label: string; color: string; bgColor: string }[] = [
  { key: 'admin', label: 'Admin', color: 'text-red-400', bgColor: 'bg-red-500/10 border-red-500/30' },
  { key: 'operator', label: 'Operator', color: 'text-yellow-400', bgColor: 'bg-yellow-500/10 border-yellow-500/30' },
  { key: 'viewer', label: 'Viewer', color: 'text-blue-400', bgColor: 'bg-blue-500/10 border-blue-500/30' },
]

// ── Helpers ──────────────────────────────────────────────────────────────

function getCurrentUserRole(): Role {
  try {
    const token = localStorage.getItem('token')
    if (!token) return 'viewer'
    const payload = JSON.parse(atob(token.split('.')[1]))
    return (payload.role as Role) || 'viewer'
  } catch {
    return 'viewer'
  }
}

// ── Component ────────────────────────────────────────────────────────────

export default function PermissionsMatrix() {
  const currentRole = getCurrentUserRole()

  return (
    <div className="bg-card border border-border rounded-lg p-6">
      <h2 className="text-lg font-semibold text-foreground flex items-center gap-2 mb-4">
        <Shield className="h-5 w-5 text-primary" />
        Role-Based Permissions
      </h2>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className="py-2.5 pr-4 text-left text-muted-foreground font-medium text-xs uppercase tracking-wide">
                Action
              </th>
              {ROLE_HEADERS.map((role) => (
                <th
                  key={role.key}
                  className={cn(
                    'py-2.5 px-4 text-center font-medium text-xs uppercase tracking-wide min-w-[90px]',
                    role.color
                  )}
                >
                  <div className="flex flex-col items-center gap-1">
                    <span
                      className={cn(
                        'px-2.5 py-0.5 rounded-full border text-[10px]',
                        role.bgColor,
                        currentRole === role.key && 'ring-1 ring-primary ring-offset-1 ring-offset-card'
                      )}
                    >
                      {role.label}
                    </span>
                    {currentRole === role.key && (
                      <span className="text-[9px] text-primary font-normal">(You)</span>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PERMISSIONS.map((perm) => (
              <tr key={perm.action} className="border-b border-border/50 hover:bg-secondary/20 transition-colors">
                <td className="py-2.5 pr-4 text-foreground text-xs font-medium">
                  {perm.action}
                </td>
                {ROLE_HEADERS.map((role) => {
                  const allowed = perm[role.key]
                  return (
                    <td key={role.key} className="py-2.5 px-4 text-center">
                      {allowed ? (
                        <span className="inline-flex items-center justify-center h-5 w-5 rounded-full bg-green-500/20">
                          <Check className="h-3 w-3 text-green-400" />
                        </span>
                      ) : (
                        <span className="inline-flex items-center justify-center h-5 w-5 rounded-full bg-red-500/20">
                          <X className="h-3 w-3 text-red-400" />
                        </span>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-start gap-2 text-xs text-muted-foreground bg-secondary/30 rounded-md px-3 py-2 border border-border">
        <Info className="h-3.5 w-3.5 mt-0.5 shrink-0" />
        <span>Contact your administrator to change role permissions. Permission changes require a system restart.</span>
      </div>
    </div>
  )
}

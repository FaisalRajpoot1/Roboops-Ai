export const WS_EVENTS = {
  ROBOT_UPDATE: 'robot:update',
  ROBOT_POSITION: 'robot:position',
  TASK_UPDATE: 'task:update',
  TASK_CREATED: 'task:created',
  TASK_ESCALATED: 'task:escalated',
  ALERT_NEW: 'alert:new',
  METRICS_UPDATE: 'metrics:update',
  FLEET_STATUS: 'fleet:status',
  AI_DECISION: 'ai:decision',
  AI_FLEET_RECOMMENDATION: 'ai:fleet_recommendation',
  COLLISION_WARNING: 'collision:warning',
  EMERGENCY_ACTIVATED: 'emergency:activated',
  EMERGENCY_DEACTIVATED: 'emergency:deactivated',
  ANOMALY_DETECTED: 'anomaly:detected',
  COORDINATION_DECISION: 'coordination:decision',
  ROBOT_MESSAGE: 'robot:message',
  GEOFENCE_VIOLATION: 'geofence:violation',
} as const

export type WsEventName = (typeof WS_EVENTS)[keyof typeof WS_EVENTS]

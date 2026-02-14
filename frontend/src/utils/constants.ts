export const HOSPITAL_LOCATIONS = [
  'Room 101', 'Room 102', 'Room 103', 'Room 104', 'Room 105',
  'Room 106', 'Room 107', 'Room 108', 'Room 109', 'Room 110',
  'Pharmacy', 'Laboratory', 'Nurse Station',
  'Corridor A', 'Corridor B',
  'Elevator 1', 'Elevator 2',
  'Charging Station 1', 'Charging Station 2', 'Charging Station 3',
] as const

export const TASK_TYPES = [
  { value: 'medication', label: 'Medication', icon: 'Pill' },
  { value: 'lab_sample', label: 'Lab Sample', icon: 'TestTube' },
  { value: 'supplies', label: 'Supplies', icon: 'Package' },
  { value: 'equipment', label: 'Equipment', icon: 'Wrench' },
] as const

export const PRIORITY_LEVELS = [
  { value: 'low', label: 'Low', color: 'text-gray-400' },
  { value: 'medium', label: 'Medium', color: 'text-blue-400' },
  { value: 'high', label: 'High', color: 'text-orange-400' },
  { value: 'urgent', label: 'Urgent', color: 'text-red-400' },
] as const

export const ROBOT_STATUS_COLORS = {
  active: '#22c55e',
  idle: '#eab308',
  charging: '#3b82f6',
  error: '#ef4444',
  offline: '#6b7280',
} as const

export const ROBOT_STATUS_LABELS = {
  active: 'Active',
  idle: 'Idle',
  charging: 'Charging',
  error: 'Error',
  offline: 'Offline',
} as const

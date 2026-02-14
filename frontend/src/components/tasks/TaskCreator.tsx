import { useState } from 'react'
import {
  Plus,
  Pill,
  TestTube,
  Package,
  Wrench,
  RotateCcw,
  AlertCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTaskManagement } from '@/hooks/useTaskManagement'
import { HOSPITAL_LOCATIONS, TASK_TYPES, PRIORITY_LEVELS } from '@/utils/constants'
import { validateTaskCreation } from '@/utils/validation'
import type { TaskType, TaskPriority, CreateTaskPayload } from '@/types/task.types'

const TASK_TYPE_ICONS: Record<string, React.ReactNode> = {
  medication: <Pill className="h-4 w-4" />,
  lab_sample: <TestTube className="h-4 w-4" />,
  supplies: <Package className="h-4 w-4" />,
  equipment: <Wrench className="h-4 w-4" />,
}

const ROBOTS = [
  { value: '', label: 'Auto-assign' },
  { value: 'bot-01', label: 'Bot-01' },
  { value: 'bot-02', label: 'Bot-02' },
  { value: 'bot-03', label: 'Bot-03' },
]

const initialFormState = {
  type: '' as TaskType | '',
  pickupLocation: '',
  deliveryLocation: '',
  priority: '' as TaskPriority | '',
  deadline: '',
  assignedRobot: '',
  specialInstructions: '',
}

export default function TaskCreator() {
  const { createTask } = useTaskManagement()
  const [form, setForm] = useState(initialFormState)
  const [errors, setErrors] = useState<string[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)

  const inputClasses =
    'w-full rounded-md bg-secondary border border-border text-foreground text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent transition-colors placeholder:text-muted-foreground'

  const labelClasses = 'block text-sm font-medium text-muted-foreground mb-1.5'

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
    if (errors.length > 0) setErrors([])
  }

  function handleClear() {
    setForm(initialFormState)
    setErrors([])
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    const payload: CreateTaskPayload = {
      type: form.type as TaskType,
      priority: form.priority as TaskPriority,
      pickupLocation: form.pickupLocation,
      deliveryLocation: form.deliveryLocation,
      assignedRobot: form.assignedRobot || null,
      deadline: form.deadline || null,
      specialInstructions: form.specialInstructions,
    }

    const validationErrors = validateTaskCreation(payload)
    if (validationErrors.length > 0) {
      setErrors(validationErrors)
      return
    }

    setIsSubmitting(true)

    try {
      await createTask(payload)
      handleClear()
    } catch (err: any) {
      const message = err?.response?.data?.message || err?.message || 'Failed to create task'
      setErrors([message])
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="rounded-lg border border-border bg-card">
      <div className="flex items-center gap-2 px-5 py-4 border-b border-border">
        <div className="flex items-center justify-center h-8 w-8 rounded-md bg-primary/15 text-primary">
          <Plus className="h-4 w-4" />
        </div>
        <h2 className="text-base font-semibold text-card-foreground">Create New Task</h2>
      </div>

      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        {errors.length > 0 && (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 space-y-1">
            {errors.map((error, i) => (
              <div key={i} className="flex items-center gap-2 text-sm text-destructive">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {error}
              </div>
            ))}
          </div>
        )}

        {/* Task Type */}
        <div>
          <label className={labelClasses}>Task Type</label>
          <div className="relative">
            <select
              name="type"
              value={form.type}
              onChange={handleChange}
              className={inputClasses}
            >
              <option value="">Select task type</option>
              {TASK_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
            {form.type && (
              <div className="absolute right-8 top-1/2 -translate-y-1/2 text-muted-foreground">
                {TASK_TYPE_ICONS[form.type]}
              </div>
            )}
          </div>
        </div>

        {/* Pickup Location */}
        <div>
          <label className={labelClasses}>Pickup Location</label>
          <select
            name="pickupLocation"
            value={form.pickupLocation}
            onChange={handleChange}
            className={inputClasses}
          >
            <option value="">Select pickup location</option>
            {HOSPITAL_LOCATIONS.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
        </div>

        {/* Delivery Location */}
        <div>
          <label className={labelClasses}>Delivery Location</label>
          <select
            name="deliveryLocation"
            value={form.deliveryLocation}
            onChange={handleChange}
            className={inputClasses}
          >
            <option value="">Select delivery location</option>
            {HOSPITAL_LOCATIONS.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
        </div>

        {/* Priority */}
        <div>
          <label className={labelClasses}>Priority</label>
          <select
            name="priority"
            value={form.priority}
            onChange={handleChange}
            className={inputClasses}
          >
            <option value="">Select priority</option>
            {PRIORITY_LEVELS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
          {form.priority && (
            <div className="mt-1.5 flex items-center gap-2">
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  form.priority === 'low' && 'bg-gray-400',
                  form.priority === 'medium' && 'bg-blue-400',
                  form.priority === 'high' && 'bg-orange-400',
                  form.priority === 'urgent' && 'bg-red-400'
                )}
              />
              <span
                className={cn(
                  'text-xs',
                  form.priority === 'low' && 'text-gray-400',
                  form.priority === 'medium' && 'text-blue-400',
                  form.priority === 'high' && 'text-orange-400',
                  form.priority === 'urgent' && 'text-red-400'
                )}
              >
                {PRIORITY_LEVELS.find((p) => p.value === form.priority)?.label} Priority
              </span>
            </div>
          )}
        </div>

        {/* Deadline */}
        <div>
          <label className={labelClasses}>Deadline</label>
          <input
            type="datetime-local"
            name="deadline"
            value={form.deadline}
            onChange={handleChange}
            className={cn(inputClasses, '[color-scheme:dark]')}
          />
        </div>

        {/* Assign Robot */}
        <div>
          <label className={labelClasses}>Assign Robot</label>
          <select
            name="assignedRobot"
            value={form.assignedRobot}
            onChange={handleChange}
            className={inputClasses}
          >
            {ROBOTS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>

        {/* Special Instructions */}
        <div>
          <label className={labelClasses}>Special Instructions</label>
          <textarea
            name="specialInstructions"
            value={form.specialInstructions}
            onChange={handleChange}
            maxLength={500}
            rows={3}
            placeholder="Add any special handling instructions..."
            className={cn(inputClasses, 'resize-none')}
          />
          <div className="mt-1 flex justify-end">
            <span
              className={cn(
                'text-xs',
                form.specialInstructions.length > 450
                  ? 'text-warning'
                  : 'text-muted-foreground'
              )}
            >
              {form.specialInstructions.length}/500
            </span>
          </div>
        </div>

        {/* Buttons */}
        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={isSubmitting}
            className={cn(
              'flex-1 flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground',
              'hover:bg-primary/90 transition-colors',
              'disabled:opacity-50 disabled:cursor-not-allowed'
            )}
          >
            <Plus className="h-4 w-4" />
            {isSubmitting ? 'Creating...' : 'Create Task'}
          </button>
          <button
            type="button"
            onClick={handleClear}
            className={cn(
              'flex items-center justify-center gap-2 rounded-md border border-border bg-secondary px-4 py-2.5 text-sm font-medium text-secondary-foreground',
              'hover:bg-secondary/80 transition-colors'
            )}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </form>
    </div>
  )
}

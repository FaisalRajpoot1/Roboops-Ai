import type { CreateTaskPayload } from '@/types/task.types'

export function validateTaskCreation(data: CreateTaskPayload): string[] {
  const errors: string[] = []

  if (!data.type) errors.push('Task type is required')
  if (!data.priority) errors.push('Priority is required')
  if (!data.pickupLocation) errors.push('Pickup location is required')
  if (!data.deliveryLocation) errors.push('Delivery location is required')
  if (data.pickupLocation === data.deliveryLocation) {
    errors.push('Pickup and delivery locations must be different')
  }
  if (data.deadline && new Date(data.deadline) <= new Date()) {
    errors.push('Deadline must be in the future')
  }

  return errors
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

export function validatePassword(password: string): string[] {
  const errors: string[] = []
  if (password.length < 8) errors.push('Password must be at least 8 characters')
  return errors
}

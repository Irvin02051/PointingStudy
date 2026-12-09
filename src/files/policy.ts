import type { Point } from '../study'
import { assistanceConfig as config } from './config'
import { boundaryDistance } from './geometry'
import type { ButtonGeometry, Sizes } from './geometry'
import { actions } from './tasks'
import type { Action } from './tasks'
export type FileCondition = 'fixed' | 'nearest' | 'selective' | 'large' | 'locations'
export const fileLabels: Record<FileCondition, string> = { fixed: 'Fixed small', large: 'Fixed large', locations: 'Enlargement from miss locations', nearest: 'Nearest after misses (legacy)', selective: 'Fixed-step adaptation' }
export type Assistance = { sizes: Sizes; pending: Action | null; count: number }
export function freshAssistance(condition: FileCondition = 'fixed'): Assistance {
  return { sizes: Object.fromEntries(actions.map(action => [action, condition === 'large' ? 48 : config.initialSize])) as Sizes, pending: null, count: 0 }
}
export function inferCandidate(point: Point, buttons: ButtonGeometry[], condition: FileCondition) {
  const ranked = buttons.map(button => ({ action: button.action, distance: boundaryDistance(point, button) })).sort((a, b) => a.distance - b.distance)
  const proximityRejected = (condition === 'selective' || condition === 'locations') && ranked[0].distance > config.proximityPx
  const ambiguityRejected = (condition === 'selective' || condition === 'locations') && ranked[1].distance - ranked[0].distance < config.ambiguityMarginPx
  return { candidate: (condition === 'fixed' || condition === 'large') ? null : ranked[0].action, proximityRejected, ambiguityRejected }
}
export function assist(state: Assistance, inference: ReturnType<typeof inferCandidate>) {
  if (!inference.candidate || inference.proximityRejected || inference.ambiguityRejected) return { ...state, pending: null, count: 0 }
  const pending = inference.candidate
  const count = state.pending === pending ? state.count + 1 : 1
  if (count < config.missesRequired) return { ...state, pending, count }
  return { sizes: { ...state.sizes, [pending]: fixedStepWidth(state.sizes[pending]) }, pending: null, count: 0 }
}

export const currentConditions: FileCondition[] = ['fixed', 'large', 'selective', 'locations']

export function fixedStepWidth(width: number) { return Math.min(config.maximumSize, width + config.sizeStep) }

import type { Point } from '../study'
import { actions } from './tasks'
import type { Action } from './tasks'
import { toolbarLayout } from './config'
export type ButtonGeometry = { action: Action; x: number; y: number; size: number }
export type Sizes = Record<Action, number>
export function buttonGeometries(sizes: Sizes): ButtonGeometry[] {
  return actions.map((action, i) => ({ action, x: toolbarLayout.slotWidth * (i + .5), y: toolbarLayout.centerY, size: sizes[action] }))
}
export function boundaryDistance(point: Point, button: ButtonGeometry) {
  return Math.hypot(Math.max(0, Math.abs(point.x - button.x) - button.size / 2), Math.max(0, Math.abs(point.y - button.y) - button.size / 2))
}
export function insideToolbar(point: Point) {
  return point.x >= 0 && point.y >= 0 && point.x < toolbarLayout.width && point.y < toolbarLayout.height
}

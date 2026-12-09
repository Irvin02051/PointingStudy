// click.isPrimary may be false even after a primary-pointer gesture.
// Read primary status on pointerdown; still measure at click time.
export function createToolbarClickGate() {
  let primaryPointerId: number | null = null
  return {
    pointerDown(event: { isPrimary: boolean; button: number; pointerId: number }) {
      primaryPointerId = event.isPrimary && event.button === 0 ? event.pointerId : null
    },
    cancel() { primaryPointerId = null },
    click(event: { button: number; detail: number; pointerId?: number }) {
      const accepted = primaryPointerId !== null && event.button === 0 && event.detail > 0
        && (event.pointerId === undefined || event.pointerId === primaryPointerId)
      primaryPointerId = null
      return accepted
    },
  }
}

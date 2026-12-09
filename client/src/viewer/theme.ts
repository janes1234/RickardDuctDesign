// The 3D scene takes its colours from the CSS tokens (styles/tokens.css), so it follows
// light/dark like the rest of the page.
import * as THREE from 'three'

export const THEME_KEY = 'duct-design:theme'

/** A colour token's current value, e.g. token('--paper'). */
export function token(name: string): THREE.Color {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return new THREE.Color(v || '#888888')
}

/**
 * Calls `apply` now and whenever the theme changes (toggle, or the system setting).
 * Returns a function that stops it.
 */
export function followTheme(apply: () => void) {
  apply()
  const observer = new MutationObserver(apply)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  const system = matchMedia('(prefers-color-scheme: dark)')
  system.addEventListener('change', apply)
  return () => {
    observer.disconnect()
    system.removeEventListener('change', apply)
  }
}

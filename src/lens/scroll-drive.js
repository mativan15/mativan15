/**
 * Normalized scroll through a hero section (0 at the top, 1 when the section
 * has scrolled by its track minus one viewport). Used only for page scroll —
 * not pointer zoom on the canvas.
 *
 * @param {number} scrollY
 * @param {number} sectionTop  document Y of the section top
 * @param {number} sectionHeight
 * @param {number} viewportHeight
 */
export function heroScrollProgress(scrollY, sectionTop, sectionHeight, viewportHeight) {
  const range = Math.max(1, sectionHeight - viewportHeight)
  return Math.min(1, Math.max(0, (scrollY - sectionTop) / range))
}

/**
 * @param {HTMLElement} section  Usually `.lens-hero-scroll`
 * @returns {{
 *   progress: number;
 *   range: number;
 *   refresh: () => void;
 *   dispose: () => void;
 * }}
 */
export function bindHeroScrollDrive(section) {
  const drive = { progress: 0, range: 1 }

  function refresh() {
    const rect = section.getBoundingClientRect()
    const top = window.scrollY + rect.top
    const height = section.offsetHeight
    const view = window.innerHeight
    drive.range = Math.max(1, height - view)
    drive.progress = heroScrollProgress(window.scrollY, top, height, view)
  }

  const onScroll = () => refresh()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll, { passive: true })
  const observer = new ResizeObserver(onScroll)
  observer.observe(section)
  refresh()

  return {
    get progress() {
      return drive.progress
    },
    get range() {
      return drive.range
    },
    refresh,
    dispose() {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      observer.disconnect()
    },
  }
}
/** Serene — the site's only client script, re-initialized on every Astro view-transition navigation. */
import { t } from '@/lib/client-i18n'

let controller: AbortController | undefined
let revealObserver: IntersectionObserver | undefined

const reduceMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

function setupHeader(signal: AbortSignal) {
  const header = document.getElementById('site-header')
  if (!header) return
  const panel = document.getElementById('mobile-nav')
  let previousScrollY = window.scrollY
  let frameRequested = false

  const update = () => {
    frameRequested = false
    const scrollY = window.scrollY
    const isScrolled = header.classList.contains('scrolled')

    // Separate enter/exit thresholds prevent flicker near the top.
    if (!isScrolled && scrollY >= 30) header.classList.add('scrolled')
    else if (isScrolled && scrollY <= 8) header.classList.remove('scrolled')

    const menuOpen = panel?.classList.contains('open') ?? false
    const headerFocused = header.contains(document.activeElement)
    const scrollDelta = scrollY - previousScrollY

    if (menuOpen || headerFocused || scrollY <= 400 || scrollDelta < -4) {
      header.classList.remove('header-hidden')
    } else if (scrollDelta > 6) {
      header.classList.add('header-hidden')
    }

    previousScrollY = scrollY
  }

  const requestUpdate = () => {
    if (frameRequested) return
    frameRequested = true
    requestAnimationFrame(update)
  }

  update()
  window.addEventListener('scroll', requestUpdate, { passive: true, signal })
  header.addEventListener('focusin', requestUpdate, { signal })
}

function setupMobileNav(signal: AbortSignal) {
  const button = document.getElementById('menu-button')
  const panel = document.getElementById('mobile-nav')
  if (!button || !panel) return

  const setOpen = (open: boolean, { refocus = false } = {}) => {
    button.setAttribute('aria-expanded', String(open))
    panel.classList.toggle('open', open)
    if (!open && refocus) button.focus({ preventScroll: true })
  }

  button.addEventListener(
    'click',
    () => setOpen(!panel.classList.contains('open')),
    { signal }
  )
  document.addEventListener(
    'keydown',
    (e) => {
      // Only a real close steals focus back to the button — an Escape pressed
      // elsewhere on the page must leave focus where it is.
      if (e.key === 'Escape' && panel.classList.contains('open'))
        setOpen(false, { refocus: true })
    },
    { signal }
  )
  document.addEventListener(
    'click',
    (e) => {
      if (
        panel.classList.contains('open') &&
        e.target instanceof Node &&
        !panel.contains(e.target) &&
        !button.contains(e.target)
      )
        setOpen(false)
    },
    { signal }
  )
}

/* Theme: apply + animated circular reveal on toggle */

type Theme = 'light' | 'dark'

const currentTheme = (): Theme =>
  document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  const color =
    meta?.dataset[theme === 'dark' ? 'themeColorDark' : 'themeColorLight']
  if (meta && color) meta.content = color
  try {
    localStorage.setItem('theme', theme)
  } catch {
    /* private mode */
  }
}

async function animatedThemeSwitch(next: Theme, x: number, y: number) {
  const root = document.documentElement
  if (!document.startViewTransition || reduceMotion()) {
    applyTheme(next)
    return
  }
  // Silence page transitions + shared-element names during the reveal
  root.setAttribute('data-theme-switching', '')
  const vt = document.startViewTransition(() => applyTheme(next))
  try {
    await vt.ready
    const radius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    )
    await root.animate(
      {
        clipPath: [
          `circle(0px at ${x}px ${y}px)`,
          `circle(${radius}px at ${x}px ${y}px)`
        ]
      },
      {
        duration: 550,
        easing: 'cubic-bezier(0.25, 1, 0.5, 1)',
        pseudoElement: '::view-transition-new(root)'
      }
    ).finished
  } catch {
    /* view transition skipped */
  } finally {
    vt.finished.finally(() => root.removeAttribute('data-theme-switching'))
  }
}

function setupThemeToggle(signal: AbortSignal) {
  const synchronizeButton = (button: HTMLElement) => {
    const isDark = currentTheme() === 'dark'
    button.setAttribute('aria-pressed', String(isDark))
    button.setAttribute(
      'aria-label',
      t(isDark ? 'theme.light' : 'theme.dark')
    )
  }

  for (const button of document.querySelectorAll<HTMLElement>(
    '[data-theme-toggle]'
  )) {
    synchronizeButton(button)
    button.addEventListener(
      'click',
      () => {
        const rect = button.getBoundingClientRect()
        void animatedThemeSwitch(
          currentTheme() === 'dark' ? 'light' : 'dark',
          rect.left + rect.width / 2,
          rect.top + rect.height / 2
        ).finally(() => synchronizeButton(button))
      },
      { signal }
    )
  }
}

function setupReveal(signal: AbortSignal) {
  const elements = document.querySelectorAll<HTMLElement>(
    '[data-reveal]:not(.revealed)'
  )
  if (!elements.length) return
  if (reduceMotion() || !('IntersectionObserver' in window)) {
    elements.forEach((el) => el.classList.add('revealed'))
    return
  }
  revealObserver = new IntersectionObserver(
    (entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const el = entry.target as HTMLElement
        el.classList.add('revealed')
        observer.unobserve(el)
        // Then hand transitions back to the element's own styles (hover lifts)
        const delay = parseFloat(getComputedStyle(el).transitionDelay) * 1000 || 0
        const timer = setTimeout(() => {
          el.removeAttribute('data-reveal')
          el.classList.remove('revealed')
          el.style.removeProperty('--reveal-delay')
        }, 750 + delay)
        signal.addEventListener('abort', () => clearTimeout(timer), {
          once: true
        })
      }
    },
    { threshold: 0.05, rootMargin: '0px 0px -5% 0px' }
  )
  elements.forEach((el) => revealObserver!.observe(el))
}

function settleSoftNavigationReveals() {
  if (!document.documentElement.hasAttribute('data-soft-navigation')) return

  // The route-level fade is the only entrance on soft navigation; strip
  // data-reveal at once so hover transitions on cards/links stay intact.
  for (const element of document.querySelectorAll<HTMLElement>('[data-reveal]')) {
    element.removeAttribute('data-reveal')
    element.classList.remove('revealed')
    element.style.removeProperty('--reveal-delay')
  }
}

function setupBackToTop(signal: AbortSignal) {
  const button = document.getElementById('back-to-top')
  if (!button) return
  const footer = document.querySelector('body > footer .footer-shell > div')
  const update = () => {
    button.classList.toggle('visible', window.scrollY > 640)
    const footerBounds = footer?.getBoundingClientRect()
    const buttonBounds = button.getBoundingClientRect()
    const besideFooter = footerBounds && buttonBounds.left < footerBounds.right && buttonBounds.right > footerBounds.left
    button.style.bottom = besideFooter && footerBounds.top < window.innerHeight
      ? `calc(${window.innerHeight - footerBounds.top + 16}px + env(safe-area-inset-bottom))`
      : ''
  }
  update()
  window.addEventListener('scroll', update, { passive: true, signal })
  window.addEventListener('resize', update, { passive: true, signal })
  button.addEventListener(
    'click',
    () =>
      window.scrollTo({
        top: 0,
        behavior: reduceMotion() ? 'auto' : 'smooth'
      }),
    { signal }
  )
}

function setupProgress(signal: AbortSignal) {
  const bar = document.getElementById('reading-progress')
  if (!bar) return
  let ticking = false
  const update = () => {
    ticking = false
    const max = document.documentElement.scrollHeight - window.innerHeight
    const progress = max > 0 ? Math.min(1, window.scrollY / max) : 0
    bar.style.transform = `scaleX(${progress})`
  }
  update()
  window.addEventListener(
    'scroll',
    () => {
      if (!ticking) {
        ticking = true
        requestAnimationFrame(update)
      }
    },
    { passive: true, signal }
  )
}

function setupToc(signal: AbortSignal) {
  const toc = document.getElementById('toc')
  if (!toc) return
  const marker = toc.querySelector<HTMLElement>('.toc-marker')
  const links = [...toc.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')]
  const targets = links
    .map((link) => ({
      link,
      heading: document.getElementById(
        decodeURIComponent(link.hash.slice(1))
      )
    }))
    .filter((t): t is { link: HTMLAnchorElement; heading: HTMLElement } =>
      Boolean(t.heading)
    )
  if (!targets.length) return
  const groups = [...toc.querySelectorAll<HTMLElement>('li[data-toc-group]')]

  let active: HTMLAnchorElement | undefined
  let ticking = false

  /* Mid-fold the active link's offsetTop is stale (chasing it bounces), so
     aim at the FUTURE: for each sub-list ending above the link, add settled
     height (scrollHeight unfolding, 0 folding) minus rendered height. One
     slide, landing in step with the fold — both 0.3s on the same curve. */
  const settledMarkerY = (link: HTMLAnchorElement) => {
    let y = link.offsetTop
    for (const group of groups) {
      const sub = group.querySelector<HTMLElement>('.toc-sub')
      if (!sub || sub.contains(link) || sub.offsetTop >= link.offsetTop)
        continue
      const rendered = sub.getBoundingClientRect().height
      if (group.classList.contains('is-active')) {
        const settled =
          (sub.firstElementChild as HTMLElement | null)?.scrollHeight ??
          rendered
        y += settled - rendered
      } else {
        y -= rendered
      }
    }
    return y
  }

  const update = () => {
    ticking = false
    let current = targets[0]
    for (const target of targets) {
      if (target.heading.getBoundingClientRect().top <= 132) current = target
      else break
    }
    if (!current || current.link === active) return
    active = current.link
    for (const { link } of targets)
      link.classList.toggle('active', link === active)
    // Unfold only the chapter that owns the active heading.
    const activeGroup = active.closest('li[data-toc-group]')
    for (const group of groups)
      group.classList.toggle('is-active', group === activeGroup)
    if (marker) {
      marker.style.opacity = '1'
      marker.style.transform = `translateY(${settledMarkerY(active) + 6}px)`
      marker.style.height = `${active.offsetHeight - 12}px`
    }
  }
  update()
  window.addEventListener(
    'scroll',
    () => {
      if (!ticking) {
        ticking = true
        requestAnimationFrame(update)
      }
    },
    { passive: true, signal }
  )
}

/* Copy and collapse controls on code blocks */

const COPY_ICON = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="icon-copy" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="3"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`
const CHECK_ICON = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon-check" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`
const CHEVRON_ICON = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`
const COLLAPSIBLE_CODE_LINES = 15
let codeBlockId = 0

function setupCodeBlocks(signal: AbortSignal) {
  for (const block of document.querySelectorAll<HTMLElement>('pre.astro-code')) {
    block.dataset.enhanced = ''

    // Keep controls pinned while the highlighted code scrolls horizontally.
    let frame = block.closest<HTMLElement>('.code-frame')
    if (!frame) {
      frame = document.createElement('div')
      frame.className = 'code-frame'
      block.parentNode?.insertBefore(frame, block)
      frame.appendChild(block)
    }

    const language = block.dataset.language?.trim()
    let caption = frame.querySelector<HTMLElement>('.code-caption')
    if (language && !caption) {
      caption = document.createElement('div')
      caption.className = 'code-caption'
      frame.insertBefore(caption, block)
    }

    let label = frame.querySelector<HTMLElement>('.code-language')
    if (language && !label) {
      label = document.createElement('span')
      label.className = 'code-language'
      label.textContent = language
    }
    if (caption && label && label.parentElement !== caption)
      caption.appendChild(label)

    const controlContainer = caption ?? frame
    let copyButton = frame.querySelector<HTMLButtonElement>('.code-copy')
    if (!copyButton) {
      copyButton = document.createElement('button')
      copyButton.className = 'code-copy'
      copyButton.type = 'button'
      copyButton.setAttribute('aria-label', t('code.copy'))
      copyButton.innerHTML = COPY_ICON + CHECK_ICON
      controlContainer.appendChild(copyButton)
    }
    if (copyButton.parentElement !== controlContainer)
      controlContainer.appendChild(copyButton)
    const codeElement = block.querySelector('code')
    copyButton.addEventListener(
      'click',
      async () => {
        try {
          await navigator.clipboard.writeText(codeElement?.innerText ?? '')
          copyButton.setAttribute('data-copied', '')
          const timer = setTimeout(
            () => copyButton.removeAttribute('data-copied'),
            1600
          )
          signal.addEventListener('abort', () => clearTimeout(timer), {
            once: true
          })
        } catch {
          /* clipboard unavailable */
        }
      },
      { signal }
    )

    const code = codeElement?.innerText.replace(/\n$/, '') ?? ''
    const lineCount = code ? code.split('\n').length : 0
    if (lineCount <= COLLAPSIBLE_CODE_LINES) continue

    frame.classList.add('is-collapsible')
    if (!frame.hasAttribute('data-code-expanded'))
      frame.classList.add('is-collapsed')

    if (!block.id) block.id = `code-block-${++codeBlockId}`
    let toggle = frame.querySelector<HTMLButtonElement>('.code-toggle')
    if (!toggle) {
      toggle = document.createElement('button')
      toggle.className = 'code-toggle'
      toggle.type = 'button'
      toggle.innerHTML = `${CHEVRON_ICON}<span></span>`
      frame.appendChild(toggle)
    }
    toggle.setAttribute('aria-controls', block.id)

    const updateToggle = () => {
      const expanded = !frame.classList.contains('is-collapsed')
      toggle.setAttribute('aria-expanded', String(expanded))
      toggle.setAttribute(
        'aria-label',
        t(expanded ? 'code.collapseBlock' : 'code.expand')
      )
      const label = toggle.querySelector('span')
      if (label) label.textContent = t(expanded ? 'code.collapse' : 'code.expand')
    }

    updateToggle()
    toggle.addEventListener(
      'click',
      () => {
        const expanded = frame.classList.toggle('is-collapsed') === false
        frame.toggleAttribute('data-code-expanded', expanded)
        updateToggle()
        if (!expanded && frame.getBoundingClientRect().top < 0)
          frame.scrollIntoView({ block: 'start' })
      },
      { signal }
    )
  }
}

function setupImageZoom(signal: AbortSignal) {
  let source: HTMLElement | null = null
  let zoomed: HTMLElement | null = null
  let overlay: HTMLDivElement | null = null
  let closing = false
  let closeTimer: ReturnType<typeof setTimeout> | undefined
  let originRect: DOMRect | null = null
  let baseScale = 1
  let baseTx = 0
  let baseTy = 0
  let currentScale = 1
  let currentTx = 0
  let currentTy = 0
  let dragging = false
  let dragMoved = false
  let suppressClick = false
  let dragStartX = 0
  let dragStartY = 0
  let dragStartTx = 0
  let dragStartTy = 0

  const isImage = (el: HTMLElement): el is HTMLImageElement =>
    el instanceof HTMLImageElement

  const applyTransform = () => {
    if (!zoomed) return
    zoomed.style.transform = `translate3d(${currentTx}px, ${currentTy}px, 0) scale(${currentScale})`
  }

  const finishClose = (restoreFocus: boolean) => {
    clearTimeout(closeTimer)
    zoomed?.remove()
    overlay?.remove()
    source?.classList.remove('medium-zoom-image--hidden')
    document.documentElement.classList.remove('medium-zoom--opened')
    if (restoreFocus) source?.focus({ preventScroll: true })
    source = null
    zoomed = null
    overlay = null
    originRect = null
    closing = false
    dragging = false
    dragMoved = false
    suppressClick = false
  }

  const close = (restoreFocus = true, immediate = false) => {
    if (!source || !zoomed || !overlay || closing) return
    closing = true
    dragging = false
    zoomed.classList.remove('is-dragging')
    if (zoomed.style.transition === 'none') {
      zoomed.style.transition = ''
      // Flush style so the closing transform still animates smoothly.
      void zoomed.offsetWidth
    }
    zoomed.classList.remove('medium-zoom-image--opened')
    zoomed.style.transform = 'none'
    overlay.classList.remove('medium-zoom-overlay--opened')

    if (immediate || reduceMotion()) finishClose(restoreFocus)
    else closeTimer = setTimeout(() => finishClose(restoreFocus), 320)
  }

  const open = (target: HTMLElement) => {
    if (source) return

    let clone: HTMLElement
    if (isImage(target)) {
      if (!target.complete) {
        target
          .decode()
          .then(() => open(target))
          .catch(() => {})
        return
      }
      const imgClone = target.cloneNode(false) as HTMLImageElement
      imgClone.removeAttribute('srcset')
      imgClone.removeAttribute('sizes')
      imgClone.src = target.currentSrc || target.src
      imgClone.alt = target.alt
      imgClone.className = 'medium-zoom-image medium-zoom-image--clone'
      clone = imgClone
    } else {
      const svg = target.querySelector<SVGSVGElement>('pre.mermaid svg')
      if (!svg) return
      const frameClone = target.cloneNode(true) as HTMLElement
      // Avoid duplicate SVG marker/style IDs while the source frame remains hidden.
      if (svg.id) {
        frameClone.innerHTML = frameClone.innerHTML.replaceAll(
          svg.id,
          `${svg.id}-zoom`
        )
      }
      frameClone.className = 'mermaid-frame medium-zoom-image medium-zoom-image--clone'
      clone = frameClone
    }

    const rect = target.getBoundingClientRect()
    if (!rect.width || !rect.height) return

    source = target
    originRect = rect
    overlay = document.createElement('div')
    overlay.className = 'medium-zoom-overlay'
    overlay.setAttribute('aria-hidden', 'true')

    zoomed = clone
    zoomed.tabIndex = 0
    zoomed.setAttribute('role', 'button')
    zoomed.setAttribute('aria-label', t('image.close'))

    const style = getComputedStyle(target)
    Object.assign(zoomed.style, {
      top: `${rect.top}px`,
      left: `${rect.left}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      borderRadius: style.borderRadius,
      ...(isImage(target)
        ? {
            objectFit: style.objectFit,
            objectPosition: style.objectPosition,
            // HTML images may carry an inline `zoom` (for example, `zoom: 25%` in
            // an article). The clone uses viewport coordinates, so it must render
            // at its explicit dimensions without inheriting that authoring scale.
            zoom: '1'
          }
        : {})
    })

    document.body.append(overlay, zoomed)
    target.classList.add('medium-zoom-image--hidden')
    document.documentElement.classList.add('medium-zoom--opened')

    const viewportPadding = Math.min(32, window.innerWidth * 0.04)
    const viewportScale = Math.min(
      (window.innerWidth - viewportPadding * 2) / rect.width,
      (window.innerHeight - viewportPadding * 2) / rect.height
    )
    const maxScale =
      isImage(target) && target.naturalWidth
        ? target.naturalWidth / rect.width
        : Math.min(viewportScale, 2.5)
    baseScale = Math.max(0.1, Math.min(viewportScale, maxScale))
    baseTx = window.innerWidth / 2 - (rect.left + rect.width / 2)
    baseTy = window.innerHeight / 2 - (rect.top + rect.height / 2)
    currentScale = baseScale
    currentTx = baseTx
    currentTy = baseTy

    zoomed.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button !== 0 || closing || !zoomed) return
        dragging = true
        dragMoved = false
        dragStartX = event.clientX
        dragStartY = event.clientY
        dragStartTx = currentTx
        dragStartTy = currentTy
        zoomed.setPointerCapture(event.pointerId)
      },
      { signal }
    )
    zoomed.addEventListener(
      'pointermove',
      (event) => {
        if (!dragging || !zoomed) return
        const dx = event.clientX - dragStartX
        const dy = event.clientY - dragStartY
        if (!dragMoved && Math.hypot(dx, dy) < 4) return
        dragMoved = true
        zoomed.classList.add('is-dragging')
        zoomed.style.transition = 'none'
        currentTx = dragStartTx + dx
        currentTy = dragStartTy + dy
        applyTransform()
      },
      { signal }
    )
    const endDrag = () => {
      if (!dragging) return
      dragging = false
      zoomed?.classList.remove('is-dragging')
      if (dragMoved) {
        suppressClick = true
        requestAnimationFrame(() => {
          suppressClick = false
        })
      }
    }
    zoomed.addEventListener('pointerup', endDrag, { signal })
    zoomed.addEventListener('pointercancel', endDrag, { signal })

    requestAnimationFrame(() => {
      if (!zoomed || !overlay) return
      overlay.classList.add('medium-zoom-overlay--opened')
      zoomed.classList.add('medium-zoom-image--opened')
      applyTransform()
      zoomed.focus({ preventScroll: true })
    })
  }

  for (const target of document.querySelectorAll<HTMLElement>(
    '.prose img, [data-zoomable] img, img[data-zoomable], .prose .mermaid-frame'
  )) {
    if (target.closest('a, [data-no-zoom]')) continue
    target.classList.add('medium-zoom-image')
    target.tabIndex = 0
    target.setAttribute('role', 'button')
    target.setAttribute(
      'aria-label',
      isImage(target) && target.alt
        ? t('image.enlargeNamed', { alt: target.alt })
        : t('image.enlarge')
    )
    target.addEventListener('click', () => open(target), { signal })
    target.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        open(target)
      },
      { signal }
    )
  }

  document.addEventListener(
    'wheel',
    (event) => {
      if (!source || !zoomed || !originRect || closing) return
      event.preventDefault()

      const rawDelta =
        event.deltaMode === 1
          ? event.deltaY * 16
          : event.deltaMode === 2
            ? event.deltaY * window.innerHeight
            : event.deltaY
      const delta = Math.max(-300, Math.min(300, rawDelta))
      const minScale = Math.min(0.6, baseScale * 0.6)
      const maxScale = Math.max(baseScale * 4, 6)
      const nextScale = Math.max(
        minScale,
        Math.min(maxScale, currentScale * Math.exp(-delta * 0.0018))
      )
      if (nextScale === currentScale) return

      const k = nextScale / currentScale
      const cx0 = originRect.left + originRect.width / 2
      const cy0 = originRect.top + originRect.height / 2
      let nextTx = event.clientX - cx0 - k * (event.clientX - (cx0 + currentTx))
      let nextTy = event.clientY - cy0 - k * (event.clientY - (cy0 + currentTy))

      // Gently pull back toward the centered resting offset while zooming out.
      if (nextScale < currentScale && nextScale <= baseScale * 1.2) {
        const pull = Math.min(1, (1 - k) * 2.5)
        nextTx += (baseTx - nextTx) * pull
        nextTy += (baseTy - nextTy) * pull
      }

      zoomed.style.transition = 'none'
      currentScale = nextScale
      currentTx = nextTx
      currentTy = nextTy
      applyTransform()
    },
    { passive: false, signal }
  )

  document.addEventListener(
    'click',
    (event) => {
      if (suppressClick) return
      if (
        event.target === overlay ||
        (zoomed && event.target instanceof Node && zoomed.contains(event.target))
      )
        close()
    },
    { signal }
  )
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' && source) close()
      if (
        source &&
        event.target === zoomed &&
        (event.key === 'Enter' || event.key === ' ')
      ) {
        event.preventDefault()
        close()
      }
    },
    { signal }
  )
  let lastWidth = window.innerWidth
  window.addEventListener(
    'resize',
    () => {
      const widthChanged = Math.abs(window.innerWidth - lastWidth) > 40
      lastWidth = window.innerWidth
      if (widthChanged) close(false)
    },
    { signal }
  )
  signal.addEventListener('abort', () => finishClose(false), { once: true })
}

function setupImageLoading(signal: AbortSignal) {
  const images = document.querySelectorAll<HTMLImageElement>(
    'img:not([data-image-skeleton="off"])'
  )

  for (const image of images) {
    image.setAttribute('data-image-loading', '')

    const finish = (failed: boolean) => {
      image.removeAttribute('data-image-loading')
      image.toggleAttribute('data-image-error', failed)
    }

    image.addEventListener('load', () => finish(false), {
      signal,
      once: true
    })
    image.addEventListener('error', () => finish(true), {
      signal,
      once: true
    })

    if (image.complete && image.naturalWidth > 0) finish(false)
    else if (image.complete && image.loading !== 'lazy') finish(true)
  }
}

/* Search (Pagefind, loaded on demand) */

interface PagefindResult {
  data(): Promise<{ url: string; excerpt: string; meta: { title?: string } }>
}
interface Pagefind {
  init?(): void | Promise<void>
  search(query: string): Promise<{ results: PagefindResult[] }>
}

let pagefind: Pagefind | undefined
let pagefindPromise: Promise<Pagefind | null> | undefined
let pagefindImportFailed = false
let pagefindRetryToken = 0

async function loadPagefind(): Promise<Pagefind | null> {
  if (pagefind !== undefined) return pagefind
  if (pagefindPromise) return pagefindPromise
  pagefindPromise = (async () => {
    let imported = false
    try {
      const base = import.meta.env.BASE_URL.replace(/\/$/, '')
      const retry = pagefindImportFailed
        ? `?retry=${++pagefindRetryToken}`
        : ''
      const loaded = (await import(
        /* @vite-ignore */ `${base}/pagefind/pagefind.js${retry}`
      )) as Pagefind
      imported = true
      pagefindImportFailed = false
      await loaded.init?.()
      pagefind = loaded
      return loaded
    } catch {
      // A failed load/init must remain retryable rather than poisoning the cache.
      if (!imported) pagefindImportFailed = true
      pagefindPromise = undefined
      return null
    }
  })()
  return pagefindPromise
}

const safeSearchUrl = (value: string) => {
  try {
    const url = new URL(value, window.location.href)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return url.href
  } catch {
    return null
  }
}

const appendSafeExcerpt = (target: HTMLElement, excerpt: string) => {
  const template = document.createElement('template')
  template.innerHTML = excerpt
  const append = (node: Node, parent: HTMLElement) => {
    if (node.nodeType === Node.TEXT_NODE) {
      parent.append(document.createTextNode(node.textContent ?? ''))
      return
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return
    const element = node as Element
    const tag = element.tagName.toLowerCase()
    if (['script', 'style', 'iframe', 'object', 'svg', 'math', 'template'].includes(tag)) return
    if (tag === 'mark') {
      const mark = document.createElement('mark')
      for (const child of element.childNodes) append(child, mark)
      parent.append(mark)
      return
    }
    // Pagefind excerpts only need text plus mark highlighting. Discard all
    // other elements, but retain their text content safely.
    for (const child of element.childNodes) append(child, parent)
  }
  for (const child of template.content.childNodes) append(child, target)
}

function setupSearch(signal: AbortSignal) {
  const dialog = document.getElementById(
    'search-dialog'
  ) as HTMLDialogElement | null
  if (!dialog) return
  const input = dialog.querySelector<HTMLInputElement>('input[type="search"]')
  const results = dialog.querySelector<HTMLElement>('#search-results')
  const hint = dialog.querySelector<HTMLElement>('#search-hint')
  const status = dialog.querySelector<HTMLElement>('#search-status')
  const retry = dialog.querySelector<HTMLButtonElement>('[data-search-retry]')
  const closeButton = dialog.querySelector<HTMLButtonElement>('[data-search-close]')
  if (!input || !results || !hint) return
  let lastOpener: HTMLElement | null = null
  let generation = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let composing = false

  const valid = (id: number) =>
    id === generation && dialog.open && !signal.aborted
  const announce = (message: string) => {
    if (status) status.textContent = message
  }
  const unavailableMessage = import.meta.env.DEV
    ? t('search.dev')
    : t('search.unavailable')
  const setHint = (message: string, visible = true) => {
    hint.textContent = message
    hint.hidden = !visible
  }
  const invalidate = () => {
    generation++
    clearTimeout(timer)
  }
  const clearSearch = () => {
    invalidate()
    results.innerHTML = ''
    retry && (retry.hidden = true)
    setHint(t('search.hint'))
    announce(t('search.cleared'))
  }

  const loadForRetry = (id: number) => {
    if (!valid(id)) return
    results.innerHTML = ''
    retry && (retry.hidden = true)
    setHint(t('search.loading'))
    announce(t('search.loading'))
    void loadPagefind().then((pf) => {
      if (!valid(id)) return
      if (!pf) {
        setHint(unavailableMessage)
        retry && (retry.hidden = false)
        announce(t('search.indexError'))
      } else if (!input.value.trim()) {
        setHint(t('search.hint'))
        announce(t('search.ready'))
      } else {
        void runSearch(id, input.value.trim())
      }
    })
  }

  const open = (opener?: HTMLElement) => {
    if (dialog.open) return
    lastOpener = opener ?? (document.activeElement as HTMLElement | null)
    if (!dialog.open) dialog.showModal()
    input.select()
    const id = ++generation
    results.innerHTML = ''
    retry && (retry.hidden = true)
    setHint(t('search.loading'))
    announce(t('search.loading'))
    void loadPagefind().then((pf) => {
      if (!valid(id)) return
      if (pf === null) {
        setHint(unavailableMessage)
        retry && (retry.hidden = false)
        announce(t('search.indexError'))
      } else if (!input.value.trim()) {
        setHint(t('search.hint'))
        announce(t('search.ready'))
      } else {
        void runSearch(id, input.value.trim())
      }
    })
  }
  const close = () => {
    if (dialog.open) {
      invalidate()
      dialog.close()
    }
  }

  closeButton?.addEventListener('click', close, { signal })
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault()
    if (!composing) close()
  }, { signal })

  for (const opener of document.querySelectorAll('[data-search-open]'))
    opener.addEventListener(
      'click',
      () => open(opener instanceof HTMLElement ? opener : undefined),
      { signal }
    )

  dialog.addEventListener(
    'close',
    () => {
      if (!dialog.open) {
        invalidate()
        lastOpener?.focus({ preventScroll: true })
      }
    },
    { signal }
  )

  document.addEventListener(
    'keydown',
    (e) => {
      if (e.isComposing || composing) return
      if (e.key === 'Tab' && dialog.open) {
        const stops = [...dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not(:disabled), input:not(:disabled), [tabindex="0"]'
        )].filter(element => element.getClientRects().length > 0)
        const first = stops[0]
        const last = stops[stops.length - 1]
        if (first && last) {
          if (!dialog.contains(document.activeElement) ||
              (e.shiftKey && document.activeElement === first) ||
              (!e.shiftKey && document.activeElement === last)) {
            e.preventDefault()
            const next = e.shiftKey ? last : first
            next.focus()
          }
        }
      }
      // Search inputs can consume the first Escape to clear their value.
      // Match the dialog's advertised shortcut regardless of input contents.
      if (e.key === 'Escape' && dialog.open) {
        e.preventDefault()
        close()
        return
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        dialog.open ? close() : open()
      }
    },
    { signal }
  )

  // e.target === dialog ⇒ backdrop click
  dialog.addEventListener(
    'mousedown',
    (e) => e.target === dialog && close(),
    { signal }
  )

  const runSearch = async (id: number, query: string) => {
    if (!valid(id)) return
    results.innerHTML = ''
    retry && (retry.hidden = true)
    setHint(t('search.searching'))
    announce(t('search.searchingStatus'))
    try {
      const pf = await loadPagefind()
      if (!valid(id)) return
      if (!pf) {
        setHint(unavailableMessage)
        retry && (retry.hidden = false)
        announce(t('search.indexError'))
        return
      }
      const found = await pf.search(query)
      if (!valid(id)) return
      const top = await Promise.all(found.results.slice(0, 8).map((r) => r.data()))
      if (!valid(id)) return
      hint.hidden = true
      results.replaceChildren()
      if (top.length) {
        for (const item of top) {
          const url = safeSearchUrl(item.url)
          if (!url) continue
          const link = document.createElement('a')
          link.href = url
          link.className = 'search-result'
          const title = document.createElement('span')
          title.className = 'search-result-title'
          title.textContent = item.meta.title ?? t('search.untitled')
          const excerpt = document.createElement('span')
          excerpt.className = 'search-result-excerpt'
          appendSafeExcerpt(excerpt, item.excerpt)
          link.append(title, excerpt)
          results.append(link)
        }
      }
      if (!results.childElementCount) {
        const empty = document.createElement('p')
        empty.className = 'search-empty'
        empty.textContent = t('search.empty', { query })
        results.append(empty)
      }
      const resultCount = results.querySelectorAll('.search-result').length
      announce(resultCount
        ? t(resultCount === 1 ? 'search.result' : 'search.results', { count: resultCount })
        : t('search.empty', { query }))
    } catch {
      if (!valid(id)) return
      setHint(t('search.failed'))
      retry && (retry.hidden = false)
      announce(t('search.failedStatus'))
    }
  }

  retry?.addEventListener('click', () => {
    invalidate()
    const id = generation
    if (!input.value.trim()) return loadForRetry(id)
    results.innerHTML = ''
    retry.hidden = true
    void runSearch(id, input.value.trim())
  }, { signal })
  signal.addEventListener('abort', () => invalidate(), { once: true })
  input.addEventListener(
    'input',
    () => {
      if (composing) return
      clearTimeout(timer)
      const id = ++generation
      const query = input.value.trim()
      if (!query) {
        clearSearch()
        return
      }
      results.innerHTML = ''
      retry && (retry.hidden = true)
      setHint(t('search.searching'))
      announce(t('search.searchingStatus'))
      timer = setTimeout(() => {
        void runSearch(id, query)
      }, 160)
    },
    { signal }
  )
  input.addEventListener('compositionstart', () => {
    composing = true
    clearSearch()
  }, { signal })
  input.addEventListener('compositionend', () => {
    composing = false
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }, { signal })
}

function setupHeadingAnchors() {
  const headings = document.querySelectorAll<HTMLHeadingElement>(
    '.prose :is(h1, h2, h3, h4, h5, h6)[id]'
  )
  for (const heading of headings) {
    if (heading.querySelector('.heading-anchor')) continue
    const anchor = document.createElement('a')
    anchor.className = 'heading-anchor'
    anchor.href = `#${heading.id}`
    anchor.textContent = heading.tagName.toLowerCase()
    anchor.setAttribute('aria-label', t('heading.link', { heading: heading.textContent ?? '' }))
    heading.append(anchor)
  }
}

let mermaidRenderId = 0
type MermaidAPI = typeof import('mermaid').default
let mermaidPromise: Promise<MermaidAPI | null> | undefined

async function loadMermaid(): Promise<MermaidAPI | null> {
  if (mermaidPromise) return mermaidPromise
  mermaidPromise = import('mermaid')
    .then((mod) => mod.default)
    .catch(() => {
      mermaidPromise = undefined
      return null
    })
  return mermaidPromise
}

function setupMermaid(signal: AbortSignal) {
  const blocks = Array.from(
    document.querySelectorAll<HTMLElement>('.mermaid-frame pre.mermaid')
  )
  if (!blocks.length) return

  for (const block of blocks) {
    block.dataset.mermaidSource ??= block.textContent ?? ''
  }

  let renderQueue = Promise.resolve()

  const renderAll = () => {
    renderQueue = renderQueue.then(async () => {
      if (signal.aborted) return
      const mermaid = await loadMermaid()
      if (!mermaid || signal.aborted) return

      const theme = currentTheme()
      const fontFamily = getComputedStyle(document.body).fontFamily
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        suppressErrorRendering: true,
        look: 'handDrawn',
        theme: theme === 'dark' ? 'dark' : 'default',
        fontFamily,
        fontSize: 15,
        flowchart: {
          nodeSpacing: 36,
          rankSpacing: 38,
          padding: 14
        }
      })

      for (const block of blocks) {
        if (signal.aborted) return
        if (block.dataset.mermaidTheme === theme) continue
        const source = block.dataset.mermaidSource ?? ''
        if (!source.trim()) continue

        try {
          const id = `mermaid-diagram-${++mermaidRenderId}`
          const { svg, bindFunctions } = await mermaid.render(id, source)
          if (signal.aborted) return
          block.innerHTML = svg
          block.dataset.mermaidTheme = theme
          bindFunctions?.(block)
        } catch {
          // Leave raw diagram text intact when syntax fails to parse.
        }
      }
    })
  }

  renderAll()

  const themeObserver = new MutationObserver(() => renderAll())
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme']
  })
  signal.addEventListener('abort', () => themeObserver.disconnect(), {
    once: true
  })
}

function init() {
  controller?.abort()
  revealObserver?.disconnect()
  controller = new AbortController()
  const { signal } = controller

  settleSoftNavigationReveals()
  setupHeader(signal)
  setupMobileNav(signal)
  setupThemeToggle(signal)
  setupReveal(signal)
  setupBackToTop(signal)
  setupProgress(signal)
  setupToc(signal)
  setupCodeBlocks(signal)
  setupMermaid(signal)
  setupImageLoading(signal)
  setupImageZoom(signal)
  setupSearch(signal)
  setupHeadingAnchors()
}

// astro:page-load fires on first load AND after every ClientRouter soft
// navigation, so init() must be idempotent per document.
let pageLoadFired = false
document.addEventListener('astro:page-load', () => {
  pageLoadFired = true
  init()
})
// Soft navigations only: abort page-scoped work before the DOM swap and tag
// the incoming document for settleSoftNavigationReveals.
document.addEventListener('astro:before-swap', (event) => {
  controller?.abort()
  document.documentElement.classList.remove('medium-zoom--opened')
  event.newDocument.documentElement.setAttribute('data-soft-navigation', '')
})
// Fallback for forks that removed <ClientRouter />: the timeout lets a
// same-tick astro:page-load claim the first run, so first load inits once.
const fallbackInit = () =>
  setTimeout(() => {
    if (!pageLoadFired) init()
  }, 0)
if (document.readyState !== 'loading') fallbackInit()
else document.addEventListener('DOMContentLoaded', fallbackInit, { once: true })

// Photo tool of the creator studio: place and zoom a photo in a frame before it is sent. Answers the cut picture, null when cancelled, the file itself when it cannot be read.
export type PhotoKind = 'avatar' | 'banner' | 'look'
type Shape = { r: number, round?: boolean, safe?: boolean, name?: string }

export function photoTool(file: File, kind: PhotoKind, w: (text: string) => string): Promise<File | null> {
  return new Promise((resolve) => {
    const shapes: Shape[] = kind === 'avatar' ? [{ r: 1, round: true }] : kind === 'banner' ? [{ r: 3, safe: true }] : [{ r: 3 / 4, name: w('Portrait') }, { r: 1, name: w('Carré') }, { r: 0, name: w('Format d\'origine') }]
    const longest = kind === 'avatar' ? 800 : kind === 'banner' ? 2400 : 1600
    const address = URL.createObjectURL(file)
    const img = new Image()
    img.onerror = () => { URL.revokeObjectURL(address); resolve(file) }
    img.onload = () => {
      const nw = img.naturalWidth, nh = img.naturalHeight
      let shape = shapes[0]!, width = 0, height = 0, s = 1, min = 1, x = 0, y = 0, ratio = 1
      const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const node = document.createElement(tag); if (cls) { node.className = cls } if (text) { node.textContent = text } return node }
      const veil = make('div', 'sf-photo-tool'), card = make('div', 'sf-photo-tool-card'), stage = make('div', 'sf-photo-tool-stage'), bar = make('div', 'sf-photo-tool-bar'), ends = make('div', 'sf-photo-tool-bar is-ends')
      veil.setAttribute('role', 'dialog'); veil.setAttribute('aria-modal', 'true'); veil.setAttribute('aria-label', w('Ajuster la photo'))
      card.appendChild(make('h2', '', w('Ajuster la photo')))
      card.appendChild(make('p', '', w('Faites glisser la photo pour la placer, zoomez avec le curseur.') + (shape.safe ? ' ' + w('Sur téléphone, seul ce qui est entre les pointillés reste visible.') : '')))
      const range = make('input'); range.type = 'range'; range.min = '1'; range.max = '4'; range.step = '0.01'; range.value = '1'; range.setAttribute('aria-label', w('Zoom'))
      const cancel = make('button', 'sf-btn is-outline', w('Annuler')), use = make('button', 'sf-btn', w('Utiliser cette photo')); cancel.type = 'button'; use.type = 'button'
      img.alt = ''; img.draggable = false; stage.appendChild(img)
      const apply = () => {
        x = Math.min(0, Math.max(width - nw * s, x)); y = Math.min(0, Math.max(height - nh * s, y))
        img.style.transform = `translate(${x}px,${y}px) scale(${s})`
      }
      const zoom = (next: number, cx: number, cy: number) => {
        next = Math.min(min * 4, Math.max(min, next))
        x = cx - (cx - x) * next / s; y = cy - (cy - y) * next / s; s = next; range.value = String(s / min); apply()
      }
      const lay = () => {
        ratio = shape.r || nw / nh
        width = Math.min(640, window.innerWidth - 68); height = width / ratio
        const most = Math.max(160, window.innerHeight * 0.55)
        if (height > most) { height = most; width = height * ratio }
        stage.style.width = width + 'px'; stage.style.height = height + 'px'
        stage.className = 'sf-photo-tool-stage' + (shape.round ? ' is-round' : '') + (shape.safe ? ' is-safe' : '')
        min = Math.max(width / nw, height / nh); s = min; x = (width - nw * s) / 2; y = (height - nh * s) / 2; range.value = '1'; apply()
      }
      if (shapes.length > 1) {
        const choice = make('div', 'sf-photo-tool-bar is-shapes')
        shapes.forEach((one, index) => {
          const button = make('button', index === 0 ? 'is-on' : '', one.name || ''); button.type = 'button'
          button.addEventListener('click', () => { shape = one; Array.from(choice.children).forEach(b => b.classList.toggle('is-on', b === button)); lay() })
          choice.appendChild(button)
        })
        card.appendChild(choice)
      }
      bar.appendChild(make('span', '', w('Zoom'))); bar.appendChild(range); ends.appendChild(cancel); ends.appendChild(use)
      card.appendChild(stage); card.appendChild(bar); card.appendChild(ends); veil.appendChild(card); document.body.appendChild(veil)
      // one finger moves, two fingers zoom
      const fingers = new Map<number, { x: number, y: number }>()
      let gap = 0
      const spot = (e: MouseEvent) => { const box = stage.getBoundingClientRect(); return { x: e.clientX - box.left, y: e.clientY - box.top } }
      const far = () => { const [a, b] = [...fingers.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0 }
      stage.addEventListener('pointerdown', (e) => { e.preventDefault(); try { stage.setPointerCapture(e.pointerId) } catch { /* not capturable */ } fingers.set(e.pointerId, spot(e)); gap = fingers.size === 2 ? far() : 0 })
      stage.addEventListener('pointermove', (e) => {
        const was = fingers.get(e.pointerId)
        if (!was) { return }
        const now = spot(e); fingers.set(e.pointerId, now)
        if (fingers.size === 2) {
          const [a, b] = [...fingers.values()], next = far()
          if (gap > 0 && next > 0) { zoom(s * next / gap, (a!.x + b!.x) / 2, (a!.y + b!.y) / 2) }
          gap = next
        } else { x += now.x - was.x; y += now.y - was.y; apply() }
      })
      const lift = (e: PointerEvent) => { fingers.delete(e.pointerId); gap = 0 }
      stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift)
      stage.addEventListener('wheel', (e) => { e.preventDefault(); const at = spot(e); zoom(s * (e.deltaY < 0 ? 1.08 : 1 / 1.08), at.x, at.y) }, { passive: false })
      range.addEventListener('input', () => zoom(min * parseFloat(range.value), width / 2, height / 2))
      const close = (answer: File | null) => { document.removeEventListener('keydown', keys, true); window.removeEventListener('resize', lay); veil.remove(); URL.revokeObjectURL(address); resolve(answer) }
      const steps: Record<string, [number, number]> = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }
      function keys(e: KeyboardEvent) {
        if (e.key === 'Escape') { e.stopPropagation(); close(null); return }
        const step = steps[e.key]
        if (step && e.target !== range) { e.preventDefault(); x += step[0]; y += step[1]; apply() }
      }
      document.addEventListener('keydown', keys, true); window.addEventListener('resize', lay)
      cancel.addEventListener('click', () => close(null))
      use.addEventListener('click', () => {
        const sw = width / s, sh = height / s
        const ow = Math.round(Math.min(sw, ratio >= 1 ? longest : longest * ratio)), oh = Math.round(ow / ratio)
        const canvas = document.createElement('canvas'); canvas.width = ow; canvas.height = oh
        const pen = canvas.getContext('2d')
        if (!pen) { close(file); return }
        pen.fillStyle = '#fff'; pen.fillRect(0, 0, ow, oh); pen.drawImage(img, -x / s, -y / s, sw, sh, 0, 0, ow, oh)
        use.disabled = true
        canvas.toBlob(cut => close(cut ? new File([cut], (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' }) : file), 'image/jpeg', 0.9)
      })
      lay(); use.focus()
    }
    img.src = address
  })
}

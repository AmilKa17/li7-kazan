;(() => {
  // Read only room IDs issued by this deployment or the original LI7 demo.
  // Never navigate to an address from a camera frame.
  function roomId(raw, base, count) {
    try {
      const url = new URL(raw)
      const here = new URL(base)
      const path = u => u.pathname.replace(/(?:index|DEMO)\.html$/, '')
      const demo = url.origin === 'https://nash-licey-kzn7-files.cometsheep128.chatgpt.site' && path(url) === '/li7/'
      if (!/^https?:$/.test(url.protocol) || url.username || url.password) return 0
      if (!demo && (url.origin !== here.origin || path(url) !== path(here))) return 0
      const ids = url.searchParams.getAll('room')
      if (ids.length !== 1 || !/^[1-9]\d*$/.test(ids[0])) return 0
      return +ids[0] <= count ? +ids[0] : 0
    } catch { return 0 }
  }
  if (typeof document === 'undefined') { module.exports = roomId; return }

  const glyph = '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3M3 16v3q0 2 2 2h3m8 0h3q2 0 2-2v-3M7 7h3v3H7zm7 0h3v3h-3zM7 14h3v3H7zm7 0h1v3h2m0-3h.1"/></svg>'
  window.scanRoomButton = () => user && role < 2
    ? '<button type="button" class="scan-room">'+glyph+'Сканировать QR-код</button>' : ''

  // Local files cannot reliably start a worker. Load the same decoder on demand.
  let library
  function localDecoder() {
    if (window.jsQR) return Promise.resolve(window.jsQR)
    return library ??= new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'assets/jsQR.js'
      script.onload = () => resolve(window.jsQR)
      script.onerror = () => { library = null; reject(Error('jsQR')) }
      document.head.append(script)
    })
  }
  function applyRoom(form, id) {
    if (!form) {
      selectedBuilding = 0
      create('', id)
    } else {
      const fields = form.elements
      fields.building.value = '0'
      fields.building.dispatchEvent(new Event('input', {bubbles:true}))
      fields.room.value = String(id)
      fields.room.dispatchEvent(new Event('input', {bubbles:true}))
    }
    const button = document.querySelector('#create .scan-room')
    const label = button.lastChild
    button.setAttribute('aria-live','polite')
    label.textContent = rooms[id-1][0]+' · '+roomFloor(id)+' этаж'
    clearTimeout(button.resetLabel)
    const reset = () => { label.textContent = 'Сканировать QR-код' }
    button.resetLabel = setTimeout(reset, 2800)
    button.form.addEventListener('input', reset, {once:true})
  }

  document.addEventListener('click', event => {
    const source = event.target.closest('.scan-room')
    if (!source || !user || role >= 2 || document.querySelector('#room-reader')) return
    const form = source.closest('#create')
    const reader = document.createElement('dialog')
    reader.id = 'room-reader'
    reader.setAttribute('aria-labelledby','reader-title')
    reader.innerHTML = '<div class="reader-head"><h2 id="reader-title">QR-код помещения</h2><button type="button" aria-label="Закрыть сканер">'+icon('close',20)+'</button></div>'+
      '<div class="finder"><video autoplay muted playsinline aria-label="Изображение с камеры"></video></div>'+
      '<p role="status">Подключаем камеру…</p>'+
      '<button class="retry" type="button" hidden>Включить камеру</button>'+
      '<button type="button" class="pick-code">'+icon('album',20)+'Выбрать фото с QR-кодом</button>'+
      '<input type="file" accept="image/*" hidden>'
    document.body.append(reader)
    const find = sel => reader.querySelector(sel)
    const video = find('video'), file = find('input'), retry = find('.retry')
    const say = msg => { find('p').textContent = msg }
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d',{willReadFrequently:true})
    let stream, timer, worker, generation = 0
    const current = n => reader.open && n === generation
    const stop = s => s?.getTracks().forEach(t => t.stop())
    function pause() {
      generation++
      clearTimeout(timer)
      worker?.terminate()
      worker = null
      stop(stream)
      stream = null
      video.srcObject = null
      find('.finder').hidden = true
      retry.hidden = false
    }
    const events = new AbortController()
    const options = {signal:events.signal}
    function close() {
      if (!reader.isConnected) return
      events.abort()
      pause()
      reader.close()
      reader.remove()
    }
    window.addEventListener('pagehide', close, options)
    modal.addEventListener('close', close, options)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && retry.hidden) {
        pause()
        say('Камера приостановлена')
      }
    }, options)
    reader.oncancel = reader.onclose = close
    find('.reader-head button').onclick = close
    reader.onclick = e => {
      if (e.target !== reader) return
      const r = reader.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
    }
    const hint = 'Поместите QR-код лицея в рамку'
    function result(value) {
      const id = roomId(value, location.href, rooms.length)
      if (!id) {
        say('Это не QR-код помещения ЛИ7. Проверьте код.')
        return false
      }
      close()
      if (user && role < 2 && source.isConnected && modal.open) applyRoom(form,id)
      return true
    }
    async function read(image, w, h, live) {
      const side = Math.min(w,h)
      const width = live ? side : w, height = live ? side : h
      const scale = Math.min(1,(live ? 560 : 1600)/Math.max(width,height))
      canvas.width = Math.max(1,Math.round(width*scale))
      canvas.height = Math.max(1,Math.round(height*scale))
      ctx.drawImage(image,(w-width)/2,(h-height)/2,width,height,0,0,canvas.width,canvas.height)
      const pixels = ctx.getImageData(0,0,canvas.width,canvas.height)
      if (worker) {
        const decoder = worker
        const value = await new Promise(resolve => {
          decoder.onmessage = e => resolve(e.data)
          decoder.onerror = () => { decoder.terminate(); worker = null; resolve(null) }
          decoder.postMessage(pixels)
        })
        if (value !== null) return value
      }
      const decode = await localDecoder()
      return decode(pixels.data,pixels.width,pixels.height)?.data || ''
    }
    function startDecoder() {
      if (location.protocol !== 'file:' && window.Worker) {
        try { worker = new Worker('assets/qr-worker.js') } catch {}
      }
    }
    async function frame(n) {
      if (!current(n)) return
      if (video.readyState >= 2 && video.videoWidth) {
        try {
          const value = await read(video,video.videoWidth,video.videoHeight,true)
          if (!current(n) || (value && result(value))) return
        } catch {
          if (current(n)) { pause(); say('Не удалось прочитать кадр. Выберите фото с кодом.') }
          return
        }
      }
      timer = setTimeout(() => frame(n),150)
    }
    async function camera() {
      pause()
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        retry.hidden = true
        say('Для камеры нужен HTTPS или localhost. Можно выбрать фото с QR-кодом.')
        return
      }
      const n = generation
      retry.hidden = true
      say('Разрешите доступ к камере')
      try {
        const s = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false})
        if (!current(n)) return stop(s)
        stream = s
        s.getVideoTracks()[0].onended = () => {
          if (current(n)) { pause(); say('Камера отключена') }
        }
        video.muted = true
        video.srcObject = s
        find('.finder').hidden = false
        await video.play()
        if (!current(n)) return
        say(hint)
        startDecoder()
        frame(n)
      } catch (e) {
        if (!current(n)) return
        pause()
        say(e.name === 'NotAllowedError' ? 'Разрешите камеру в настройках сайта или выберите фото с кодом.' : 'Камера недоступна. Выберите фото с QR-кодом.')
      }
    }
    retry.onclick = camera
    find('.pick-code').onclick = () => file.click()
    file.onchange = async () => {
      const photo = file.files[0]
      if (!photo) return
      file.value = ''
      pause()
      if (photo.size > 15*1024*1024) return say('Выберите изображение до 15 МБ.')
      const n = generation, image = new Image()
      const url = URL.createObjectURL(photo)
      say('Читаем код…')
      try {
        image.src = url
        await image.decode()
        if (!current(n)) return
        startDecoder()
        const value = await read(image,image.naturalWidth,image.naturalHeight,false)
        if (!current(n)) return
        if (value) result(value)
        else say('QR-код не найден. Выберите более чёткий снимок.')
      } catch { if (current(n)) say('Не удалось прочитать фото. Попробуйте другое.') }
      finally { URL.revokeObjectURL(url) }
    }
    reader.showModal()
    camera()
  })
})()

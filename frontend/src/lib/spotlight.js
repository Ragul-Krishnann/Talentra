// This preview never sends files or messages to a server.
export function localProjects(action = 'getAll', value) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('talentra-spotlight-preview', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('projects', { keyPath: 'id' })
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const transaction = db.transaction('projects', action === 'getAll' ? 'readonly' : 'readwrite')
      const store = transaction.objectStore('projects')
      const request = action === 'getAll' ? store.getAll() : store[action](value)
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error)
      db.close()
    }
  })
}

export function validateClip(file) {
  if (!file.type.startsWith('video/') || file.size > 50 * 1024 * 1024)
    throw Error('Choose a video under 50 MB.')
  return new Promise((resolve, reject) => {
    const player = document.createElement('video')
    const url = URL.createObjectURL(file)
    player.preload = 'metadata'
    player.onloadedmetadata = player.onerror = () => {
      URL.revokeObjectURL(url)
      if (player.duration > 0 && player.duration <= 180) resolve()
      else reject(Error('Choose a playable clip up to three minutes long.'))
    }
    player.src = url
  })
}

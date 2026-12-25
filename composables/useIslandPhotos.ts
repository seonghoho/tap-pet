import { shallowRef } from 'vue'

// The photographs kept in this browser. They are too big for the save itself, so they have a
// place of their own and do not travel with a backup code.
export type IslandPhoto = { id: number, on: string, blob: Blob }
export type ShownPhoto = IslandPhoto & { url: string }

export const MOST_PHOTOS = 30
const DATABASE = 'tab-pet-photos'
const STORE = 'photos'

const photos = shallowRef<ShownPhoto[]>([])
let loading: Promise<void> | null = null

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

// Settles once the change is really written down.
async function use<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode)
      const request = work(transaction.objectStore(STORE))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onerror = transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    database.close()
  }
}

export function useIslandPhotos() {
  // Newest first. A browser that keeps nothing simply has none.
  function load(): Promise<void> {
    return loading ??= use<IslandPhoto[]>('readonly', (store) => store.getAll()).then((kept) => {
      photos.value = kept.reverse().map(show)
    }).catch(() => {
      loading = null
    })
  }

  // Says what became of it: a full album never drops an old photograph by itself.
  async function keep(blob: Blob, on: string): Promise<'kept' | 'full' | 'failed'> {
    await load()
    try {
      if (await use('readonly', (store) => store.count()) >= MOST_PHOTOS) return 'full'
      const id = Number(await use('readwrite', (store) => store.add({ on, blob })))
      photos.value = [show({ id, on, blob }), ...photos.value]

      return 'kept'
    } catch {
      return 'failed'
    }
  }

  async function remove(id: number): Promise<boolean> {
    try {
      await use('readwrite', (store) => store.delete(id))
    } catch {
      return false
    }
    forget(photos.value.filter((photo) => photo.id === id))
    photos.value = photos.value.filter((photo) => photo.id !== id)

    return true
  }

  async function removeAll(): Promise<void> {
    forget(photos.value)
    photos.value = []
    await use('readwrite', (store) => store.clear()).catch(() => {})
  }

  return { photos, load, keep, remove, removeAll }
}

function show(photo: IslandPhoto): ShownPhoto {
  return { ...photo, url: URL.createObjectURL(photo.blob) }
}

function forget(gone: readonly ShownPhoto[]): void {
  for (const { url } of gone) URL.revokeObjectURL(url)
}

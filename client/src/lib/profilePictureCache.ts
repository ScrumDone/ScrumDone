import { apiGetBlob } from '../api/client'

const STORAGE_KEY = 'scrumdone.profile-picture.cache'
const MAX_ENTRIES = 24

type CacheRecord = {
    key: string
    dataUrl: string
    savedAt: number
}

const memory = new Map<string, string>()
const inflight = new Map<string, Promise<string | null>>()
const listeners = new Set<() => void>()
let version = 0

function emit() {
    version += 1
    listeners.forEach((listener) => listener())
}

function splitApiPath(src: string) {
    const queryIndex = src.indexOf('?')
    if (queryIndex < 0) return { path: src, params: undefined }
    return {
        path: src.slice(0, queryIndex),
        params: Object.fromEntries(new URLSearchParams(src.slice(queryIndex + 1))),
    }
}

function readStorage(): CacheRecord[] {
    try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (!raw) return []
        const parsed = JSON.parse(raw) as { entries?: CacheRecord[] }
        return Array.isArray(parsed.entries) ? parsed.entries : []
    } catch {
        return []
    }
}

function writeStorage(entries: CacheRecord[]) {
    const next = [...entries]
    while (next.length > 0) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({ entries: next }))
            return
        } catch {
            // Quota localStorage — wyrzucamy najstarsze zdjęcie i próbujemy jeszcze raz.
            next.shift()
        }
    }
    localStorage.removeItem(STORAGE_KEY)
}

function persistDataUrl(key: string, dataUrl: string) {
    const entries = readStorage().filter((entry) => entry.key !== key)
    entries.push({ key, dataUrl, savedAt: Date.now() })
    entries.sort((a, b) => a.savedAt - b.savedAt)
    while (entries.length > MAX_ENTRIES) entries.shift()
    writeStorage(entries)
}

async function blobToDataUrl(blob: Blob): Promise<string> {
    const bytes = new Uint8Array(await blob.arrayBuffer())
    const chunkSize = 0x8000
    let binary = ''
    for (let index = 0; index < bytes.length; index += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize))
    }
    return `data:${blob.type || 'application/octet-stream'};base64,${btoa(binary)}`
}

function rememberObjectUrl(key: string, objectUrl: string) {
    const previous = memory.get(key)
    if (previous?.startsWith('blob:') && previous !== objectUrl) {
        URL.revokeObjectURL(previous)
    }
    memory.set(key, objectUrl)
    emit()
}

export function subscribeProfilePictureCache(onStoreChange: () => void) {
    listeners.add(onStoreChange)
    return () => {
        listeners.delete(onStoreChange)
    }
}

export function getProfilePictureCacheVersion() {
    return version
}

/** Synchroniczny odczyt: pamięć sesji, potem localStorage — bez czekania na sieć. */
export function peekProfilePictureSrc(key: string): string | null {
    const cached = memory.get(key)
    if (cached) return cached

    const stored = readStorage().find((entry) => entry.key === key)
    if (!stored) return null

    memory.set(key, stored.dataUrl)
    return stored.dataUrl
}

export async function ensureProfilePictureSrc(imageSrc: string): Promise<string | null> {
    const cached = peekProfilePictureSrc(imageSrc)
    if (cached) return cached

    const pending = inflight.get(imageSrc)
    if (pending) return pending

    const request = loadProfilePicture(imageSrc)
    inflight.set(imageSrc, request)
    try {
        return await request
    } finally {
        inflight.delete(imageSrc)
    }
}

async function loadProfilePicture(imageSrc: string): Promise<string | null> {
    try {
        const { path, params } = splitApiPath(imageSrc)
        const { blob } = await apiGetBlob(path, params)
        const objectUrl = URL.createObjectURL(blob)
        rememberObjectUrl(imageSrc, objectUrl)
        persistDataUrl(imageSrc, await blobToDataUrl(blob))
        return objectUrl
    } catch {
        return null
    }
}

/** Po uploadzie pokazujemy wybrane zdjęcie od razu, zanim wróci GET z serwera. */
export function primeProfilePictureCache(imageSrc: string, blob: Blob) {
    const objectUrl = URL.createObjectURL(blob)
    rememberObjectUrl(imageSrc, objectUrl)
    void blobToDataUrl(blob)
        .then((dataUrl) => persistDataUrl(imageSrc, dataUrl))
        .catch(() => {
            // Object URL i tak zostaje w pamięci na czas sesji.
        })
}

export function clearProfilePictureCache() {
    for (const src of memory.values()) {
        if (src.startsWith('blob:')) URL.revokeObjectURL(src)
    }
    memory.clear()
    inflight.clear()
    localStorage.removeItem(STORAGE_KEY)
    emit()
}

/** Tylko testy: pamięć znika jak po odświeżeniu, localStorage zostaje. */
export function resetProfilePictureMemoryCache() {
    memory.clear()
}

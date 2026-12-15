import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'scrumdone.mock-profile-avatar';
const CHANGE_EVENT = 'scrumdone-mock-avatar-change';

type AvatarMap = Record<string, string>;

function readMap(): AvatarMap {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw) as unknown;
        if (!parsed || typeof parsed !== 'object') return {};
        return parsed as AvatarMap;
    } catch {
        return {};
    }
}

function writeMap(map: AvatarMap) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function getMockProfileAvatar(userId: string | null): string | null {
    if (!userId) return null;
    const url = readMap()[userId];
    return url || null;
}

export function setMockProfileAvatar(userId: string, dataUrl: string) {
    const map = readMap();
    map[userId] = dataUrl;
    writeMap(map);
}

export function clearMockProfileAvatar(userId: string) {
    const map = readMap();
    delete map[userId];
    writeMap(map);
}

function subscribe(onStoreChange: () => void) {
    window.addEventListener(CHANGE_EVENT, onStoreChange);
    window.addEventListener('storage', onStoreChange);

    return () => {
        window.removeEventListener(CHANGE_EVENT, onStoreChange);
        window.removeEventListener('storage', onStoreChange);
    };
}

export function useMockProfileAvatar(userId: string | null) {
    return useSyncExternalStore(
        subscribe,
        () => getMockProfileAvatar(userId),
        () => null,
    );
}

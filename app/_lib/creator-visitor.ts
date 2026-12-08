const VISITOR_ID_STORAGE_KEY = 'yepper-creator-visitor-id';

export function getCreatorVisitorId(): string {
  try {
    const existing = window.localStorage.getItem(VISITOR_ID_STORAGE_KEY);
    if (existing) return existing;

    const visitorId = window.crypto.randomUUID();
    window.localStorage.setItem(VISITOR_ID_STORAGE_KEY, visitorId);
    return visitorId;
  } catch {
    return window.crypto.randomUUID();
  }
}

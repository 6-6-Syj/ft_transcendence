import { AsyncLocalStorage } from 'async_hooks';

export const requestStorage = new AsyncLocalStorage<{ requestId: string }>();

export function getRequestId(): string {
  return requestStorage.getStore()?.requestId || 'no-id';
}

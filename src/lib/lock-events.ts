// The app lock (components/app-lock.tsx) and the code that fetches data talk through two window events. A fetch that
// gets 423 (the server's unlock ended) calls relock(): the lock screen comes up, and the promise settles once the
// person has unlocked again, so the fetch can simply be tried again.

export const LOCKED = 'orby:locked'
export const UNLOCKED = 'orby:unlocked'

export function relock(): Promise<void> {
  return new Promise(resolve => {
    window.addEventListener(UNLOCKED, () => resolve(), { once: true })
    window.dispatchEvent(new Event(LOCKED))
  })
}

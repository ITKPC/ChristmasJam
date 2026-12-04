import { useEffect, useState } from 'react'

// December 12, 2026, 6 PM in Kamloops, BC (UTC-07:00).
export const PARTY_START = Date.parse('2026-12-12T18:00:00-07:00')
const NEXT_DAY = Date.parse('2026-12-13T00:00:00-07:00')

export function countdownParts(now: number) {
  const seconds = Math.max(0, Math.ceil((PARTY_START - now) / 1000))
  return [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
}

export function EventCountdown() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const timer = window.setInterval(tick, 1000)
    window.addEventListener('focus', tick)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', tick) }
  }, [])
  if (now >= NEXT_DAY) return <p className="event-countdown-finale">Thanks for getting Frosted!</p>
  if (now >= PARTY_START) return <p className="event-countdown-finale">Let the Frosty Jam begin!</p>
  const labels = ['Days', 'Hours', 'Minutes', 'Seconds']
  const parts = countdownParts(now)
  return <section className="event-countdown" aria-label="Countdown to December 12 at 6 PM, Kamloops time">
    <p className="kicker">The countdown is on</p>
    <div className="event-countdown-grid" role="timer" aria-live="off">
      {parts.map((part, i) => <div className="event-countdown-tile" key={labels[i]}><b>{String(part).padStart(2, '0')}</b><span>{labels[i]}</span></div>)}
    </div>
    <p className="event-countdown-caption">{parts[0] === 0 ? "Tonight's the night!" : parts[0] === 1 ? "We're almost there!" : 'Get ready to get Frosted!'}</p>
  </section>
}

export function SafeRideMessage({ compact = false }: { compact?: boolean }) {
  return <section className={compact ? 'event-safe-ride event-safe-ride-compact' : 'event-safe-ride'} aria-label="Jammy's safe ride home message">
    <div className="safe-ride-art">
      <img src="/Frosty%20Character.png" alt="Jammy, our frosty karaoke mascot" loading="lazy" />
    </div>
    <div className="safe-ride-copy">
      <p className="kicker">A special message from Jammy</p>
      <p className="safe-ride-lead">All I want for Christmas is everyone...</p>
      <h3>HOME SAFELY.</h3>
      <p className="safe-ride-warning">Don't drink &amp; drive.</p>
      <p>Plan a sober ride home before the festivities begin.</p>
      <p className="safe-ride-signature">— Jammy, Nancy &amp; Rick</p>
    </div>
  </section>
}

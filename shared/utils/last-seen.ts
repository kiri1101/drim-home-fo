const MINUTE = 60
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const WEEK = 7 * DAY

const UNITS = [
  { seconds: WEEK, one: 'semaine', many: 'semaines' },
  { seconds: DAY, one: 'jour', many: 'jours' },
  { seconds: HOUR, one: 'heure', many: 'heures' },
  { seconds: MINUTE, one: 'minute', many: 'minutes' },
]

export function lastSeenLabel(at: string | null, now: Date): string {
  const seconds = (now.getTime() - Date.parse(at ?? '')) / 1000
  if (Number.isNaN(seconds)) {
    return 'Jamais utilisée'
  }
  const unit = UNITS.find(candidate => seconds >= candidate.seconds)
  if (unit === undefined) {
    return 'À l’instant'
  }
  const count = Math.floor(seconds / unit.seconds)
  return `Il y a ${count} ${count > 1 ? unit.many : unit.one}`
}

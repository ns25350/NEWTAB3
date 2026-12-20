// Local wall time throughout. No UTC conversion for school days or class hours.
export const TIMES = {
  50: [['08:40','09:30'], ['09:40','10:30'], ['10:40','11:30'], ['11:40','12:30'],
       ['13:15','14:05'], ['14:15','15:05'], ['15:15','16:05']],
  45: [['08:40','09:25'], ['09:35','10:20'], ['10:30','11:15'], ['11:25','12:10'],
       ['12:55','13:40'], ['13:50','14:35'], ['14:45','15:30']]
}
const grade = start => Array.from({ length: 10 }, (_, i) => String(start + i))
export const CLASSES = [
  ...grade(101), '201','202','203','204','205/6文','205理','206理','207','208','209','210', ...grade(301)
]
export const SETTINGS = 'newtab.clock.settings'
export const CACHE = 'newtab.timetable.cache'
export const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']
export const two = n => String(n).padStart(2, '0')
export const hhmm = date => two(date.getHours()) + ':' + two(date.getMinutes())

export function validTimes(times) {
  const valid = value => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
  return Array.isArray(times) && times.length === 7 && times.every((slot, i) =>
    Array.isArray(slot) && slot.length === 2 && slot.every(valid) &&
    slot[0] < slot[1] && (!i || times[i-1][1] <= slot[0]))
}

export function read(key) {
  try { return JSON.parse(localStorage.getItem(key)) }
  catch { return null }
}

export function save(key, value) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch { return false }
}

// Read only the timetable from earlier releases. Never overwrite their saved state.
export function preferences(get = read) {
  const old = ['newtab.original.v4', 'homeGridStateV3', 'homeGridStateV2', 'pixelHomeStateV1']
  const t = get(SETTINGS) ?? old.map(key => get(key)?.timetable).find(Boolean) ?? {}
  const customTimes = validTimes(t.customTimes) ? t.customTimes : null
  const preset = String(t.preset ?? t.lessonPreset)
  return {
    className: CLASSES.includes(String(t.className)) ? String(t.className) : '101',
    preset: preset === '45' || (preset === 'custom' && customTimes) ? preset : '50',
    customTimes,
    seconds: t.seconds !== false
  }
}

export function dateAt(now, offset) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12)
}

export function currentPeriod(times, now) {
  const time = hhmm(now)
  return times.findIndex(([start, end]) => start <= time && time < end)
}

export function lessonKey(day, className) {
  return `newtab.lessons.${className}.${day}`
}

export function subjects(source) {
  return Array.from({ length: 7 }, (_, i) =>
    typeof source?.[i] === 'string' ? source[i].trim().slice(0, 80) : '')
}

export function remoteSubjects(data, day, className) {
  const row = data?.schedules?.[WEEKDAYS[day] + '曜']?.[className.replaceAll('/', '_')]
  return subjects(row)
}

const assert = require('node:assert/strict')
const test = require('node:test')
const {
  SETTINGS, TIMES, currentPeriod, dateAt, hhmm, lessonKey, preferences,
  remoteSubjects, subjects, validTimes
} = require('../core.js')

test('24-hour clock pads midnight and minutes', () => {
  assert.equal(hhmm(new Date(2026, 0, 1, 0, 5)), '00:05')
  assert.equal(hhmm(new Date(2026, 0, 1, 23, 59)), '23:59')
})
test('calendar navigation across year and leap day uses local dates', () => {
  const jan = dateAt(new Date(2026, 11, 31, 23), 1)
  assert.equal(jan.getFullYear(), 2027)
  assert.equal(jan.getMonth(), 0)
  assert.equal(jan.getDate(), 1)
  assert.equal(dateAt(new Date(2024, 2, 1), -1).getDate(), 29)
})
test('every lesson includes its start and excludes its end', () => {
  for (const times of Object.values(TIMES)) {
    assert(validTimes(times))
    const at = str => currentPeriod(times, new Date('2026-09-07T' + str))
    assert.equal(at('00:00'), -1)
    for (const [i, [start, end]] of times.entries()) {
      assert.equal(at(start), i)
      assert.equal(at(end), -1)
    }
    assert.equal(at('23:59'), -1)
  }
})
test('a bad lesson time or overlap cannot replace a preset', () => {
  for (const value of ['08:39', '09:29', '24:00', null, '09:60']) {
    const times = structuredClone(TIMES[50])
    times[1][0] = value
    assert(!validTimes(times))
    assert.equal(preferences(() => ({ preset:'custom', customTimes:times })).preset, '50')
  }
  assert(!validTimes([]))
})
test('previous class, slash names, presets and valid custom hours migrate', () => {
  for (const key of ['newtab.original.v4', 'homeGridStateV3', 'homeGridStateV2', 'pixelHomeStateV1']) {
    const legacy = { timetable: { className: '205/6文', lessonPreset: '45' } }
    const result = preferences(k => k === key ? legacy : null)
    assert.equal(result.className, '205/6文')
    assert.equal(result.preset, '45')
  }
  const custom = { preset: 'custom', customTimes: TIMES[45] }
  assert.equal(preferences(k => k === SETTINGS ? custom : null).preset, 'custom')
})
test('current preferences take priority and invalid classes fall back', () => {
  const prefs = preferences(k => k === SETTINGS
    ? { seconds:false, className:'unknown' }
    : { timetable:{className:301} })
  assert.equal(prefs.className, '101')
  assert.equal(prefs.seconds, false)
})
test('Firebase keys, numeric objects and missing classes yield seven safe labels', () => {
  const data = { schedules:{ 月曜:{ '205_6文': {0:' 数学 ', 1:123, 6:'英語'} } } }
  assert.deepEqual(remoteSubjects(data, 1, '205/6文'), ['数学','','','','','','英語'])
  assert.deepEqual(remoteSubjects(data, 0, '205/6文'), Array(7).fill(''))
  assert.deepEqual(remoteSubjects(null, 0, '101'), Array(7).fill(''))
  assert.equal(subjects(['語'.repeat(90)])[0].length, 80)
})
test('local edits are scoped to class and weekday', () => {
  assert.notEqual(lessonKey(1,'101'), lessonKey(1,'102'))
  assert.notEqual(lessonKey(1,'101'), lessonKey(2,'101'))
})

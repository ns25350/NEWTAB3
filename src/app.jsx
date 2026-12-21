import { createRoot } from 'react-dom/client'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  ArrowLeft01Icon, ArrowRight01Icon, Clock01Icon, Edit02Icon,
  EllipsisIcon, RefreshIcon, Settings02Icon
} from '@hugeicons/core-free-icons'
import {
  GlassMenu, GlassMenuTrigger, GlassMenuContent, GlassMenuItem,
  GlassMenuCheckboxItem, GlassMenuSeparator
} from '@/components/liquid-glass/glass-menu'
import { GlassButtonGroup, GlassButtonGroupItem } from '@/components/liquid-glass/glass-button-group'
import { GlassLayer } from '@/components/liquid-glass/glass-layer'
import {
  GlassDialog, GlassDialogContent, GlassDialogTitle, GlassDialogDescription,
  GlassDialogFooter, GlassDialogClose
} from '@/components/liquid-glass/glass-dialog'
import {
  CACHE, CLASSES, SETTINGS, TIMES, WEEKDAYS, currentPeriod, dateAt, hhmm,
  lessonKey, preferences, read, remoteSubjects, save, subjects, two
} from '../core.js'

const TIMETABLE_URL = 'https://johou7-275be-default-rtdb.firebaseio.com/timetable.json'
const HALF_HOUR = 30 * 60 * 1000

function useTimetable() {
  const [cached, setCached] = useState(() => read(CACHE))
  const [status, setStatus] = useState('ready')
  const busy = useRef(false)
  const refresh = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    setStatus('loading')
    try {
      const response = await fetch(TIMETABLE_URL, {
        cache: 'no-store', signal: AbortSignal.timeout(10000), referrerPolicy: 'no-referrer'
      })
      if (!response.ok) throw new Error()
      const data = await response.json()
      if (!data?.schedules || typeof data.schedules !== 'object') throw new Error()
      const value = { at: Date.now(), data }
      setCached(value)
      save(CACHE, value)
      setStatus('ready')
      return true
    } catch {
      setStatus('offline')
      return false
    } finally {
      busy.current = false
    }
  }, [])

  useEffect(() => {
    const fresh = cached?.data?.schedules && Date.now() - cached.at < HALF_HOUR
    if (!fresh) refresh()
    const timer = setInterval(refresh, HALF_HOUR)
    window.addEventListener('online', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', refresh)
    }
  }, [refresh])

  return { data: cached?.data, status, refresh }
}

function useClock(interval) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer
    function tick() {
      clearTimeout(timer)
      const time = new Date()
      setNow(time)
      if (!document.hidden) timer = setTimeout(tick, interval - time.getTime() % interval)
    }
    tick()
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [interval])
  return now
}

// The old glyph is only a visual layer. The clock always exposes the new time.
function Digit({ value }) {
  const previous = useRef(value)
  const glyph = useRef(null)
  useLayoutEffect(() => {
    const old = previous.current
    previous.current = value
    if (old === value || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    glyph.current.dataset.from = old
  }, [value])

  return (
    <span key={value} ref={glyph} className="digit" aria-hidden="true"
      onAnimationEnd={e => { if (e.animationName === 'resolve') delete e.currentTarget.dataset.from }}>
      <span>{value}</span>
    </span>
  )
}

function Clock({ seconds }) {
  const now = useClock(seconds ? 1000 : 60000)
  const s = now.getSeconds()
  const time = hhmm(now)
  const value = seconds ? time + ':' + two(s) : time
  return (
    <section className="clock" aria-label="現在時刻">
      <p className="date">
        {now.getMonth()+1}月{now.getDate()}日<span>{WEEKDAYS[now.getDay()]}曜日</span>
      </p>
      <time className="digits" dateTime={value} aria-label={value}>
        <Digit value={time[0]} /><Digit value={time[1]} />
        <span className="colon">:</span>
        <Digit value={time[3]} /><Digit value={time[4]} />
      </time>
      {seconds && <div className="seconds scale" aria-hidden="true">
        {Array.from({ length: 60 }, (_, i) =>
          <i key={i} className={i === s ? 'needle' : i < s ? 'past' : ''} />)}
      </div>}
    </section>
  )
}

const lessonOptics = { tintColor: '#aaa', saturation: 0, dispersion: 0, shadow: .62 }

// One glass marker behind the list. Only the glass stretches, never the type.
function useLessonLens(list, current) {
  const lens = useRef(null)
  const previous = useRef(-1)
  useLayoutEffect(() => {
    const glass = lens.current
    const rows = list.current.children
    const from = rows[previous.current]
    const to = rows[current]
    previous.current = current
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!to) {
      if (!from || reduce) return
      // Close towards the divider. A break has no active row.
      const exit = glass.animate([
        { visibility: 'visible', opacity: 1, transform: 'none' },
        { visibility: 'visible', opacity: 0, transform: 'translateY(50%) scale(.65, .06)' }
      ], { duration: 280, easing: 'cubic-bezier(.45,0,.6,1)' })
      return () => exit.cancel()
    }

    // Rows can wrap independently when the class, subjects or font size change.
    const place = () => {
      glass.style.top = to.offsetTop + 'px'
      glass.style.height = to.offsetHeight + 'px'
    }
    place()
    const observer = new ResizeObserver(place)
    for (const row of rows) observer.observe(row)

    let move
    if (!reduce) {
      const center = row => row.offsetTop + row.offsetHeight / 2
      const dy = from ? center(from) - center(to) : -to.offsetHeight / 2
      const stretch = from ? from.offsetHeight / to.offsetHeight : .08
      // The leading edge reaches the next row first, then the trailing edge catches up.
      move = glass.animate([
        { transform: `translateY(${dy}px) scale(${from ? 1 : .65}, ${stretch})`, opacity: from ? 1 : 0 },
        { transform: `translateY(${dy * .46}px) scale(.96, ${from ? 1.46 : .85})`, opacity: 1, offset: .34 },
        { transform: `translateY(${-Math.sign(dy) * 4}px) scale(1.012, 1.07)`, offset: .67 },
        { transform: 'translateY(0) scale(1, 1)' }
      ], { duration: 560, easing: 'cubic-bezier(.32,0,.2,1)' })
    }
    return () => {
      observer.disconnect()
      move?.cancel()
    }
  }, [list, current])
  return lens
}

function Timetable({ date, offset, changeDay, times, current, names, className }) {
  const label = ['今日', '明日'][offset] ??
    (offset === -1 ? '昨日' : `${date.getMonth()+1}/${date.getDate()} (${WEEKDAYS[date.getDay()]})`)
  const list = useRef(null)
  const lens = useLessonLens(list, current)
  const day = date.getTime()
  const content = JSON.stringify([className, times, names])
  const previous = useRef({ day, content, current })
  useLayoutEffect(() => {
    const last = previous.current
    previous.current = { day, content, current }
    const direction = Math.sign(day - last.day)
    const switching = direction !== 0 || content !== last.content
    if (!switching && current === last.current) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // Keep navigation responsive and replace any unfinished motion on rapid taps.
    const animations = []
    for (const [i, row] of Array.from(list.current.children).entries()) {
      if (!switching && i !== current && i !== last.current) continue
      animations.push(row.animate([
        { opacity: .22, filter: 'blur(7px)', transform: `translateX(${direction * 12}px) scale(.98)` },
        { opacity: 1, filter: 'blur(0)', transform: 'translateX(0) scale(1)' }
      ], {
        duration: switching ? 330 : 240,
        delay: switching ? i * 16 : 0,
        easing: 'cubic-bezier(.2,.75,.25,1)',
        fill: 'backwards'
      }))
    }
    return () => animations.forEach(animation => animation.cancel())
  }, [day, content, current])

  return (
    <section className="schedule" aria-labelledby="schedule-title">
      <header>
        <div className="schedule-heading">
          <h1 id="schedule-title">時間割</h1>
          <span className="class-name">{className}組</span>
        </div>
        <GlassButtonGroup className="days" aria-label="時間割の日付" size="lg" material="clear" tempo="quick">
          <GlassButtonGroupItem aria-label="前の日" className="px-0! focus-visible:ring-current!"
            onClick={() => changeDay(offset - 1)}>
            <HugeiconsIcon icon={ArrowLeft01Icon} />
          </GlassButtonGroupItem>
          <GlassButtonGroupItem className="day-label px-0! aria-disabled:opacity-100! focus-visible:ring-current!"
            aria-live="polite" aria-label={offset === 0 ? label : label + '、今日に戻る'}
            disabled={offset === 0} onClick={() => changeDay(0)}>
            {label}
          </GlassButtonGroupItem>
          <GlassButtonGroupItem aria-label="次の日" className="px-0! focus-visible:ring-current!"
            onClick={() => changeDay(offset + 1)}>
            <HugeiconsIcon icon={ArrowRight01Icon} />
          </GlassButtonGroupItem>
        </GlassButtonGroup>
      </header>
      <div className="lesson-track">
        <div ref={lens} className="lesson-lens" data-glass-host="" data-active={current >= 0} aria-hidden="true">
          <GlassLayer material="clear" swell={false} tint={.17} optics={lessonOptics}
            backdrop=".lesson-track" except="ol" />
        </div>
        <ol ref={list} className={names.some(Boolean) ? 'has-subjects' : ''}>
          {times.map(([start, end], i) => (
            <li key={i} aria-current={current === i ? 'time' : undefined}>
              <span className="period">{i + 1}<span>限</span></span>
              <span className="subject">{names[i]}</span>
              {current === i && <span className="live" aria-hidden="true"><i/><i/><i/><i/></span>}
              <span className="range"><time>{start}</time><span>–</span><time>{end}</time></span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

function Menu({ settings, update, open, status, source, refresh }) {
  return (
    <div className="corner">
      <GlassMenu>
        <GlassMenuTrigger aria-label="メニュー" className="w-12 px-0! [&_svg]:size-6! focus-visible:ring-current!">
          <HugeiconsIcon icon={EllipsisIcon} />
        </GlassMenuTrigger>
        <GlassMenuContent align="end" className="min-w-[224px]">
          <GlassMenuItem onSelect={() => open('edit')}>
            <HugeiconsIcon icon={Edit02Icon} />時間割を編集
          </GlassMenuItem>
          <GlassMenuItem onSelect={() => open('settings')}>
            <HugeiconsIcon icon={Settings02Icon} />クラスと授業時間
          </GlassMenuItem>
          <GlassMenuCheckboxItem value="seconds" checked={settings.seconds}
            onCheckedChange={seconds => update({ ...settings, seconds })}>
            <HugeiconsIcon icon={Clock01Icon} />秒の目盛りを表示
          </GlassMenuCheckboxItem>
          <GlassMenuSeparator />
          <GlassMenuItem onSelect={refresh} disabled={status === 'loading'}>
            <HugeiconsIcon icon={RefreshIcon} />{status === 'loading' ? '更新中…' : '時間割を更新'}
          </GlassMenuItem>
          {source && <p className="px-3.5 pt-1 pb-2 text-xs opacity-75">{source}</p>}
        </GlassMenuContent>
      </GlassMenu>
    </div>
  )
}

function Editor({ draft, close, submit }) {
  const [values, setValues] = useState(draft)
  const [error, setError] = useState('')
  const editing = draft.mode === 'edit'
  const update = change => setValues({ ...values, ...change })
  function commit(event) {
    event.preventDefault()
    if (!submit(values)) setError('保存できませんでした。ブラウザの保存設定を確認してください。')
  }
  return (
    <GlassDialog open onOpenChange={open => { if (!open) close() }}>
      <GlassDialogContent tint={0.88} className="editor">
        <GlassDialogTitle>{editing ? `${WEEKDAYS[draft.day]}曜日の時間割 · ${draft.className}組` : 'クラスと授業時間'}</GlassDialogTitle>
        <GlassDialogDescription>
          {editing ? 'この端末で毎週表示します。すべて空欄で保存すると配信内容に戻ります。' : '選択したクラスの時間割を表示します。'}
        </GlassDialogDescription>
        <form onSubmit={commit} className="edit-form">
          <div className="fields">
            {editing ? values.names.map((name, i) =>
              <label key={i}>
                {i+1}限
                <input value={name} placeholder="科目名" maxLength={80}
                  onChange={event => update({ names: values.names.map((v, j) => i === j ? event.target.value : v) })} />
              </label>
            ) : <>
              <label>クラス
                <select value={values.className} onChange={e => update({ className: e.target.value })}>
                  {CLASSES.map(c => <option key={c} value={c}>{c}組</option>)}
                </select>
              </label>
              <label>授業時間
                <select value={values.preset} onChange={e => update({ preset: e.target.value })}>
                  <option value="50">50分授業</option>
                  <option value="45">45分授業</option>
                  {values.customTimes && <option value="custom">以前の設定</option>}
                </select>
              </label>
            </>}
          </div>
          {error && <p role="alert">{error}</p>}
          <GlassDialogFooter>
            <GlassDialogClose>キャンセル</GlassDialogClose>
            <GlassDialogClose variant="solid" className="confirm" type="submit">保存</GlassDialogClose>
          </GlassDialogFooter>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  )
}

function App() {
  const now = useClock(60000)
  const [settings, setSettings] = useState(() => preferences())
  const [offset, changeDay] = useState(0)
  const [draft, setDraft] = useState(null)
  const [notice, setNotice] = useState('')
  const { data, status, refresh } = useTimetable()
  const { className, preset, customTimes } = settings
  const times = preset === 'custom' ? customTimes : TIMES[preset]
  const date = dateAt(now, offset)
  const day = date.getDay()
  const key = lessonKey(day, className)
  const local = read(key)
  const names = local ? subjects(local) : remoteSubjects(data, day, className)
  let source = ''
  if (local) source = 'この端末で編集した科目を表示中'
  else if (status === 'offline') source = data ? '前回取得した時間割を表示中' : '未接続のため授業時刻のみ表示中'
  else if (status === 'ready' && !names.some(Boolean)) source = 'この曜日の科目は未登録です'
  const messageTimer = useRef()

  function inform(message) {
    clearTimeout(messageTimer.current)
    setNotice(message)
    messageTimer.current = setTimeout(() => setNotice(''), 3200)
  }
  function update(next) {
    const ok = save(SETTINGS, next)
    if (ok) setSettings(next)
    else if (!draft) inform('設定を保存できませんでした')
    return ok
  }
  function close() {
    setDraft(null)
    document.querySelector('.corner button')?.focus({ preventScroll: true })
  }
  function submit(values) {
    if (values.mode === 'edit') {
      const entries = subjects(values.names)
      if (!save(values.key, entries.some(Boolean) ? entries : null)) return false
    } else if (!update({ ...settings, className: values.className, preset: values.preset })) return false
    close()
    return true
  }
  async function reload() {
    const ok = await refresh()
    inform(ok ? '時間割を更新しました' : '科目を取得できませんでした')
  }
  return (
    <>
      <Menu settings={settings} update={update} status={status} source={source} refresh={reload}
        open={mode => setDraft({ ...settings, mode, key, day, names })} />
      <main>
        <Clock seconds={settings.seconds} />
        <Timetable date={date} offset={offset} changeDay={changeDay} times={times}
          names={names} className={className} current={offset === 0 ? currentPeriod(times, now) : -1} />
      </main>
      {draft && <Editor draft={draft} close={close} submit={submit} />}
      <div className="notice" role="status">{notice}</div>
    </>
  )
}

createRoot(document.getElementById('root')).render(<App />)
if (location.protocol.startsWith('http') && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {})
}

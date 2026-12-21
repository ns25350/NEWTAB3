const assert = require('node:assert/strict')
const { chromium } = require('playwright')

const baseURL = process.env.NEWTAB_TEST_URL || 'http://127.0.0.1:8008/'
const executablePath = process.env.CHROMIUM_PATH || '/usr/bin/chromium'
const api = 'https://johou7-275be-default-rtdb.firebaseio.com/timetable.json'
const monday = ['現代文','数学Ⅰ','英語','化学基礎','体育','地理総合','情報Ⅰ']
const data = { schedules: {
  月曜: {101: monday, '205_6文': ['歴史総合']},
  火曜: {101: ['体育']}
} }
const errors = []
let count = 0
function pass(label) { console.log('PASS', label); count++ }

async function open(browser, options = {}, fixture = true) {
  const page = await browser.newPage({
    viewport: { width:1440, height:900 }, timezoneId:'Asia/Tokyo',
    serviceWorkers:'block', ...options
  })
  page.setDefaultTimeout(7000)
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', route => {
    const url = route.request().url()
    if (new URL(url).origin === new URL(baseURL).origin) return route.continue()
    if (url !== api) errors.push('Unexpected external request: ' + url)
    return fixture && url === api ? route.fulfill({ json:data }) : route.abort()
  })
  await page.clock.setFixedTime(new Date('2026-09-07T10:26:37+09:00'))
  return page
}
async function visit(page) {
  await page.goto(baseURL)
  await page.locator('.schedule li').last().waitFor()
  await page.evaluate(() => document.fonts.ready)
}
async function menu(page, action) {
  await page.getByRole('button', { name:'メニュー' }).click()
  await page.getByRole('menu').waitFor()
  if (action) await page.getByText(action, { exact:true }).click()
}
async function checkMotion(page) {
  // Observe transitions at the instant they start, even on a slow software renderer.
  await page.evaluate(() => {
    window.changedDigits = []
    document.addEventListener('animationstart', e => {
      if (e.animationName === 'resolve') {
        const digit = e.target.closest('.digit')
        window.changedDigits.push(digit.dataset.from + digit.textContent)
      }
    })
  })
  const advance = async (time, changes) => {
    await page.clock.setFixedTime(new Date('2026-09-07T' + time + '+09:00'))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await page.waitForFunction(t => document.querySelector('.digits').dateTime === t, time)
    assert.equal(await page.locator('.seconds').textContent(), '')
    assert.equal(await page.locator('.scale .past').count(), Number(time.slice(-2)))
    assert.equal(await page.locator(".scale i").nth(Number(time.slice(-2))).getAttribute("class"), "needle")
    await page.waitForFunction(n => window.changedDigits.length >= n, changes.length)
    assert.deepEqual(await page.evaluate(() => window.changedDigits.splice(0).sort()), changes.sort())
  }
  await advance('10:26:38', [])
  await advance('10:26:59', [])
  await advance('10:27:00', ['67'])
  await advance('11:00:00', ['01', '20', '70'])
  await page.locator('.digit[data-from]').first().waitFor({ state:'detached' })
  pass('Seconds advance and wrap on the scale alone, with blur reserved for changed hour and minute digits')

  const rows = await page.evaluate(async () => {
    const next = document.querySelector('[aria-label="次の日"]')
    const back = document.querySelector('[aria-label="前の日"]')
    const frames = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
    const animations = () => [...document.querySelectorAll('.schedule li')].flatMap(row => row.getAnimations())
    next.click()
    await frames()
    const forward = animations()
    back.click()
    await frames()
    const reverse = animations()
    await Promise.all(reverse.map(a => a.finished))
    return {
      forward: forward.length, reverse: reverse.length,
      replaced: forward.every(a => a.playState === 'idle'),
      blur: reverse.every(a => a.effect.getKeyframes()[0].filter.startsWith('blur(')),
      settled: animations().length === 0
    }
  })
  assert.deepEqual(rows, { forward:7, reverse:7, replaced:true, blur:true, settled:true })
  assert.deepEqual(await page.locator('.subject').allTextContents(), monday)
  pass('Day changes blur all seven rows and reverse cleanly on repeated navigation')
}
async function checkLens(page) {
  const lens = page.locator('.lesson-lens[data-glass-host]')
  const active = page.locator('[aria-current=time] .subject')
  const advance = async time => {
    await page.clock.setFixedTime(new Date('2026-09-07T' + time + '+09:00'))
    return lens.evaluate(async el => {
      document.dispatchEvent(new Event('visibilitychange'))
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      const [motion] = el.getAnimations()
      if (!motion) return false
      const stretches = motion.effect.getKeyframes().some(frame => frame.transform.includes('scale'))
      await motion.finished
      return stretches
    })
  }
  // The clock is at 11:00 after checkMotion. End third period, then start fourth.
  assert(await advance('11:30:00'))
  assert.equal(await active.count(), 0)
  assert(await lens.isHidden())
  assert(await advance('11:40:00'))
  assert.equal(await active.innerText(), '化学基礎')
  assert(await lens.isVisible())
  const fourth = await lens.boundingBox()
  // Resuming the tab during another period moves the same lens directly.
  assert(await advance('13:15:00'))
  assert.equal(await active.innerText(), '体育')
  assert((await lens.boundingBox()).y > fourth.y)
  pass('Liquid Glass contracts for breaks, expands at the next start and moves on clock jumps')
}
async function layout(page, width, height) {
  await page.setViewportSize({ width, height })
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const result = await page.evaluate(() => {
    const rect = q => document.querySelector(q).getBoundingClientRect()
    const a = rect('.clock'), b = rect('.schedule')
    const glass = rect('.lesson-lens'), lesson = rect('[aria-current=time]')
    return {
      aligned: Math.abs(glass.top - lesson.top) <= 1 && Math.abs(glass.height - lesson.height) <= 1,
      overflow: document.documentElement.scrollWidth > innerWidth,
      overlap: a.right > b.left && a.bottom > b.top,
      clipped: [...document.querySelectorAll('.clock,.range,.schedule li,.schedule header')]
        .some(el => el.scrollWidth > el.clientWidth + 1),
      visible: rect('.digits').left >= 0 && rect('.digits').right <= innerWidth
    }
  })
  assert.deepEqual(result, { aligned:true, overflow:false, overlap:false, clipped:false, visible:true }, width + '×' + height)
}

async function run(browser) {
  const page = await open(browser)
  await visit(page)
  await page.getByText('数学Ⅰ').waitFor()
  assert.equal(await page.locator('.digits').getAttribute('datetime'), '10:26:37')
  assert.equal(await page.locator('.scale i').count(), 60)
  assert.deepEqual(await page.locator('.subject').allTextContents(), monday)
  assert.equal(await page.locator('[aria-current=time] .subject').innerText(), '数学Ⅰ')
  assert.equal(await page.locator('main > section').count(), 2)
  assert.equal(await page.locator('main input, main a, #dock, #wallpaper').count(), 0)
  pass('Local clock, timetable and active lesson render without the launcher')
  await page.getByRole('button', {name:'次の日'}).click()
  assert.equal(await page.locator('.subject').first().innerText(), '体育')
  assert.equal(await page.locator('[aria-current=time]').count(), 0)
  await page.getByRole('button', {name:/今日に戻る/}).click()
  await page.getByRole('button', {name:'前の日'}).click()
  assert.equal(await page.locator('.subject').first().innerText(), '')
  await page.getByRole('button', {name:'次の日'}).click()
  pass('Day controls navigate both ways and distinguish today from another weekday')
  const days = page.getByRole('toolbar', { name:'時間割の日付' })
  assert(await days.evaluate(el => el.hasAttribute('data-glass-host')))
  await days.getByRole('button', { name:'前の日' }).focus()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await days.getByRole('button', { name:'明日、今日に戻る' }).waitFor()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Enter')
  assert(await days.getByRole('button', { name:'今日', exact:true }).isDisabled())
  assert.deepEqual(await page.locator('.subject').allTextContents(), monday)
  pass('Glass date toolbar supports keyboard navigation and return to today')
  await checkMotion(page)
  await checkLens(page)
  await page.clock.setFixedTime(new Date('2026-09-07T10:26:37+09:00'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))

  await menu(page)
  assert(await page.locator('[data-glass-popup]').isVisible())
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Escape')
  await page.getByRole('menu').waitFor({ state:'hidden' })
  await page.waitForFunction(() => document.activeElement === document.querySelector('.corner button'))
  await page.keyboard.press('Enter')
  await page.getByRole('menuitemcheckbox').click()
  assert.equal(await page.locator('.seconds').count(), 0)
  await page.mouse.click(10, 10)
  await page.getByRole('menu').waitFor({ state:'hidden' })
  await visit(page)
  assert.equal(await page.locator('.seconds').count(), 0)
  pass('Glass menu keyboard navigation, Escape, outside click and persistent seconds toggle')

  await menu(page, 'クラスと授業時間')
  await page.getByRole('combobox', { name:'クラス', exact:true }).selectOption('205/6文')
  await page.getByRole('combobox', { name:'授業時間', exact:true }).selectOption('45')
  await page.getByText('保存', {exact:true}).click()
  await page.getByText('歴史総合').waitFor()
  assert.equal(await page.locator('.range time').nth(1).textContent(), '09:25')
  await visit(page)
  assert.equal(await page.locator('.class-name').innerText(), '205/6文組')
  assert.equal(await page.locator('[aria-current]').count(), 0)
  pass('Class change including slash and 45-minute schedule survive reload')
  await page.close()

  const mobile = await open(browser, {
    viewport:{width:390,height:844}, hasTouch:true, isMobile:true, colorScheme:'dark'
  }, false)
  const legacy = JSON.stringify({ timetable:{ className:'102', lessonPreset:'45' }, other:'kept' })
  await mobile.addInitScript(value => {
    if (!localStorage.getItem('homeGridStateV3')) localStorage.setItem('homeGridStateV3', value)
  }, legacy)
  await visit(mobile)
  assert.equal(await mobile.evaluate(() => getComputedStyle(document.documentElement).backgroundColor), 'rgb(255, 255, 255)')
  assert.equal(await mobile.locator('.contours').count(), 0)
  assert.equal(await mobile.locator('.class-name').innerText(), '102組')
  assert.equal(await mobile.locator('.schedule li').count(), 7)
  assert.equal(await mobile.locator('.range time').nth(1).textContent(), '09:25')
  assert.deepEqual(await mobile.locator('.subject').allTextContents(), Array(7).fill(''))
  const nextDay = mobile.getByRole('button', { name:'次の日' })
  const arrowPosition = await nextDay.evaluate(el => el.offsetLeft)
  await nextDay.tap()
  await nextDay.tap()
  const returnToday = mobile.getByRole('button', { name:'9/9 (水)、今日に戻る' })
  await returnToday.waitFor()
  assert.equal(await nextDay.evaluate(el => el.offsetLeft), arrowPosition)
  await returnToday.tap()
  await mobile.getByRole('button', { name:'今日', exact:true }).waitFor()
  pass('Touch navigation keeps the arrow in place across date label changes')
  await mobile.getByRole('button',{ name:'メニュー' }).tap()
  await mobile.getByText('時間割を編集').tap()
  await mobile.getByLabel('1限').fill('<img src=x>')
  await mobile.getByLabel('7限').fill('国語')
  await mobile.getByText('保存', {exact:true}).tap()
  await visit(mobile)
  assert.equal(await mobile.locator('.subject').first().innerText(), '<img src=x>')
  assert.equal(await mobile.locator('.subject img').count(), 0)
  assert.equal(await mobile.locator('.subject').last().innerText(), '国語')
  assert.equal(await mobile.evaluate(() => localStorage.getItem('homeGridStateV3')), legacy)
  await menu(mobile, '時間割を編集')
  await mobile.getByLabel('1限').fill('キャンセル確認')
  await mobile.getByText('キャンセル').tap()
  await mobile.getByRole('dialog').waitFor({state:'hidden'})
  assert.equal(await mobile.locator('.subject').first().innerText(), '<img src=x>')
  pass('White background even in dark mode, compact touch editing, cancel, persistence and legacy data')
  await menu(mobile, '時間割を更新')
  await mobile.getByText('科目を取得できませんでした').waitFor()
  assert.equal(await mobile.locator('.subject').last().innerText(), '国語')
  pass('Failed refresh preserves local lessons and reports failure')
  await mobile.close()

  const sizes = await open(browser, { reducedMotion:'reduce' })
  await visit(sizes)
  await sizes.getByText('現代文').waitFor()
  for (const [w,h] of [[320,568],[375,812],[390,844],[768,1024],[844,390],[900,600],[1024,768],[1440,900],[1920,1080]]) {
    await layout(sizes,w,h)
  }
  await sizes.evaluate(() => document.documentElement.style.fontSize='200%')
  await layout(sizes,320,568)
  await layout(sizes,1440,900)
  assert.equal(await sizes.locator('.live i').first().evaluate(el => getComputedStyle(el).animationName),'none')
  await sizes.getByRole('button', { name:'次の日' }).click()
  assert(await sizes.locator('.lesson-lens').isHidden())
  assert.equal(await sizes.locator('.lesson-lens').evaluate(el => el.getAnimations().length), 0)
  await sizes.clock.setFixedTime(new Date('2026-09-07T10:27:00+09:00'))
  await sizes.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await sizes.waitForFunction(() => document.querySelector('.digits').dateTime === '10:27:00')
  assert.equal(await sizes.evaluate(() => document.querySelector('main').getAnimations({subtree:true})
    .filter(a => a.effect.getKeyframes().some(frame => frame.filter)).length), 0)
  pass('Responsive layout, 200% text and reduced motion')
  await sizes.close()

  const midnight = await browser.newPage({ timezoneId:'Asia/Tokyo', serviceWorkers:'block' })
  await midnight.route(api, route => route.fulfill({ json:data }))
  await midnight.clock.install({time:new Date('2026-09-07T23:59:50+09:00')})
  await midnight.clock.pauseAt(new Date('2026-09-07T23:59:59+09:00'))
  await visit(midnight)
  await midnight.clock.runFor(1100)
  assert.equal(await midnight.locator('.digits').getAttribute('datetime'), '00:00:00')
  assert.equal(await midnight.locator('.subject').first().innerText(), '体育')
  await midnight.close()
  pass('Clock and schedule switch weekdays at midnight')

  const offline = await open(browser, { serviceWorkers:'allow' })
  await visit(offline)
  await offline.getByText('数学Ⅰ').waitFor()
  await offline.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await offline.context().setOffline(true)
  await offline.reload()
  await offline.getByText('数学Ⅰ').waitFor()
  await menu(offline)
  await offline.close()
  pass('Offline reload from the service worker restores clock, lessons and menu')
  assert.deepEqual(errors, [])
  console.log(count + ' browser checks passed. External API responses were fixtures.')
}

;(async () => {
  const browser = await chromium.launch({ executablePath, headless:true, args:['--no-sandbox'] })
  try { await run(browser) } finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })

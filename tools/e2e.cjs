// End-to-end check of the pass-the-phone prototype in a phone-sized Chromium.
// Usage: node tools/e2e.cjs <base url, e.g. http://localhost:4173/bunk/> <screenshot folder>
// Fails (exit 1) on any wrong number, page error or console error.
const { chromium } = require('playwright')
const path = require('path')
const fs = require('fs')

const BASE = process.argv[2] || 'http://localhost:4173/bunk/'
const OUT = process.argv[3] || 'e2e-shots'
fs.mkdirSync(OUT, { recursive: true })

const problems = []
const check = (cond, msg) => {
  if (!cond) problems.push(msg)
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`)
}

;(async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  page.on('dialog', (d) => d.accept())
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && problems.push(`console error: ${m.text()}`))
  const shot = async (name) => (await page.waitForTimeout(350), page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true }))

  // ---------- Home ----------
  await page.goto(BASE)
  await page.getByRole('button', { name: 'Start a trip' }).waitFor()
  await shot('01-home')
  await page.getByRole('button', { name: 'Start a trip' }).click()

  // ---------- Load T1 → reveal ----------
  await page.getByRole('button', { name: 'Load T1' }).click()
  await page.getByText('Everyone’s in. Ready to reveal.').waitFor()
  await shot('02-t1-hub')
  await page.getByRole('button', { name: 'Reveal rooms & prices' }).click()
  await page.getByText('Working out fair prices').waitFor()
  await shot('03-drumroll')
  await page.getByText('Tap your name to see the proof.').waitFor({ timeout: 5000 })
  await page.waitForTimeout(900) // let the cards finish animating
  const cards = page.locator('ul > li button[aria-expanded]')
  const t1 = await cards.allInnerTexts()
  console.log('T1 cards:', t1.map((t) => t.replace(/\s+/g, ' ')))
  check(/Alice.*Room A.*\$1,200/s.test(t1[0]), 'T1 Alice → Room A $1,200')
  check(/Bob.*Room B.*\$900/s.test(t1[1]), 'T1 Bob → Room B $900')
  check(/Cara.*Room C.*\$900/s.test(t1[2]), 'T1 Cara → Room C $900')
  await shot('04-t1-reveal')
  await cards.nth(0).click()
  const proof = await page.locator('ul > li').nth(0).innerText()
  check(/you keep \$300/.test(proof), 'T1 Alice proof: you keep $300')
  check(/Bob’s space.*Costs \$900.*You said \$1,000.*you’d keep \$100/s.test(proof), 'T1 Alice proof: Bob’s space $900, you’d keep $100')
  check(/No other space would leave you better off/.test(proof), 'T1 Alice proof: no other space is better')
  await shot('05-t1-proof')
  const chat = await page.locator('pre').innerText()
  check(chat.includes('Alice → Room A: $1,200') && chat.includes('Bob → Room B: $900'), 'T1 group-chat text lists who pays what')

  // ---------- Load T2 (couple) ----------
  await page.getByRole('button', { name: 'Start a new trip' }).click()
  await page.getByRole('button', { name: 'Load T2' }).click()
  await page.getByRole('button', { name: 'Reveal rooms & prices' }).click()
  await page.getByText('Tap your name to see the proof.').waitFor({ timeout: 5000 })
  await page.waitForTimeout(900)
  const t2 = (await page.locator('ul > li button[aria-expanded]').allInnerTexts()).map((t) => t.replace(/\s+/g, ' '))
  console.log('T2 cards:', t2)
  check(/Jen & Mike.*Main suite.*\$1,325.*\$662\.50 each/.test(t2[0]), 'T2 Jen & Mike → Main suite $1,325 ($662.50 each)')
  check(/Sam.*Bunk room 1.*\$562\.50/.test(t2[1]), 'T2 Sam → Bunk room 1 $562.50')
  check(/Pat.*Bunk room 2.*\$512\.50/.test(t2[2]), 'T2 Pat → Bunk room 2 $512.50')
  await page.locator('ul > li button[aria-expanded]').nth(1).click()
  const samProof = await page.locator('ul > li').nth(1).innerText()
  check(/Pat’s space.*Costs \$512\.50.*You said \$700.*you’d keep \$187\.50/s.test(samProof), 'T2 Sam proof: Pat’s space would keep $187.50')
  await shot('06-t2-reveal')

  // ---------- Made-up trip, entered by hand, passing the phone ----------
  await page.getByRole('button', { name: 'Start a new trip' }).click()
  await page.getByLabel('Trip name').fill('Cabin weekend')
  await page.getByLabel('Total price for the whole stay').fill('2400')
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '+ Add a space' }).click()
  const spaceNames = page.getByPlaceholder(/^Space \d name$/)
  await spaceNames.nth(0).fill('Main suite')
  await spaceNames.nth(1).fill('Bunk room 1')
  await spaceNames.nth(2).fill('Bunk room 2')
  await page.getByRole('switch', { name: 'Fits a couple' }).nth(0).click()
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '+ Add a person' }).click()
  const people = page.getByPlaceholder(/^Person \d name$/)
  await people.nth(0).fill('Jen')
  await page.getByRole('switch', { name: /Couple/ }).nth(0).click()
  await page.getByPlaceholder('Partner’s name'.replace('’', "'")).fill('Mike')
  await people.nth(1).fill('Sam')
  await people.nth(2).fill('Pat')
  const counter = await page.locator('[aria-live="polite"]').innerText()
  check(/3 parties · 3 spaces ✓/.test(counter), 'Setup counter shows 3 parties · 3 spaces ✓')
  await shot('07-setup')

  // Count check: add a 4th person → button disabled and hint shown
  await page.getByRole('button', { name: '+ Add a person' }).click()
  await people.nth(3).fill('Extra')
  check(await page.getByRole('button', { name: 'Start bidding' }).isDisabled(), 'Start bidding is disabled with 4 parties and 3 spaces')
  check(/add a couch or air mattress/.test(await page.locator('[aria-live="polite"]').innerText()), 'Mismatch hint suggests a couch or air mattress')
  await page.getByRole('button', { name: 'Remove Extra' }).click()

  await page.getByRole('button', { name: 'Start bidding' }).click()
  const bidsByPerson = {
    'Jen & Mike': { 'Main suite': '1800' },
    Sam: { 'Main suite': '900', 'Bunk room 1': '800', 'Bunk room 2': '700' },
    Pat: { 'Main suite': '800', 'Bunk room 1': '700', 'Bunk room 2': '750' },
  }
  let first = true
  for (const [who, bids] of Object.entries(bidsByPerson)) {
    await page.getByRole('button', { name: `Next: hand the phone to ${who}` }).click()
    await page.getByText('Hand the phone to').waitFor()
    if (first) await shot('08-handoff')
    await page.getByRole('button', { name: /— start$/ }).click()
    for (const [space, amount] of Object.entries(bids)) await page.getByLabel(new RegExp(`for ${space}, whole trip$`)).fill(amount)
    if (first) await shot('09-bid-form')
    if (who === 'Sam') {
      await page.getByRole('button', { name: '+ Add a budget limit (optional)' }).click()
      await page.getByLabel('Budget limit (optional)').fill('500')
    }
    await page.getByRole('button', { name: 'Done — hide my numbers' }).click()
    await page.getByText('Your numbers are saved and hidden.').waitFor()
    if (first) await shot('10-cover')
    const coverText = await page.locator('body').innerText()
    check(!/1,800|\b900\b|\b750\b/.test(coverText), `Cover screen for ${who} shows no amounts`)
    await page.getByRole('button', { name: 'Done — hand the phone back' }).click()
    first = false
  }

  // Reload mid-way: everything is still there
  await page.reload()
  await page.getByText('Everyone’s in. Ready to reveal.').waitFor()
  check(true, 'Trip survives a page reload')
  await page.getByRole('button', { name: 'Reveal rooms & prices' }).click()
  await page.getByText('Tap your name to see the proof.').waitFor({ timeout: 5000 })
  await page.waitForTimeout(900)
  const hand = (await page.locator('ul > li button[aria-expanded]').allInnerTexts()).map((t) => t.replace(/\s+/g, ' '))
  console.log('Hand-entered cards:', hand)
  check(/\$1,325/.test(hand[0]) && /\$562\.50/.test(hand[1]) && /\$512\.50/.test(hand[2]), 'Hand-entered trip matches T2 ($1,325 / $562.50 / $512.50)')
  const flags = await page.locator('body').innerText()
  check(/Sam’s budget limit is \$500; the fair price for Bunk room 1 is \$562\.50/.test(flags), 'Cap conflict shown for Sam ($500 vs $562.50)')
  await shot('11-hand-reveal')

  // ---------- Even split ----------
  await page.getByRole('button', { name: 'Start a new trip' }).click()
  await page.getByRole('button', { name: 'Load T2' }).click()
  await page.getByRole('link', { name: /Setup/ }).click()
  await page.getByRole('button', { name: 'Edit setup (clears numbers)' }).click()
  await page.getByRole('radio', { name: /Even split/ }).click()
  await page.getByRole('button', { name: 'Start bidding' }).click()
  for (const [who, bids] of Object.entries({
    'Jen & Mike': { 'Main suite': '1800' },
    Sam: { 'Main suite': '900', 'Bunk room 1': '800', 'Bunk room 2': '700' },
    Pat: { 'Main suite': '800', 'Bunk room 1': '700', 'Bunk room 2': '750' },
  })) {
    await page.getByRole('button', { name: `Next: hand the phone to ${who}` }).click()
    await page.getByRole('button', { name: /— start$/ }).click()
    for (const [space, amount] of Object.entries(bids)) await page.getByLabel(new RegExp(`for ${space}, whole trip$`)).fill(amount)
    await page.getByRole('button', { name: 'Done — hide my numbers' }).click()
    await page.getByRole('button', { name: 'Done — hand the phone back' }).click()
  }
  await page.getByRole('button', { name: 'Reveal rooms & prices' }).click()
  await page.getByText('Tap your name to see the proof.').waitFor({ timeout: 5000 })
  await page.waitForTimeout(900)
  const even = (await page.locator('ul > li button[aria-expanded]').allInnerTexts()).map((t) => t.replace(/\s+/g, ' '))
  console.log('Even split cards:', even)
  check(/Main suite.*\$1,200/.test(even[0]) && /Bunk room 1.*\$600/.test(even[1]) && /Bunk room 2.*\$600/.test(even[2]), 'Even split (T5): $1,200 / $600 / $600, same rooms')
  await shot('12-even-split')

  // ---------- Airbnb link ----------
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  await page.getByRole('button', { name: 'Start a new trip' }).click()
  const link = page.getByLabel('Airbnb link')

  // Not an Airbnb link → plain message + bedroom count
  await link.fill('https://www.vrbo.com/123')
  await page.getByRole('button', { name: 'Fill in' }).click()
  check(await page.getByText('doesn’t look like an Airbnb link').isVisible(), 'Non-Airbnb link gets a plain message')

  // Real link, but no link reader here (GitHub Pages) → "How many bedrooms?" fallback
  await link.fill('Check out this place! https://www.airbnb.com/rooms/12345?s=1')
  await page.getByRole('button', { name: 'Fill in' }).click()
  await page.getByText('Couldn’t read that listing from here').waitFor()
  await page.getByRole('button', { name: 'One more bedroom' }).click()
  await page.getByRole('button', { name: 'Add 4 bedrooms' }).click()
  const names4 = await page.getByPlaceholder(/^Space \d name$/).evaluateAll((els) => els.map((e) => e.value))
  check(JSON.stringify(names4) === JSON.stringify(['Bedroom 1', 'Bedroom 2', 'Bedroom 3', 'Bedroom 4']), 'Fallback adds Bedroom 1–4')
  check((await page.getByRole('switch', { name: 'Fits a couple', checked: true }).count()) === 4, 'Added bedrooms fit a couple by default')
  await shot('13-airbnb-fallback')

  // Several photos at once → they land on the spaces in order
  await page.getByTestId('bulk-photos').setInputFiles([
    { name: 'b1.png', mimeType: 'image/png', buffer: PNG },
    { name: 'b2.png', mimeType: 'image/png', buffer: PNG },
  ])
  await page.getByText('Added 2 photos in order.').waitFor()
  const photoButtons = await page.getByRole('button', { name: /^(Change photo|Add photo)$/ }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))
  check(JSON.stringify(photoButtons) === JSON.stringify(['Change photo', 'Change photo', 'Add photo', 'Add photo']), 'Bulk photos go to Bedroom 1 and 2 in order')
  await shot('14-bulk-photos')

  // With the link reader available (as on Cloudflare): name, cover photo and bedrooms fill in
  await page.route('**/api/preview*', (r) =>
    r.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ url: 'https://www.airbnb.com/rooms/12345', name: 'Lakeside Cabin with Dock', place: 'Lake Placid', bedrooms: 3, beds: 5, baths: 2, coverPhoto: 'https://a0.muscache.com/im/pictures/test.png' }),
    }),
  )
  await page.route('https://a0.muscache.com/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }))
  await page.getByRole('button', { name: 'Fill in' }).click()
  await page.getByText('3 bedrooms · 5 beds · 2 baths').waitFor()
  const names3 = await page.getByPlaceholder(/^Space \d name$/).evaluateAll((els) => els.map((e) => e.value))
  check(JSON.stringify(names3) === JSON.stringify(['Bedroom 1', 'Bedroom 2', 'Bedroom 3']), 'Airbnb read replaces spaces with Bedroom 1–3 (after confirm)')
  check((await page.getByLabel('Trip name').inputValue()) === 'Lakeside Cabin with Dock', 'Airbnb read fills in the trip name')
  await shot('15-airbnb-found')

  await browser.close()
  if (problems.length) {
    console.log('\nPROBLEMS:\n' + problems.join('\n'))
    process.exit(1)
  }
  console.log('\nAll end-to-end checks passed.')
})().catch((e) => {
  console.error(e)
  process.exit(1)
})

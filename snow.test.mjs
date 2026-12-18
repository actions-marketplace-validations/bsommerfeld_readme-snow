import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { chromium } from 'playwright'
import { Marked } from 'marked'
import { source, wrap, renderMarkdown, installWrapper } from './source.mjs'
import { trace, snowSvg } from './snow.mjs'

test('preserves the source, including nested details and trailing spaces', () => {
  for (const text of ['# One', 'X  \n\n', '<details>\r\n\r\nText\r\n</details>\r\n']) {
    assert.equal(source(text), text)
    assert.equal(source(wrap(text)), text)
  }
  assert.throws(() => source('<!-- readme-snow:source -->'))
  assert.throws(() => source(wrap(wrap('nested'))))
})

test('toggles the original without losing Markdown or surrounding text', () => {
  const md = '# Ice\n\n<!-- note -->\n\n~~~\n--> --!> --\\> --\\\\>\n~~~\n\nEnd  \n'
  const original = 'Top\n\n' + wrap(md) + '\nBottom\n'
  const legacy = original.replace('Original README.md', '<strong>Read as text</strong>')
  assert.equal(installWrapper(legacy), original)
  const hidden = installWrapper(original, { showOriginal: false })
  assert.doesNotMatch(hidden, /<details>/)
  assert.equal(source(hidden), md)
  assert.equal(source(hidden.replaceAll('\n', '\r\n')), md.replaceAll('\n', '\r\n'))
  const html = new Marked().parse(hidden).replace(/<!--[\s\S]*?-->/g, '')
  assert.doesNotMatch(html, /Ice|note|End|details/)
  assert.match(html, /desktop\.svg/)
  assert.equal(installWrapper(hidden, { showOriginal: false }), hidden)
  assert.equal(installWrapper(hidden), original)
  const custom = installWrapper(hidden, { label: 'Links & <code>\nmore' })
  assert.match(custom, /<summary>Links &amp; &lt;code&gt; more<\/summary>/)
  assert.equal(installWrapper(custom), original)
})

test('keeps GFM and removes active HTML', async () => {
  const { html } = await renderMarkdown(
    '| A | B |\n|---|---|\n| 1 | 2 |\n\n- [x] Done\n\n<script>alert(1)</script><b onclick="bad()">OK</b>',
    process.cwd()
  )
  assert.match(html, /<table>/)
  assert.match(html, /checkbox/)
  assert.doesNotMatch(html, /script|onclick|alert/)
})

test('traces separated ink and emits deterministic layered snowfall', () => {
  const edges = trace(Uint8Array.from([255,255,255,255,0,255,255,255,255]), 9, 1, 0, 20, 1)
  assert.equal(edges.length, 2)
  edges.push(Array.from({ length: 100 }, (_, x) => [x, 200]))
  const render = () => snowSvg(414, 1200, '<image/>', edges.map(points => ({ points, depth: 3 })))
  const svg = render()
  assert.equal(svg, render())
  const [back, front] = svg.split('<image/>')
  assert.match(back, /<use /)
  assert.match(front, /<use /)
  assert.match(front, /animation:land/)
})

test('installs once and animates a second README as an embedded image at both widths', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'readme-snow-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const file = join(dir, 'README.md')
  const md = '# Ice\n\n![A](test.svg)\n\n---\n\n~~~js\nconst snow = true\n~~~\n'
  await writeFile(file, md)
  await writeFile(join(dir, 'test.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="80"><rect width="100" height="80" fill="red"/></svg>')
  const build = env => execFileSync(process.execPath, [fileURLToPath(new URL('./build.mjs', import.meta.url)), file, '--install'], { env: { ...process.env, ...env } })
  build()
  build({ SNOW_SHOW_ORIGINAL: 'false' })
  assert.equal(await readFile(file, 'utf8'), wrap(md, { showOriginal: false }))
  build({ SNOW_ORIGINAL_LABEL: 'Source' })
  assert.equal(await readFile(file, 'utf8'), wrap(md, { label: 'Source', anchors: ['ice'] }))
  build()
  const wrapped = await readFile(file, 'utf8')
  assert.equal(wrapped, wrap(md, { anchors: ['ice'] }))
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  const preview = join(dir, 'preview.html')
  await writeFile(preview, '<style>body{margin:0}</style>' + wrapped.match(/<picture>[\s\S]*?<\/picture>/)[0])
  for (const width of [884, 414]) {
    await page.setViewportSize({ width, height: 450 })
    await page.goto(pathToFileURL(preview).href)
    const actual = await page.locator('img').evaluate(async img => {
      await img.decode()
      return img.naturalWidth
    })
    assert.equal(actual, width)
    const generated = await readFile(join(dir, '.github/readme-snow', width === 884 ? 'desktop.svg' : 'mobile.svg'), 'utf8')
    assert.doesNotMatch(generated, /#night|id="night"/)
    assert.match(generated, /<image class="light"/)
    assert.match(generated, /<image class="dark"/)
    const before = await page.screenshot()
    await page.waitForTimeout(450)
    assert.ok(!before.equals(await page.screenshot()), 'Expected moving flakes')
  }
})

test('installer copies the documented workflow and opens the correct GitHub editor', async t => {
  const workflow = await readFile(new URL('./docs/workflow.yml', import.meta.url), 'utf8')
  assert.match(workflow, /show-original: true\s+original-label: Original README\.md/)
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  const installer = new URL('./docs/index.html', import.meta.url).href
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async text => { window.savedWorkflow = text } }
    })
  })
  await page.route('https://api.github.com/**', route =>
    route.fulfill({ json: { default_branch: 'trunk' }, headers: { 'access-control-allow-origin': '*' } }))
  await page.route('https://github.com/**', route => route.fulfill({ body: 'Editor' }))
  await page.goto(installer)
  await page.click('summary')
  await page.click('#copy')
  assert.equal(await page.evaluate(() => window.savedWorkflow), workflow)
  await page.fill('#repo', 'https://github.com/example/library.git')
  await page.click('#submit')
  await page.waitForURL('https://github.com/**', { timeout: 5000 })
  const dest = new URL(page.url())
  assert.equal(dest.pathname, '/example/library/new/trunk')
  assert.equal(dest.searchParams.get('filename'), '.github/workflows/readme-snow.yml')
  assert.equal(dest.searchParams.get('value'), workflow)
})

test('keeps animated media, links matching sections and switches the hat off cleanly', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'snow-animated-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const file = join(dir, 'README.md')
  const md = '# Ice\n\nTest\n\n## Demos\n\n![Loop](loop.gif)\n\n## Demos\n\nMore'
  await writeFile(file, md)
  const frame = value => Buffer.alloc(64 * 64 * 3, value)
  await sharp(Buffer.concat([frame(40), frame(230)]), {
    raw: { width: 64, height: 128, channels: 3, pageHeight: 64 }
  }).gif({ delay: [120, 160], loop: 0 }).toFile(join(dir, 'loop.gif'))
  const build = env => execFileSync(process.execPath, [fileURLToPath(new URL('./build.mjs', import.meta.url)), file, '--install'], { env: { ...process.env, ...env } })
  const svg = name => readFile(join(dir, '.github/readme-snow', name + '.svg'), 'utf8')
  build({ SNOW_HAT: 'large' })
  const installed = await readFile(file, 'utf8')
  assert.equal(installed, wrap(md, { anchors: ['ice', 'demos', 'demos-1'] }))
  assert.equal(source(installed), md)
  for (const width of ['desktop', 'mobile']) {
    assert.match(await svg(width), /id="velvet"/)
    const second = await svg(width + '-2')
    assert.doesNotMatch(second, /id="velvet"/)
    const encoded = second.match(/class="motion"[^>]+base64,([^"]+)/)[1]
    const info = await sharp(Buffer.from(encoded, 'base64')).metadata()
    assert.equal(info.pages, 2)
    assert.deepEqual(info.delay, [120, 160])
  }
  build({ SNOW_HAT: 'off', SNOW_SHOW_ORIGINAL: 'false' })
  assert.doesNotMatch(await svg('desktop'), /id="velvet"/)
  assert.match(await svg('mobile'), /class="motion"/)
  await assert.rejects(svg('desktop-2'), { code: 'ENOENT' })
  assert.equal(await readFile(file, 'utf8'), wrap(md, { showOriginal: false }))
})

test('the brim follows a centered transparent circle instead of the empty corner', async t => {
  const { imageCorner } = await import('./decorations.mjs')
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 640, height: 480 } })
  for (const shape of ['<circle cx="100" cy="100" r="96"/>', '<rect width="200" height="200"/>']) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200">' + shape + '</svg>'
    await page.setContent('<body style="margin:0;text-align:center"><img src="data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64') + '"></body>')
    await page.evaluate(() => document.images[0].decode())
    const point = await page.evaluate(imageCorner, 0)
    if (shape.startsWith('<rect')) {
      assert.equal(point, null)
      continue
    }
    assert.ok(point.x < 320 && point.y < 100 && point.angle < 0)
    assert.ok(Math.abs(Math.hypot(point.x - 320, point.y - 100) - 96) < 2)
  }
})

test('the installed SVG anchors a small hat to the first linked circular image only', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'snow-corner-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const file = join(dir, 'README.md')
  const md = '<p align="center"><a href="#"><img src="logo.svg" width="300"></a></p>\n\n## One\n\n## Two\n'
  await writeFile(file, md)
  await writeFile(join(dir, 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><circle cx="150" cy="150" r="145"/></svg>')
  execFileSync(process.execPath, [fileURLToPath(new URL('./build.mjs', import.meta.url)), file, '--install'], {
    env: { ...process.env, SNOW_HAT: 'small' }
  })
  assert.equal(source(await readFile(file, 'utf8')), md)
  for (const [name, width] of [['desktop', 884], ['mobile', 414]]) {
    const svg = part => readFile(join(dir, '.github/readme-snow', name + part + '.svg'), 'utf8')
    const match = (await svg('')).match(/translate\(([\d.]+) ([\d.]+)\) rotate\((-[\d.]+)\) scale\(0.49\)/)
    assert.ok(match, 'Expected a tilted corner hat')
    const x = Number(match[1])
    assert.ok(x > width / 2 - 145 && x < width / 2 - 50)
    assert.doesNotMatch(await svg('-2'), /id="velvet"/)
  }
})

test('transparent SVGs follow the embedding theme even when the OS differs', async t => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  for (const [width, name] of [[884, 'desktop'], [414, 'mobile']]) {
    const url = new URL('./examples/.github/readme-snow/' + name + '.svg', import.meta.url)
    const svg = await readFile(url)
    await page.setViewportSize({ width, height: 140 })
    await page.setContent('<body style="margin:0"><img src="data:image/svg+xml;base64,' + svg.toString('base64') + '">')
    await page.evaluate(() => document.images[0].decode())
    for (const scheme of ['dark', 'light', 'dark']) {
      await page.emulateMedia({ colorScheme: scheme === 'light' ? 'dark' : 'light' })
      await page.evaluate(value => { document.body.style.colorScheme = value }, scheme)
      const png = await page.screenshot({ omitBackground: true })
      const pixels = await sharp(png).ensureAlpha().raw().toBuffer()
      let clear = 0, ink = 0
      for (let i = 0; i < pixels.length; i += 4) {
        if (!pixels[i + 3]) clear++
        if (pixels[i + 3] > 240 && (scheme === 'dark' ? pixels[i] > 170 : pixels[i] < 80)) ink++
      }
      assert.ok(clear > width * 140 * .55, name + ' should have transparent margins')
      assert.ok(ink > 700, name + ' should have contrasting title ink in ' + scheme)
    }
  }
})

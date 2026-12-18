import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import sharp from 'sharp'
import { renderMarkdown, source, installWrapper } from './source.mjs'
import { snowSvg, trace } from './snow.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const scale = 2
const args = process.argv.slice(2)
const install = args.includes('--install')
const paths = args.filter(arg => arg !== '--install')
if (paths.length > 1 || paths[0]?.startsWith('-')) throw Error('Usage: node build.mjs [README.md] [--install]')
const input = resolve(paths[0] || join(process.cwd(), 'README.md'))
const root = dirname(input)
const output = join(root, '.github/readme-snow')
const original = await readFile(input, 'utf8')
const markdown = source(original)
if (!markdown.trim()) throw Error('Empty README')
if (markdown === original && !install) {
  console.log('Generating SVGs only. Run with README.md --install to embed them.')
}
const showOriginal = process.env.SNOW_SHOW_ORIGINAL ?? 'true'
if (!['true', 'false'].includes(showOriginal)) throw Error('show-original must be true or false')
const updated = install ? installWrapper(original, {
  showOriginal: showOriginal === 'true',
  label: process.env.SNOW_ORIGINAL_LABEL
}) : original
const documentData = await renderMarkdown(markdown, root)

let css = await readFile(join(here, 'readme.css'), 'utf8')
for (const [family, name, weight] of [
  ['Inter', 'inter', 400], ['Inter', 'inter', 700], ['Mono', 'jetbrains-mono', 400]
]) {
  const file = join(here, 'node_modules/@fontsource', name, 'files', `${name}-latin-${weight}-normal.woff2`)
  const data = await readFile(file, 'base64')
  css += `@font-face{font-family:${family};font-weight:${weight};src:url(data:font/woff2;base64,${data})}\n`
}

async function render(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: scale })
  await page.route('**/*', route => route.abort())
  await page.setContent(`<!doctype html><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'">
    <style>${css}</style><body></body>`)
  const { height, boxes } = await page.evaluate(async ({ html, images }) => {
    const data = new Map(images)
    const template = document.createElement('template')
    template.innerHTML = html
    for (const img of template.content.querySelectorAll('img')) {
      const url = data.get(img.getAttribute('src'))
      if (url) img.src = url
      else img.replaceWith(img.alt || '')
    }
    document.body.append(template.content)
    for (const details of document.querySelectorAll('details')) details.open = true
    await Promise.all([...document.images].map(async img => {
      try {
        await img.decode()
        if (img.width > 240 && img.height > 55) img.classList.add('large')
      } catch {
        img.replaceWith(img.alt || '')
      }
    }))
    await document.fonts.ready
    const boxes = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6,hr,pre,table,img.large,blockquote')].map(el => {
      const rect = el.getBoundingClientRect()
      return {
        tag: el.localName, left: Math.floor(rect.left), top: Math.floor(rect.top),
        width: Math.floor(rect.width), height: Math.ceil(rect.height)
      }
    })
    return { height: Math.ceil(document.body.getBoundingClientRect().height), boxes }
  }, documentData)

  const edges = []
  let content = ''
  // Limit allocations and browser texture sizes even for very long READMEs.
  for (let y = 0; y < height; y += 1800) {
    const h = Math.min(1800, height - y)
    const png = await page.screenshot({
      fullPage: true, omitBackground: true, clip: { x: 0, y, width, height: h }
    })
    const webp = await sharp(png).webp({ quality: 94, alphaQuality: 100, effort: 5 }).toBuffer()
    content += `<image x="0" y="${y}" width="${width}" height="${h}" xlink:href="data:image/webp;base64,${webp.toString('base64')}"/>\n`
  }
  for (const box of boxes) {
    const { tag, left, top, width: w, height: h } = box
    if (w < 8 || h < 1) continue
    if (/^h[1-6]$/.test(tag)) {
      const png = await page.screenshot({
        fullPage: true, omitBackground: true, clip: { x: left, y: top, width: w, height: h }
      })
      const alpha = await sharp(png).ensureAlpha().extractChannel(3).raw().toBuffer()
      for (const points of trace(alpha, w * scale, h * scale, left, top, scale)) {
        edges.push({ points, depth: tag === 'h1' ? 5 : 2 })
      }
    } else {
      const inset = tag === 'hr' ? 0 : 6
      const points = []
      for (let x = inset; x < w - inset; x += 2) points.push([left + x, top])
      edges.push({ points, depth: tag === 'blockquote' ? 5 : 9 })
    }
  }
  await page.close()
  return snowSvg(width, height, content, edges)
}

const browser = await chromium.launch()
try {
  const results = []
  for (const [name, width] of [['desktop', 884], ['mobile', 414]]) {
    const svg = await render(browser, width)
    console.log(`${name}.svg: ${Math.round(Buffer.byteLength(svg) / 1024)} KiB`)
    results.push([join(output, name + '.svg'), svg])
  }
  await mkdir(output, { recursive: true })
  for (const [path, svg] of results) await writeFile(path, svg)
  if (updated !== original) {
    if (await readFile(input, 'utf8') !== original) throw Error('README changed during render')
    await writeFile(input, updated)
  }
} finally {
  await browser.close()
}

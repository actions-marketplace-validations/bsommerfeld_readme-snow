import { readFile, mkdir, writeFile, unlink, rename } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import sharp from 'sharp'
import GithubSlugger from 'github-slugger'
import { santaHat, movingImage } from './decorations.mjs'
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
const hatSize = process.env.SNOW_HAT ?? 'off'
if (!['off', 'small', 'large'].includes(hatSize)) throw Error('santa-hat must be off, small or large')
const { animations, ...documentData } = await renderMarkdown(markdown, root)

let css = await readFile(join(here, 'readme.css'), 'utf8')
for (const [family, name, weight] of [
  ['Inter', 'inter', 400], ['Inter', 'inter', 700], ['Mono', 'jetbrains-mono', 400]
]) {
  const file = join(here, 'node_modules/@fontsource', name, 'files', `${name}-latin-${weight}-normal.woff2`)
  const data = await readFile(file, 'base64')
  css += `@font-face{font-family:${family};font-weight:${weight};src:url(data:font/woff2;base64,${data})}\n`
}

if (hatSize === 'small') css += 'body { padding-top: 48px }'

async function render(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: scale })
  await page.route('**/*', route => route.abort())
  await page.setContent(`<!doctype html><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'">
    <style>${css}</style><body></body>`)
  const { height, boxes, media, first } = await page.evaluate(async ({ html, images }) => {
    const data = new Map(images)
    const template = document.createElement('template')
    template.innerHTML = html
    for (const img of template.content.querySelectorAll('img')) {
      const item = data.get(img.getAttribute('src'))
      if (item?.poster) {
        img.src = item.poster
        if (item.index >= 0) img.dataset.motion = item.index
      }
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
    const media = [...document.querySelectorAll('img[data-motion]')].map(img => {
      const { x, y, width, height } = img.getBoundingClientRect()
      img.style.visibility = 'hidden'
      return { x, y, width, height, radius: img.classList.contains('large') ? 6 : 0, index: Number(img.dataset.motion) }
    })
    const boxes = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6,hr,pre,table,img.large,blockquote')].map(el => {
      const rect = el.getBoundingClientRect()
      return {
        tag: el.localName, title: el.matches('h1,h2,h3,h4,h5,h6') ? el.textContent.trim() : null, left: Math.floor(rect.left), top: Math.floor(rect.top),
        width: Math.floor(rect.width), height: Math.ceil(rect.height)
      }
    })
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT)
    let first
    while (walker.nextNode()) {
      const el = walker.currentNode
      const text = el.nodeType === Node.TEXT_NODE
      let rect
      if (text && el.textContent.trim()) {
        // The text range includes all styled spans, but excludes block padding.
        const block = el.parentElement.closest('h1,h2,h3,h4,h5,h6,p,li,summary')
        const range = document.createRange()
        range.selectNodeContents(block ?? el)
        rect = range.getBoundingClientRect()
      } else if (el.matches?.('img,hr,pre,table,blockquote')) {
        // Measure the rendered box even for centered, linked or animated images.
        rect = el.getBoundingClientRect()
      }
      if (rect?.width > 0 && rect.height > 0) {
        first = { x: rect.x, y: rect.y, width: rect.width, height: rect.height, text }
        break
      }
    }
    return { height: Math.ceil(document.body.getBoundingClientRect().height), boxes, media, first }
  }, documentData)

  const edges = []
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
  // Linked sections use one coordinate system so snow crosses each boundary.
  const slugger = new GithubSlugger()
  const headings = boxes.filter(box => box.title !== null).map(box => ({
    top: Math.max(0, box.top - 16), anchor: slugger.slug(box.title)
  })).filter(item => item.anchor)
  const sections = [{ top: 0, anchor: '' }]
  if (install && showOriginal === 'true' && headings.length) {
    sections[0].anchor = headings[0].anchor
    for (const item of headings.slice(1)) {
      if (item.top > sections.at(-1).top && sections.length < 48) sections.push(item)
    }
  }

  let hat = { svg: '', top: 0 }
  if (first && hatSize !== 'off') {
    if (hatSize === 'small') {
      const ink = edges.flatMap(edge => edge.points).find(([x, y]) =>
        x >= first.x - 3 && x <= first.x + 25 && y >= first.y - 3 && y <= first.y + 22)
      if (ink) [first.x, first.y] = ink
    } else if (first.text) {
      // Text rectangles include font ascent above the ink. Find the first
      // painted row so that the brim touches lowercase and uppercase alike.
      const x = Math.max(0, Math.floor(first.x))
      const y = Math.max(0, Math.floor(first.y))
      const clip = {
        x, y, width: Math.min(width - x, Math.ceil(first.width)),
        height: Math.min(80, height - y, Math.ceil(first.height))
      }
      if (clip.width > 0 && clip.height > 0) {
        const png = await page.screenshot({ fullPage: true, omitBackground: true, clip })
        const alpha = await sharp(png).ensureAlpha().extractChannel(3).raw().toBuffer()
        const pixel = alpha.findIndex(value => value >= 128)
        if (pixel >= 0) first.y = y + Math.floor(pixel / (clip.width * scale)) / scale
      }
    }
    hat = santaHat(hatSize, first, width)
  }
  for (const [i, section] of sections.entries()) {
    const top = section.top
    const bottom = sections[i + 1]?.top ?? height
    let content = ''
    for (let y = top; y < bottom; y += 1800) {
      const h = Math.min(1800, bottom - y)
      const png = await page.screenshot({
        fullPage: true, omitBackground: true, clip: { x: 0, y, width, height: h }
      })
      const webp = await sharp(png).webp({ quality: 94, alphaQuality: 100, effort: 5 }).toBuffer()
      content += `<image x="0" y="${y}" width="${width}" height="${h}" xlink:href="data:image/webp;base64,${webp.toString('base64')}"/>
`
    }
    for (const [id, box] of media.entries()) {
      if (box.y < bottom && box.y + box.height > top) content += movingImage(box, animations[box.index], id)
    }
    const localEdges = edges.filter(({ points }) => points[0][1] >= top && points[0][1] < bottom)
    section.svg = snowSvg(width, height, content, localEdges, {
      top: i ? top : hat.top, bottom, hat: i ? '' : hat.svg
    })
  }
  await page.close()
  return sections
}

const browser = await chromium.launch()
try {
  const results = new Map()
  let anchors
  for (const [name, width] of [['desktop', 884], ['mobile', 414]]) {
    const sections = await render(browser, width)
    const targets = sections.map(section => section.anchor)
    if (anchors && JSON.stringify(anchors) !== JSON.stringify(targets)) throw Error('Section mismatch')
    anchors = targets
    for (const [i, section] of sections.entries()) {
      const file = name + (i ? '-' + (i + 1) : '') + '.svg'
      console.log(`${file}: ${Math.round(Buffer.byteLength(section.svg) / 1024)} KiB`)
      results.set(file, section.svg)
    }
  }
  const updated = install ? installWrapper(original, {
    showOriginal: showOriginal === 'true', label: process.env.SNOW_ORIGINAL_LABEL, anchors
  }) : original
  await mkdir(output, { recursive: true })
  if (await readFile(input, 'utf8') !== original) throw Error('README changed during render')
  for (const [file, svg] of results) {
    const dest = join(output, file)
    const temp = dest + '.' + process.pid
    await writeFile(temp, svg, { flag: 'wx' })
    await rename(temp, dest)
  }
  if (updated !== original && markdown !== original) {
    const header = original.split('<!-- readme-snow:source -->')[0]
    for (const [, file] of header.matchAll(/"\.github\/readme-snow\/((?:desktop|mobile)-\d+\.svg)"/g)) {
      if (!results.has(file)) await unlink(join(output, file)).catch(error => {
        if (error.code !== 'ENOENT') throw error
      })
    }
  }
  if (updated !== original) await writeFile(input, updated)
} finally {
  await browser.close()
}

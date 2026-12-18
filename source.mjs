import { Marked } from 'marked'
import sanitize from 'sanitize-html'
import hljs from 'highlight.js'
import { readFile, realpath } from 'node:fs/promises'
import { relative, resolve, sep } from 'node:path'
import sharp from 'sharp'

const start = '<!-- readme-snow:source -->'
const end = '<!-- readme-snow:end -->'

const hidden = '<!-- readme-snow:hidden\n'
const defaultLabel = 'Original README.md'

export function wrap(markdown, { showOriginal = true, label = defaultLabel } = {}) {
  const title = (label.trim() || defaultLabel).replace(/\s+/g, ' ')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const picture = `<picture>
  <source media="(max-width: 640px)" srcset=".github/readme-snow/mobile.svg">
  <img src=".github/readme-snow/desktop.svg" width="100%" alt="README with animated snowfall">
</picture>`
  // Leave Markdown editable even when hidden. Escape comment terminators
  // reversibly, including backslashes already present in the input.
  const body = showOriginal ? markdown :
    hidden + markdown.replace(/--(\\*)(!?>)/g, '--\\$1$2') + '\n-->'
  const marked = [start, '', body, end].join('\n')
  const block = showOriginal
    ? ['<details>', '<summary>' + title + '</summary>', '', marked, '', '</details>'].join('\n')
    : marked
  return [picture, '', block, ''].join('\n')
}

export function source(input) {
  const first = input.indexOf(start)
  const last = input.lastIndexOf(end)
  if (first < 0 && last < 0) return input
  if (first < 0 || last < first || first !== input.lastIndexOf(start) || last !== input.indexOf(end)) {
    throw Error('Expected exactly one pair of readme-snow markers')
  }
  const body = input.slice(first + start.length, last).replace(/^\r?\n\r?\n/, '').replace(/\r?\n$/, '')
  const delimiter = body.startsWith(hidden) ? hidden : hidden.replace('\n', '\r\n')
  if (!body.startsWith(delimiter)) return body
  const close = delimiter.endsWith('\r\n') ? '\r\n-->' : '\n-->'
  if (!body.endsWith(close)) throw Error('Missing end of hidden README')
  return body.slice(delimiter.length, -close.length).replace(/--\\(\\*)(!?>)/g, '--$1$2')
}

// Keep content added above or below the generated block across updates.
export function installWrapper(input, options) {
  const markdown = source(input)
  const next = wrap(markdown, options)
  if (input === markdown) return next
  const before = input.slice(0, input.indexOf(start))
  const after = input.slice(input.lastIndexOf(end) + end.length)
  const opening = before.match(/<picture>\s*<source [^>]+>\s*<img src="\.github\/readme-snow\/desktop\.svg"[^>]*>\s*<\/picture>\s*(<details>\s*<summary>.*<\/summary>\s*)?$/)
  const closing = opening?.[1] ? after.match(/^\s*?<\/details>(?:\r?\n)?/) : after.match(/^(?:\r?\n)?/)
  if (!opening || !closing) throw Error('Unrecognized README Snow wrapper. Check the source markers.')
  return before.slice(0, opening.index) + next + after.slice(closing[0].length)
}

// Only open local images inside the source tree. No browser requests or scripts.
async function imageData(src, root) {
  let bytes
  if (/^https:\/\//i.test(src)) {
    const response = await fetch(src, { signal: AbortSignal.timeout(120000) })
    if (!response.ok) throw Error(`HTTP ${response.status}`)
    bytes = Buffer.from(await response.arrayBuffer())
  } else if (/^data:image\/(png|jpeg|webp|gif);base64,/i.test(src)) {
    bytes = Buffer.from(src.split(',')[1], 'base64')
  } else {
    const path = await realpath(resolve(root, decodeURIComponent(src.split(/[?#]/)[0].replace(/^\//, ''))))
    if (relative(root, path).split(sep)[0] === '..') throw Error('Outside README folder')
    bytes = await readFile(path)
  }
  // Freeze animated media on a reproducible frame. Full media remain in the Markdown.
  const info = await sharp(bytes).metadata()
  if (info.format === 'svg') return 'data:image/svg+xml;base64,' + bytes.toString('base64')
  const png = await sharp(bytes, { page: 0 }).rotate().resize({ width: 2000, withoutEnlargement: true }).png().toBuffer()
  return 'data:image/png;base64,' + png.toString('base64')
}

export async function renderMarkdown(markdown, root) {
  const images = new Map()
  const renderer = {
    code({ text, lang }) {
      const language = lang?.split(/\s/)[0] || 'plaintext'
      const html = hljs.highlight(text, {
        language: hljs.getLanguage(language) ? language : 'plaintext',
        ignoreIllegals: true
      }).value
      return '<pre><code>' + html + '</code></pre>'
    }
  }
  const parser = new Marked({ renderer, gfm: true })
  const html = sanitize(parser.parse(markdown), {
    allowedTags: [...sanitize.defaults.allowedTags, 'img', 'details', 'summary', 'input', 'del', 'kbd'],
    allowedAttributes: {
      '*': ['align'], span: ['class'], a: ['href'], img: ['src', 'alt', 'width', 'height'],
      td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan'], ol: ['start'], input: ['type', 'checked']
    },
    allowedSchemesByTag: { img: ['https', 'data'] },
    allowProtocolRelative: false,
    transformTags: {
      details: () => ({ tagName: 'details', attribs: {} }),
      input: (_, attrs) => ({ tagName: 'input', attribs: { ...attrs, type: 'checkbox' } }),
      img: (tagName, attrs) => {
        if (attrs.src && !images.has(attrs.src)) images.set(attrs.src, null)
        return { tagName, attribs: attrs }
      }
    }
  })
  const queue = [...images.keys()]
  async function worker() {
    while (queue.length) {
      const src = queue.shift()
      try {
        images.set(src, await imageData(src, root))
      } catch (error) {
        console.warn('Using alternate text for', src.slice(0, 100), error.message)
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker))
  return { html, images: [...images] }
}

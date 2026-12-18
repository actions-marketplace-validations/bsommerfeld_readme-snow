// All motion lives inside the SVG image. No JavaScript runs on GitHub.
export function randomSequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

const round = value => Math.round(value * 10) / 10

// Trace opaque ink in each heading. Deep vertical strokes and the spaces between
// letters cannot support a blanket of snow. Each returned segment can.
export function trace(alpha, width, height, left, top, scale) {
  const segments = []
  let edge = []
  function flush() {
    if (edge.length >= 4) segments.push(edge)
    edge = []
  }
  for (let x = 0; x < width; x += scale) {
    let y = 0
    while (y < height && alpha[y * width + x] < 160) y++
    const point = [left + x / scale, top + y / scale]
    if (y === height || Math.abs(point[1] - edge.at(-1)?.[1]) > 2) flush()
    if (y !== height) edge.push(point)
  }
  flush()
  return segments
}

function snowBanks(edges, random) {
  let banks = '', arrivals = ''
  for (const { points, depth } of edges) {
    const phase = random() * 8
    const cap = points.map(([x, y], i) => {
      const taper = Math.min(1, Math.sqrt(Math.min(i, points.length - 1 - i) / depth))
      const drift = .62 + .24 * Math.sin(x / 37 + phase) + .16 * Math.sin(x / 11 + phase / 3) + .12 * random()
      return [x, round(y - depth * taper * drift)]
    })
    const underside = points.slice().reverse().map(([x, y]) => [x, round(y + .35 + random() * .85)])
    const path = [...cap, ...underside].map(p => p.join(',')).join(' ')
    banks += `<polygon points="${path}" fill="url(#ice)"/>`
    banks += `<polyline points="${cap.join(' ')}" fill="none" stroke="var(--rim)" stroke-width=".85"/>`
    // Grains and individual flakes that land, linger and blend into the bank.
    for (let i = 2; i < cap.length - 1; i += 3 + Math.floor(random() * 6)) {
      const [x, y] = cap[i]
      banks += `<circle cx="${x}" cy="${y}" r="${round(.4 + random() * .85)}" fill="var(--rim)"/>`
    }
    for (let i = Math.floor(random() * 40); i < cap.length; i += 50 + Math.floor(random() * 65)) {
      const [x, y] = cap[i]
      const duration = round(4 + random() * 3)
      arrivals += `<circle cx="${x}" cy="${y}" r="${round(.95 + random() * .8)}" fill="var(--rim)" style="animation:land${i % 3} ${duration}s linear -${round(random() * duration)}s infinite"/>`
    }
  }
  return { banks, arrivals }
}

export function snowSvg(width, height, content, edges, { top = 0, bottom = height, hat = '' } = {}) {
  const random = randomSequence(24012)
  const { banks, arrivals } = snowBanks(edges, random)
  let css = '', background = '', foreground = ''
  // Each wind field travels one full tile per cycle. The identical next tile
  // occupies exactly the same pixels at the seam, regardless of document length.
  for (let field = 0; field < 15; field++) {
    const layer = Math.floor(field / 5)
    const size = [1.05, 1.65, 3.9][layer]
    const velocity = [24, 53, 87][layer] * (.78 + random() * .49)
    const pitch = Math.round(670 + random() * 490)
    const count = width * pitch / [12500, 25500, 89000][layer]
    const id = 'wind' + field
    const breeze = (random() - .36) * 55
    const frames = Array.from({ length: 17 }, (_, i) => {
      const t = i / 16
      const x = breeze * Math.sin(t * Math.PI * 4) + (4 + field / 2) * Math.sin(t * Math.PI * 10)
      return `${100 * t}%{transform:translate(${round(x)}px,${round(t * pitch)}px)}`
    })
    css += `@keyframes ${id}{${frames.join('')}}\n`
    let dots = ''
    for (let i = 0; i < count; i++) {
      const radius = round(size * (.44 + random() * .94))
      const x = Math.floor(random() * (width + 60)) - 30
      const y = Math.floor(random() * pitch)
      const opacity = round([.2, .53, .36][layer] * (.5 + random()))
      dots += `<circle cx="${x}" cy="${y}" r="${radius}" opacity="${opacity}"/>`
    }
    const fill = ['var(--far)', 'var(--near)', 'url(#soft)'][layer]
    let stream = `<g fill="${fill}" style="animation:${id} ${round(pitch / velocity)}s linear -${field}s infinite"><defs><g id="${id}">${dots}</g></defs>`
    for (let y = (Math.floor(top / pitch) - 2) * pitch; y <= bottom + 6; y += pitch) {
      stream += `<use xlink:href="#${id}" y="${y}"/>`
    }
    stream += '</g>\n'
    if (layer === 0 || field < 8) background += stream
    else foreground += stream
  }
  for (let i = 0; i < 3; i++) {
    const dx = [-23, 18, -8][i]
    css += `@keyframes land${i}{
      0% {transform:translate(${dx}px,-${130 + i * 19}px);opacity:0}
      13% {opacity:.85}
      31% {transform:translate(${-dx / 2}px,-${68 + i * 10}px)}
      60%,85% {transform:translate(0,0);opacity:1}
      100% {opacity:0}
    }\n`
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${bottom - top}" viewBox="0 ${top} ${width} ${bottom - top}">
<defs>
  <linearGradient id="ice" x2="0" y2="100%">
    <stop stop-color="white"/><stop offset=".6" stop-color="#deeffc"/><stop offset="1" stop-color="#88b3d6"/>
  </linearGradient>
  <radialGradient id="soft">
    <stop stop-color="white"/><stop offset=".48" stop-color="#effaff" stop-opacity=".68"/><stop offset="1" stop-color="#cfe5fc" stop-opacity="0"/>
  </radialGradient>
</defs>
<style>
${css}
:root{--far:#bfd9f3;--near:#f7fdff;--rim:#f8fdff}
.still,.light{display:none}
@media (prefers-color-scheme:light){
  :root{--far:#729bc0;--near:#6595bb;--rim:#82b0d1}
  .light{display:inline}
  .dark{display:none}
  #ice stop:first-child{stop-color:#deeffb}
  #ice stop:nth-child(2){stop-color:#b4d7f0}
  #ice stop:last-child{stop-color:#6797bc}
  #soft stop{stop-color:#6295c2}
}
@media (prefers-reduced-motion:reduce){g,circle{animation:none!important}.motion{display:none}.still{display:inline}}
</style>
${background}
${content}
${banks}
${hat}
${arrivals}
${foreground}
</svg>\n`
}

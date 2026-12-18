export function santaHat(size, first, width) {
  if (size === 'off') return { svg: '', top: 0 }
  if (size === 'large') return fullHat(first, width)
  const { x, y } = first
  const scale = .49
  const left = Math.max(2, Math.min(width - 95 * scale, x - 15 * scale))
  const svg = `<defs>
    <linearGradient id="velvet" x1="0" x2="1" y1=".1" y2=".6">
      <stop stop-color="#901129"/><stop offset=".27" stop-color="#ec263b"/>
      <stop offset=".54" stop-color="#ff5152"/><stop offset=".83" stop-color="#d51933"/>
      <stop offset="1" stop-color="#840d2b"/>
    </linearGradient>
    <linearGradient id="fur" x2=".12" y2="1">
      <stop stop-color="#fff"/><stop offset=".55" stop-color="#fffcf5"/>
      <stop offset="1" stop-color="#b9d1e6"/>
    </linearGradient>
  </defs>
  <g transform="translate(${left} ${y + 3 - 68 * scale}) scale(${scale})">
    <path d="M8 61Q7 34 29 15Q43 1 57 7Q76 12 82 37L74 43Q66 29 53 30Q46 35 58 51Z" fill="url(#velvet)"/>
    <path d="M49 49Q43 29 58 19Q55 27 68 29Q59 26 54 31Q49 36 58 49Z" fill="#970d2c"/>
    <path d="M13 44Q21 17 45 10Q23 24 13 44" fill="#ff8273"/>
    <path d="M9 55Q19 50 35 37Q29 47 23 50L43 44L33 52Z" fill="#b10f2a" opacity=".7"/>
    <path d="M4 54Q3 49 12 49Q15 45 21 46Q31 40 37 42Q45 38 51 39Q62 35 63 44Q67 50 61 54Q55 55 54 55Q44 59 40 57Q31 63 26 62Q20 67 15 66Q6 72 4 64Q0 61 4 54Z" fill="url(#fur)"/>
    <path d="M70 35Q68 30 75 29Q79 25 84 30Q91 29 91 37Q96 43 90 47Q87 53 81 50Q74 54 71 47Q64 44 70 35Z" fill="url(#fur)"/>
    <ellipse cx="78" cy="33" rx="6" ry="3" fill="white"/>
  </g>`
  return { svg, top: 0 }
}

export function movingImage(box, item, id) {
  const { x, y, width, height, radius } = box
  const bounds = `x="${x}" y="${y}" width="${width}" height="${height}"`
  return `<clipPath id="frame${id}"><rect ${bounds} rx="${radius}"/></clipPath>
  <g clip-path="url(#frame${id})">
    ${radius ? `<rect ${bounds} fill="#e6f2fc"/>` : ''}
    <image class="motion" ${bounds} xlink:href="${item.animation}"/>
    <image class="still" ${bounds} xlink:href="${item.poster}"/>
  </g>`
}

// Grow the viewBox upwards instead of moving the README or its section links.
function fullHat(first, canvasWidth) {
  const x = Math.max(0, first.x)
  const width = Math.min(first.width, canvasWidth - x)
  const base = first.y + (first.text ? Math.min(3, first.height * .07) : 0)
  const height = Math.min(width * .65, width * .41 + 62)
  const top = base - height
  const sx = width / 400
  const sy = height / 240
  const svg = `<defs>
    <linearGradient id="velvet" x1=".1" y1=".1" x2=".8" y2=".84">
      <stop stop-color="#ff7363"/><stop offset=".32" stop-color="#fa3945"/>
      <stop offset=".7" stop-color="#d31536"/><stop offset="1" stop-color="#850d2a"/>
    </linearGradient>
    <linearGradient id="fold" x1=".25" y1="0" x2=".85" y2="1">
      <stop stop-color="#ff524f"/><stop offset=".45" stop-color="#ec263e"/>
      <stop offset="1" stop-color="#9c0e2b"/>
    </linearGradient>
    <linearGradient id="fur" x2="0" y2="1">
      <stop stop-color="#fff"/><stop offset=".44" stop-color="#fffdf7"/>
      <stop offset=".82" stop-color="#e0edf7"/><stop offset="1" stop-color="#9fbdd7"/>
    </linearGradient>
    <radialGradient id="puff" cx=".32" cy=".2" r=".82">
      <stop stop-color="#fff"/><stop offset=".58" stop-color="#fffcf5"/>
      <stop offset=".88" stop-color="#dbeaf8"/><stop offset="1" stop-color="#a1bbd5"/>
    </radialGradient>
  </defs>
  <g id="santa-hat" transform="translate(${x} ${top}) scale(${sx} ${sy})">
    <path d="M12 222C18 173 45 148 79 116C110 88 168 14 237 7C287 2 326 28 337 84C343 117 335 128 356 155Q375 179 384 218Z" fill="url(#velvet)"/>
    <path d="M34 186C66 134 165 44 216 27C141 70 127 129 34 186Z" fill="#ff9480" opacity=".29"/>
    <path d="M22 208Q49 191 86 177C111 168 136 153 152 134C142 160 110 181 94 189Q151 173 188 178Q110 192 81 215Z" fill="#a70c29" opacity=".56"/>
    <path d="M153 200C197 177 233 165 277 129Q275 149 301 154Q256 164 238 182Q288 167 327 178C285 179 258 201 235 215Z" fill="#720c2c" opacity=".52"/>
    <path d="M257 53Q272 102 250 129Q280 101 334 113L338 82Z" fill="#740c29" opacity=".82"/>
    <path d="M216 12C291 -17 363 24 373 119L344 136C316 99 300 94 275 85C260 79 254 62 258 45Q246 22 216 12Z" fill="url(#fold)"/>
    <path d="M237 7C284 0 339 14 359 75C324 22 292 21 237 7Z" fill="#ff9681" opacity=".58"/>
    <path d="M266 52Q279 80 325 83Q280 70 266 52Z" fill="#ff7865" opacity=".64"/>
    <path d="M7 208Q9 189 33 192Q42 186 59 190Q93 183 130 187Q165 180 198 186Q244 178 269 185Q314 181 333 188Q364 184 384 193L392 219L13 222Z" fill="#670927" opacity=".46"/>
    <path d="M0 217Q0 201 14 198Q24 190 44 193Q56 188 76 191Q90 187 107 190Q122 185 144 188Q167 184 184 187Q202 183 223 187Q248 182 269 188Q296 185 314 190Q339 187 356 192Q376 189 385 198Q400 198 400 217Q400 235 384 237Q365 242 345 237Q316 241 300 237Q276 241 255 237Q224 242 196 237Q172 241 146 237Q119 241 87 237Q60 241 44 237Q26 241 17 237Q0 237 0 217Z" fill="url(#fur)"/>
    <path d="M8 212Q21 194 51 199Q124 187 239 193Q184 196 150 196Q114 202 86 201Q13 204 8 212" fill="white"/>
    <g transform="translate(354 132) scale(${Math.min(1, sy/sx)} ${Math.min(1, sx/sy)})">
      <circle cx="-3" cy="7" r="37" fill="#660d24" opacity=".25"/>
      <path d="M-39 1Q-44 -9 -34 -15Q-34 -28 -21 -29Q-17 -41 -5 -37Q4 -44 13 -36Q26 -40 30 -26Q42 -22 38 -10Q47 0 39 9Q41 21 30 25Q27 38 14 36Q5 45 -6 38Q-17 42 -24 32Q-37 33 -36 19Q-45 12 -39 1Z" fill="url(#puff)"/>
      <path d="M-30 -10Q-27 -25 -18 -23Q-13 -34 0 -29Q12 -34 18 -25Q-12 -26 -30 -10" fill="white"/>
    </g>
  </g>`
  return { svg, top: Math.min(0, Math.floor(top - 18)) }
}

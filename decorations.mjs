// The brim rests on the first visible ink, including centered headings.
export function santaHat(size, x, y, width) {
  if (size === 'off') return ''
  const scale = size === 'large' ? .85 : .49
  const left = Math.max(2, Math.min(width - 95 * scale, x - 15 * scale))
  return `<defs>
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

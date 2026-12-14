const $ = id => document.getElementById(id)
const glyphs = {}, loads = new Map()
const words = $('words')
let times = 9, leading = 2, faint = 2, page = 0, revision = 0

let paired = false, pairGuides = 1, pairTraces = 1

function options(id, values, selected, change, enabled = true) {
  $(id).replaceChildren(...values.map(n => {
    const button = document.createElement('button')
    button.textContent = id === 'mode' || id === 'times' ? n : id === 'leading' && !paired ? `前 ${n} 格` : `${n} 格`
    button.disabled = !enabled
    button.setAttribute('aria-pressed', enabled && n === selected)
    button.onclick = () => { change(n); render() }
    return button
  }))
}

function load(char) {
  const key = char.codePointAt(0) >> 8
  if (!loads.has(key)) loads.set(key, new Promise(resolve => {
    const script = document.createElement('script')
    script.src = `data/${key}.js`
    script.onload = script.onerror = () => resolve()
    document.head.append(script)
  }))
  return loads.get(key)
}

// Place each number near its stroke's starting point, keeping labels apart.
function numbers(starts) {
  const placed = []
  return starts.map(([x,y],i) => {
    const cx = 512 + .84*(x-512), cy = 512 + .84*(384-y)
    let best, cost = Infinity
    for (let a=0; a<16; a++) {
      for (let r=67; r<500; r+=30) {
        const u = cx - r*Math.cos(a*Math.PI/8), v = cy - r*Math.sin(a*Math.PI/8)
        if (Math.min(u,v,1024-u,1024-v)<60) continue
        const score = r + a + placed.reduce((s,[p,q]) => s + 10*Math.max(0,125-Math.hypot(u-p,v-q)),0)
        if (score<cost) { cost=score; best=[u,v] }
      }
    }
    const [u,v] = best || [cx,cy]
    placed.push([u,v])
    return `<path d="M${u} ${v}L${cx} ${cy}" stroke="#c34131" stroke-width="9"/><text x="${u}" y="${v+40}" text-anchor="middle" font-family="Arial" font-size="${i<9?132:110}" font-weight="bold" fill="#be3627" stroke="white" stroke-width="22" paint-order="stroke">${i+1}</text>`
  }).join('')
}

function row(char, repetitions, guideCount, traces) {
  const data = glyphs[char]
  const guides = data ? guideCount : 0
  const shape = data ? `<g transform="translate(512 512) scale(.84 -.84) translate(-512 -384)">${data[0].map(d=>`<path d="${d}"/>`).join('')}</g>`
    : `<text x="512" y="818" text-anchor="middle" font-size="820" font-family="Kaiti SC,serif">${char}</text>`
  const labels = guides ? numbers(data[1]) : ''
  let html = '<div class="row">'
  for (let i=0; i<=repetitions; i++) {
    const color = !i ? '#202c29' : i<=guides ? '#b7bdbb' : '#efc4bf'
    html += `<svg viewBox="0 0 1024 1024" fill="${color}">
      <path d="M512 0V1024M0 512H1024" stroke="#e4a59d" stroke-width="8" stroke-dasharray="43 32"/>
      <rect x="5" y="5" width="1014" height="1014" fill="none" stroke="#d6796e" stroke-width="11"/>
      ${i<=guides+traces ? shape : ''}${i && i<=guides ? labels : ''}</svg>`
  }
  return html + '</div>'
}

function show(index) {
  const sheets = [...$('pages').children]
  page = Math.max(0, Math.min(index,sheets.length-1))
  sheets.forEach((sheet,i)=>sheet.hidden = i!==page)
  document.querySelector('output').textContent = `${page+1} / ${sheets.length}`
  $('prev').disabled = !page
  $('next').disabled = page>=sheets.length-1
}

function poemHeading(menu) {
  const [title, author] = menu.selectedOptions[0].text.split(/\s*·\s*/)
  const length = menu.value.length / 4
  const marks = ['，', title === '相思' ? '？' : '。', '，', '。']
  if (['春晓','秋浦歌（其十五）','泊船瓜洲','回乡偶书（其一）','凉州词（其一）'].includes(title)) marks[3] = '？'
  if (['咏柳','清明'].includes(title)) marks[2] = '？'
  const verse = marks.map((mark,i)=>menu.value.slice(i*length,(i+1)*length)+mark).join('')
  return `<div class="credit"><strong>《${title}》</strong> ${author}</div><div class="verse">${verse}</div>`
}

async function render() {
  const version = ++revision
  const chars = words.value.match(/[\p{Unified_Ideograph}〇]/gu) || []
  $('count').textContent = chars.length + ' 字'
  const isSeven = chars.length === 28
  const pairTimes = isSeven ? 5 : 4
  const modes = ['每行一字', `每行两字 · 各 ${pairTimes} 次`]
  options('mode', modes, modes[Number(paired)], mode => {
    paired = mode === modes[1]
    page = 0
  })
  $('repeat').hidden = $('order').hidden = $('trace').hidden = paired
  if (paired) {
    options('leading',[0,1,2],pairGuides,n=>pairGuides=n)
    options('faint',[0,1,2],pairTraces,n=>pairTraces=n)
  } else {
    options('times',[5,6,7,8,9,10],times,n=>times=n)
    options('leading',[1,2,3],leading,n=>leading=n,$('order').checked)
    const available = times - ($('order').checked ? leading : 0)
    faint = Math.min(faint,available)
    options('faint',[1,2,3].slice(0,available),faint,n=>faint=n,$('trace').checked)
  }
  const repetitions = paired ? pairTimes : times
  const guides = paired ? pairGuides : ($('order').checked ? leading : 0)
  const traces = paired ? pairTraces : ($('trace').checked ? faint : 0)
  $('print').disabled = true
  await Promise.all([...new Set(chars)].map(load))
  if (version !== revision) return
  const missing = [...new Set(chars.filter(c=>!glyphs[c]))]
  $('notice').textContent = missing.length ? '以下汉字使用系统字体，无法标注笔顺。'+missing.join('、') : ''
  const compact = paired && isSeven
  const size = compact ? 7.2 : paired ? 8.2 : Math.min(10.6,85.5/(times+1))
  const perPage = compact ? 28 : Math.floor(105/(size+1.65)) * (paired ? 2 : 1)
  const total = Math.ceil(chars.length/perPage)
  $('pages').classList.toggle('compact',compact)
  $('pages').style.setProperty('--size',size+'cqw')
  const poem = poemMenus.find(menu => menu.value)
  const poemHeader = poem ? poemHeading(poem) : ''
  $('pages').innerHTML = Array.from({length:total},(_,i)=>{
    const pageChars = chars.slice(i*perPage,(i+1)*perPage)
    const heading = poemHeader || `<strong class="page-words">${pageChars.join('')}</strong>`
    return `<article>
      <div class="heading">${heading}<span class="fields">姓名 _________　 日期 _________</span></div>
      <div class="${paired ? 'pairs' : 'single'}">
        ${pageChars.map(c=>row(c,repetitions,guides,traces)).join('')}
      </div>
      <footer>—　${i+1} / ${total}　—</footer></article>`
  }).join('') || '<article><div class="heading">请输入汉字以生成字帖</div></article>'
  show(page)
  $('print').disabled = !chars.length
}
const poemMenus = [$('five'), $('seven')]
for (const menu of poemMenus) {
  menu.onchange = () => {
    for (const other of poemMenus) if (other !== menu) other.selectedIndex = 0
    paired = true
    pairTraces = menu === $("seven") ? 2 : 1
    words.value = menu.value
    page = 0
    render()
  }
}
words.oninput = () => {
  for (const menu of poemMenus) if (words.value !== menu.value) menu.selectedIndex = 0
  page = 0
  render()
}
$('clear').onclick = () => { words.value=''; words.focus(); words.oninput() }
$('reset').onclick = () => {
  paired=false
  pairGuides=pairTraces=1
  page=0
  times=9
  leading=faint=2
  $('order').checked=$('trace').checked=true
  render()
}
$('order').onchange=$('trace').onchange=render
$('prev').onclick=()=>show(page-1)
$('next').onclick=()=>show(page+1)
$('print').onclick=()=>window.print()
render()

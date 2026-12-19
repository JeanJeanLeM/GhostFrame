// Renders the app icons (PNG) from the SVG sources, so their edges come from
// the vector renderer, not from a background removal.
// Usage, from the repository root: node design/scripts/render-icons.cjs
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')

const root = path.resolve(__dirname, '../..')
const jobs = [
  // full-bleed tile: the OS applies its own mask (Android maskable, iOS corners)
  { src: 'design/source/app-icon.svg', out: 'public/ghost-frame-icon-512.png', size: 512 },
  { src: 'design/source/app-icon.svg', out: 'public/ghost-frame-icon-192.png', size: 192 },
  // rounded tile on transparency for browser tabs
  { src: 'public/favicon.svg', out: 'public/ghost-frame-icon-32.png', size: 32 },
]

;(async () => {
  const browser = await chromium.launch()
  for (const job of jobs) {
    const page = await browser.newPage({ viewport: { width: job.size, height: job.size } })
    const data = fs.readFileSync(path.join(root, job.src)).toString('base64')
    await page.setContent(
      `<body style="margin:0"><img src="data:image/svg+xml;base64,${data}" width="${job.size}" height="${job.size}" style="display:block"></body>`,
    )
    await page.screenshot({ path: path.join(root, job.out), omitBackground: true })
    await page.close()
    console.log(`${job.out} (${job.size}px)`)
  }
  await browser.close()
})()

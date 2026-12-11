#!/usr/bin/env node
// 只校验字面量本地引用和需求页元信息，不发网络请求；运行时拼出的地址留给浏览器验证。
import { readFile, readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createContentLoader, createMarkdownRenderer, resolveConfig } from 'vitepress'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const docs = path.join(root, 'docs')
const publicDir = path.join(docs, 'public')
const config = await resolveConfig(docs, 'build', 'production')
const markdown = await createMarkdownRenderer(docs, {}, config.site.base)
const failures = new Set()
let references = 0
let prototypes = 0

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = await Promise.all(entries.filter(entry => !entry.name.startsWith('.')).map(entry => {
    const file = path.join(directory, entry.name)
    return entry.isDirectory() ? walk(file) : [file]
  }))
  return files.flat()
}
async function exists(file) {
  try { return (await stat(file)).isFile() } catch { return false }
}
function fail(file, message) {
  failures.add(`${path.relative(root, file)}: ${message}`)
}
function localReference(value) {
  const url = value.trim().replaceAll('&amp;', '&')
  if (!url || /^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(url) || /\$\{|\{\{|<%|\+\s*\w/.test(url)) return null
  try { return decodeURIComponent(url.split(/[?#]/)[0]) } catch { return url.split(/[?#]/)[0] }
}
async function check(file, value, source = 'document') {
  const url = localReference(value)
  if (!url) return
  references++
  const absolute = url.startsWith('/')
  const candidates = []
  if (source === 'public') {
    const destination = absolute ? path.join(publicDir, url) : path.resolve(path.dirname(file), url)
    candidates.push(destination, path.join(destination, 'index.html'))
  } else {
    const destination = absolute ? path.join(docs, url) : path.resolve(path.dirname(file), url)
    candidates.push(destination, destination + '.md', path.join(destination, 'index.md'))
    if (destination.endsWith('.html')) candidates.push(destination.slice(0, -5) + '.md')
    if (absolute) candidates.push(path.join(publicDir, url), path.join(publicDir, url, 'index.html'))
  }
  if (!(await Promise.all(candidates.map(exists))).some(Boolean)) fail(file, `missing local ${source === 'public' ? 'resource/link' : 'link'}: ${value}`)
}
async function cssReferences(file, source, kind) {
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, '')
  for (const match of clean.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]*))\s*\)/gi)) {
    await check(file, match[1] ?? match[2] ?? match[3], kind)
  }
  for (const match of clean.matchAll(/@import\s+["']([^"']+)["']/gi)) await check(file, match[1], kind)
}
async function htmlReferences(file, source, kind) {
  // 先去掉脚本正文，避免把 JS 字符串当成标签；保留 <script src>。
  const clean = source.replace(/<!--[\s\S]*?-->/g, '').replace(/(<script\b[^>]*>)[\s\S]*?<\/script\s*>/gi, '$1</script>')
  for (const tag of clean.matchAll(/<[a-z][\w:-]*\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)) {
    for (const attr of tag[0].matchAll(/\s(href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
      await check(file, attr[2] ?? attr[3] ?? attr[4], kind)
    }
    for (const attr of tag[0].matchAll(/\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) await cssReferences(file, attr[1] ?? attr[2], kind)
  }
  for (const style of clean.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)) await cssReferences(file, style[1], kind)
  for (const entry of clean.matchAll(/\bwithBase\(\s*(['"])(.*?)\1\s*\)/g)) await check(file, entry[2], kind)
}
async function tokensReferences(file, tokens) {
  for (const token of tokens) {
    if (token.type === 'link_open') await check(file, token.attrGet('href') || '')
    if (token.type === 'image') await check(file, token.attrGet('src') || '')
    if (token.type === 'html_inline' || token.type === 'html_block') await htmlReferences(file, token.content, 'document')
    if (token.children) await tokensReferences(file, token.children)
  }
}

const markdownFiles = (await walk(docs)).filter(file => file.endsWith('.md') && !file.startsWith(publicDir + path.sep))
const loader = createContentLoader('**/*.md', { includeSrc: true })
for (const file of markdownFiles) {
  let page
  try { [page] = await loader.load([file]) } catch (error) { fail(file, `invalid frontmatter: ${error.message}`); continue }
  const fm = page.frontmatter
  const topic = /^(?!\.\.)[^/\\]+[/\\]index\.md$/.test(path.relative(path.join(docs, 'requirements'), file))
  if (topic || fm.kind === 'requirement') {
    for (const key of ['kind', 'title', 'date']) {
      if (fm[key] == null || String(fm[key]).trim() === '') fail(file, `missing frontmatter field: ${key}`)
    }
    if (fm.kind !== 'requirement') fail(file, 'kind must be requirement')
    if (!(fm.date instanceof Date) && !/^\d{4}-\d{2}-\d{2}$/.test(String(fm.date ?? ''))) fail(file, 'date must use YYYY-MM-DD')
    if (!Array.isArray(fm.prototypeEntries)) fail(file, 'prototypeEntries must be an array (use [] when there is no prototype)')
    for (const entry of Array.isArray(fm.prototypeEntries) ? fm.prototypeEntries : []) {
      prototypes++
      for (const key of ['title', 'path', 'surface', 'capability']) if (typeof entry?.[key] !== 'string' || !entry[key].trim()) fail(file, `prototypeEntries missing string field: ${key}`)
      if (typeof entry?.path === 'string') {
        if (!entry.path.startsWith('/prototypes/')) fail(file, `prototype path must start with /prototypes/: ${entry.path}`)
        await check(file, entry.path, 'public')
      }
    }
  }
  const content = page.src.replace(/^---\s*\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '')
  await tokensReferences(file, markdown.parse(content, {}))
}
let scanned = 0
for (const file of await walk(publicDir)) {
  if (!/\.(html?|css)$/i.test(file)) continue
  scanned++
  const source = await readFile(file, 'utf8')
  if (/\.css$/i.test(file)) await cssReferences(file, source, 'public')
  else await htmlReferences(file, source, 'public')
}
console.log(`Checked ${markdownFiles.length} Markdown pages, ${prototypes} prototype entries, ${scanned} HTML/CSS files, ${references} local references.`)
if (failures.size) {
  console.error([...failures].sort().join('\n'))
  console.error(`Failed: ${failures.size} invalid references or metadata fields.`)
  process.exitCode = 1
} else console.log('All local links, literal resources and requirement metadata passed.')

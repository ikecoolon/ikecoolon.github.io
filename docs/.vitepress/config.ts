import { defineConfig } from 'vitepress'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import matter from 'gray-matter'

const requirementsDirectory = fileURLToPath(new URL('../requirements/', import.meta.url))
const requirementLinks = readdirSync(requirementsDirectory, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && existsSync(`${requirementsDirectory}/${entry.name}/index.md`))
  .map(entry => {
    const { data } = matter(readFileSync(`${requirementsDirectory}/${entry.name}/index.md`, 'utf8'))
    return { text: data.title, link: `/requirements/${entry.name}/`, date: String(data.date), kind: data.kind }
  })
  .filter(entry => entry.kind === 'requirement')
  .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  .map(({ text, link }) => ({ text, link }))

export default defineConfig({
  base: '/',
  lang: 'zh-CN',
  title: '跨年服务接龙',
  lastUpdated: true,
  // public/ 下的静态原型是独立页面，不在 VitePress 路由中。
  ignoreDeadLinks: [/^\/prototypes\/.+\.html(?:[?#].*)?$/],
  themeConfig: {
    nav: [
      { text: '首页', link: '/' },
      { text: '需求专题', link: '/requirements/' },
      { text: '原型目录', link: '/prototypes/' },
      { text: '规范', link: '/rules/' }
    ],
    sidebar: {
      '/requirements/': [{ text: '需求专题', link: '/requirements/', collapsed: false, items: requirementLinks }],
      '/rules/': [{ text: '规范', items: [
        { text: '规则说明', link: '/rules/' },
        { text: 'PRD 写法', link: '/rules/prd' },
        { text: '原型维护', link: '/rules/prototype' }
      ] }]
    },
    search: { provider: 'local', options: { locales: { root: { translations: {
      button: { buttonText: '搜索文档', buttonAriaLabel: '搜索文档' },
      modal: { noResultsText: '没有找到相关结果', resetButtonTitle: '清空搜索', displayDetails: '显示详情',
        footer: { selectText: '选择', navigateText: '切换', closeText: '关闭' } }
    } } } } },
    outline: { level: [2, 4], label: '本页目录' },
    lastUpdated: { text: '上次更新' },
    docFooter: { prev: '上一篇', next: '下一篇' },
    darkModeSwitchLabel: '外观',
    lightModeSwitchTitle: '切换到浅色模式',
    darkModeSwitchTitle: '切换到深色模式',
    sidebarMenuLabel: '菜单',
    returnToTopLabel: '返回顶部'
  }
})

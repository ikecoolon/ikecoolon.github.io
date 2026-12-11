import { createContentLoader } from 'vitepress'

export default createContentLoader('requirements/*/index.md', {
  transform(pages) {
    return pages
      .filter(page => page.frontmatter.kind === 'requirement')
      .map(page => ({ path: page.url, frontmatter: page.frontmatter }))
  }
})

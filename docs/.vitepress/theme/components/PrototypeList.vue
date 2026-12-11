<template>
  <div class="prototype-list">
    <section v-for="group in groups" :key="group.id" class="prototype-group">
      <h2>{{ group.surface }} · {{ group.capability }}</h2>
      <ul>
        <li v-for="entry in group.entries" :key="entry.path">
          <a :href="withBase(entry.path)" target="_blank" rel="noopener noreferrer">{{ entry.title }}</a>
        </li>
      </ul>
      <p class="related">
        相关需求：
        <a v-for="item in group.requirements" :key="item.path" :href="withBase(item.path)">{{ item.title }}</a>
      </p>
    </section>
    <p v-if="!groups.length">暂无已关联需求的原型。</p>
  </div>
</template>

<script>
import { withBase } from 'vitepress'
import { data as pages } from '../data/requirements.data'
export default {
  name: 'PrototypeList',
  computed: {
    groups() {
      const groups = new Map()
      pages.forEach(page => {
        const entries = page.frontmatter.prototypeEntries || []
        entries.forEach(entry => {
          const id = [entry.surface, entry.capability].join('/')
          if (!groups.has(id)) {
            groups.set(id, {
              id,
              surface: entry.surface,
              capability: entry.capability,
              entries: [],
              requirements: [],
              latestDate: 0
            })
          }
          const group = groups.get(id)
          if (!group.entries.some(item => item.path === entry.path)) {
            group.entries.push({ title: entry.title, path: entry.path })
          }
          if (!group.requirements.some(item => item.path === page.path)) {
            group.requirements.push({ title: page.frontmatter.title, path: page.path })
          }
          group.latestDate = Math.max(group.latestDate, new Date(page.frontmatter.date).getTime() || 0)
        })
      })
      return Array.from(groups.values()).sort((a, b) => b.latestDate - a.latestDate)
    }
  },
  methods: { withBase }
}
</script>

<style scoped>
.prototype-group {
  border-bottom: 1px solid #eaecef;
  padding: 0.4rem 0 1rem;
}

.prototype-group h2 {
  font-size: 1.15rem;
}

.prototype-group ul {
  margin: 0.5rem 0;
}

.related {
  color: #666;
  font-size: 0.9rem;
  margin: 0.4rem 0 0;
}

.related a {
  margin-right: 0.8rem;
}
</style>

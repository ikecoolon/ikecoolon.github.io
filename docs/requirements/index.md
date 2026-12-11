---
title: 需求专题
---

<script setup>
import { withBase } from 'vitepress'
import { data as pages } from '../.vitepress/theme/data/requirements.data'

const sorted = [...pages].sort((a, b) => new Date(b.frontmatter.date) - new Date(a.frontmatter.date))
</script>

# 需求专题

<ul>
  <li v-for="page in sorted" :key="page.path">
    <a :href="withBase(page.path)">{{ page.frontmatter.title }}</a>
  </li>
</ul>

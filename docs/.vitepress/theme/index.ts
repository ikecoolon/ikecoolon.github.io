import type { Theme } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import './custom.css'
import PrototypeList from './components/PrototypeList.vue'
import HtmlPreview from './components/HtmlPreview.vue'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('PrototypeList', PrototypeList)
    app.component('HtmlPreview', HtmlPreview)
  }
} satisfies Theme

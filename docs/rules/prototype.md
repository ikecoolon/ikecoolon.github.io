# 原型维护

## 目录与复用

原型放在 `docs/public/prototypes/<能力>/`，为纯静态 HTML/JS，无构建。一个能力可包含多个页面、脚本和资源；后续需求继续修改同一能力的原型，不按轮次复制。

## 页面内容

- 只使用虚构数据，不放真实名单、联系方式或题库。
- 展示与评审相关的结构和可操作流程；业务规则写在 PRD。
- 对关键操作给出必要的正常与异常反馈，例如空态、校验和失败重试。

## 路径

原型内部的脚本、样式、图片和页面导航只使用相对路径。新增或调整入口时同步维护 PRD 的 `prototypeEntries`。

在 Markdown 中链接原型时使用 `withBase` 并设置 `target`，避免静态页面被文档站点的客户端导航接管：

```md
<script setup>
import { withBase } from 'vitepress'
</script>

<a :href="withBase('/prototypes/能力/页面.html')" target="_blank" rel="noopener">打开原型</a>
```

## 修改后检查

运行 `pnpm docs:check` 和 `pnpm docs:build`，再核对 PRD 入口能打开目标页面，页面内导航、脚本与资源能加载，关键交互能走通。

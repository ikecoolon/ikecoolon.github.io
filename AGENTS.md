# 跨年服务接龙 · 原型分支

本分支只放"跨年服务接龙"活动的静态交互原型，不承载其他产品的资料。

## 资料边界

- 本仓库公开。原型只用虚构名单和虚构题目（`service-chain/shared/data.js`）。
- 真实名单、家庭关系、活动方案和题库只放在私有仓库 `ikecoolon/new-year-service-chain`，不得复制到本仓库。
- 规则以私有仓库的 `docs/活动方案.md` 为准；规则改动先改方案，再改原型。
- 本分支不发布到 GitHub Pages，也不运行仓库根目录下其他产品的部署脚本。

## 原型

- `service-chain/` 为纯 HTML/JS，无构建。本地用 `npx serve service-chain` 打开。
- 控制台写状态到 `localStorage` 并通过 `BroadcastChannel` 同步；展示窗只读。
- 查询页由控制台"下载查询页"生成，数据写在页面里；真实数据生成的查询页只临时上传到个人服务器，不提交到本仓库。

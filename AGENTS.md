# 跨年服务接龙 · 文档站分支

本分支只放"跨年服务接龙"活动的需求文档与静态交互原型，不承载其他产品的资料。

## 资料边界

- 本仓库公开。原型只用虚构名单和虚构题目（`docs/public/prototypes/service-chain/shared/data.js`）。
- 真实名单、家庭关系、活动方案和题库只放在私有仓库 `ikecoolon/new-year-service-chain`，不得复制到本仓库。
- 本分支不发布到 GitHub Pages，也不运行仓库根目录下其他产品的部署脚本。

## 文档站

- VitePress 站点，源文件在 `docs/`。本地 `pnpm docs:dev` 打开 `http://localhost:8080/`。
- PRD `docs/requirements/service-chain/index.md` 是产品规则与后续测试覆盖的唯一依据；规则改动先改 PRD，再改原型。
- 私有仓库的《活动方案》为阶段性结果，不再更新。
- 写作约定见 `docs/rules/`。
- 改动后运行 `pnpm docs:check` 和 `pnpm docs:build`。

## 原型

- `docs/public/prototypes/service-chain/` 为纯 HTML/JS，无构建，只用相对路径。站点启动后从 `/prototypes/service-chain/console.html` 等地址打开。
- 控制台写状态到 `localStorage` 并通过 `BroadcastChannel` 同步；展示窗只读。
- 查询页由控制台"下载查询页"生成，数据写在页面里；真实数据生成的查询页只临时上传到个人服务器，不提交到本仓库。

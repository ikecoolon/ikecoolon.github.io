# 跨年服务接龙

需求文档与静态交互原型，基于 VitePress。

```sh
pnpm install
pnpm docs:dev     # http://localhost:8080/，启动前释放 8080 端口
pnpm docs:check   # 校验本地链接与需求页元信息
pnpm docs:build
```

需求文档：`docs/requirements/service-chain/index.md`。

原型在 `docs/public/prototypes/service-chain/`，开发服务器启动后直接打开：

| 页面 | 用途 |
|---|---|
| `/prototypes/service-chain/console.html` | 主持人控制台：名单、PK、指定卡、生成接龙、揭晓、搜索、查询链接 |
| `/prototypes/service-chain/display.html` | 展示窗：通过 Zoom 共享给所有人 |
| `/prototypes/service-chain/lookup.html` | 查询页模板：控制台"下载查询页"时把结果写进页面，生成可单独上传的 `index.html` |

在控制台点"打开展示窗"，把展示窗拖到副屏全屏。数据均为虚构，见 `docs/public/prototypes/service-chain/shared/data.js`。

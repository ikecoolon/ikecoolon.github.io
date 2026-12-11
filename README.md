# 跨年服务接龙 · 原型

```sh
npx serve service-chain
```

打开 `http://localhost:3000/console.html`，在控制台点"打开展示窗"，把展示窗拖到副屏全屏。

| 页面 | 用途 |
|---|---|
| `console.html` | 主持人控制台：名单、PK、指定卡、生成接龙、揭晓、搜索、查询链接 |
| `display.html` | 展示窗：通过 Zoom 共享给所有人 |
| `lookup.html` | 查询页模板：控制台"下载查询页"时把结果写进页面，生成可单独上传的 `index.html` |

数据均为虚构，见 `service-chain/shared/data.js`。

# PRD 写法

## 一个专题一个入口

每个需求专题使用 `docs/requirements/<稳定专题名>/index.md`。专题页描述**最新设计**；后续改动直接修改该页，不另存历轮副本。

## 默认骨架

1. **原型入口**：放在标题下方，列出各入口页面。
2. **问题与目标**：谁在什么场景遇到什么问题，本轮希望改变什么。
3. **本轮内容**：涉及的页面和要实现的功能。
4. **关键场景与规则**：围绕用户操作写触发条件、页面反馈、数据或状态变化，重要异常写在相关规则旁。

内容较多时可按场景分节，必要时加入表格或附录。尚无产品答案的问题标为“产品待定”。文字与原型冲突时，先核实设计意图，再同步修改两处。

## 事实与推断

- 区分已核实的事实、已确认的设计和待核对的推断，不把推断写成结论。
- 规则写清条件、结果和关键例外；原型演示页面结构与交互，不以截图代替规则。

## 页面元信息

需求页在最上方填写 frontmatter，站点据此生成需求列表和原型目录：

```yaml
---
kind: requirement
title: "专题标题"
date: 2026-12-11
prototypeEntries:
  - title: "入口名称"
    path: /prototypes/能力/页面.html
    surface: 端或角色
    capability: 能力
---
```

- `kind` 固定为 `requirement`；`title` 与正文标题一致；`date` 使用 `YYYY-MM-DD`。
- `prototypeEntries` 每项都填写 `title`、`path`、`surface`、`capability`。`path` 从 `/prototypes/` 开始，对应文件必须存在于 `docs/public/` 中；没有原型时写 `[]`。
- 原型目录按 `surface · capability` 分组，直接显示这两个字段的值。

文档间链接使用相对 Markdown 路径，如 `../rules/prototype.md`。

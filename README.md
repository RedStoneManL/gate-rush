# GateRush

数字突围：左右移动、自动射击，通过数字门与肉鸽强化成长的浏览器游戏。此仓库从 V18 发布包恢复，作为后续开发的源码入口。接手开发请先阅读 [docs/HANDOFF.md](docs/HANDOFF.md)。

## 本地运行

需要 Node.js 24 或更高版本；静态预览使用 Python 3。没有第三方 npm 依赖，无需安装依赖。

```bash
npm run serve
# 浏览器打开 http://localhost:8080
npm run build
npm test
```

`dist/` 是可编辑的模块源码与网页资源，不是应当删除的构建缓存。`npm run build` 生成可双击打开的 `offline/GateRush.html`；修改游戏后须重新生成并测试。

GitHub 提交不会自动更新原在线游戏。已有 Sites 部署继续独立运行；需要更新线上版本时明确选择发布步骤，勿将新仓库当作已连接的自动部署源。

当前可玩版本：V18「军团齐射」。打开 offline/GateRush.html 即可离线游玩。人数火力与超杀整理见 [README_V18.md](README_V18.md)，命中与武器反馈见 [README_V17.md](README_V17.md)，超杀规则见 [README_V16.md](README_V16.md)，正式战斗与成长沿用 [README_V14.md](README_V14.md)。

## 当前设计基线（2026-11-04 修订）

**固定且上升的生存压力 + 多种可行构筑 + 玩家决策和随机机会；割草是强构筑领先压力的结果，不保送每局成型。**

V14 已整改免费多武器、通用收割和全武器自动升级，并加入击杀经济及路线收益。后期平衡仍在验证，详见 [V14 经济与难度记录](docs/V14_BALANCE.md)。

- [设计原则与验收要求](DESIGN_PRINCIPLES.md)
- [研究依据与边界](docs/SURVIVOR_RESEARCH_2026-10-24.md)
- [V13 冲突审计与整改顺序](docs/V13_DESIGN_AUDIT.md)
- [项目工作约束](AGENTS.md)

后续开发从设计基线开始，不把历史实现参数当成必须维持的设计目标。

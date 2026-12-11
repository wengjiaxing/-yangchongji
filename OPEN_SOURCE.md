# 🧩 开源代码骨架调研（Cocos Creator 正式版用）

> 调研日期：2026-12-08
> 背景：灰盒原型（单文件 HTML）验证玩法后，正式版计划迁移到 Cocos Creator 3.x + TypeScript，再接微信小游戏 SDK。
> 这份文档记录 GitHub 上**可以直接借用/参考**的开源项目，帮你省掉从零搭架构的时间。

---

## ⚠️ 先讲清楚：用开源代码的风险

| 许可证 | 能否商用 | 要求 | 本项目态度 |
|---|---|---|---|
| **MIT** | ✅ 能 | 保留原版权声明（在 README 里写一句） | 可用 |
| **Apache-2.0** | ✅ 能 | 保留声明 + 说明改动 | 可用 |
| **CC0** | ✅ 能 | 无要求 | 最省事 |
| **GPL / AGPL** | ⚠️ 谨慎 | 传染性，可能要求你开源整个游戏 | **不用** |
| **无 LICENSE 文件** | ❌ 默认版权所有 | 法律上不能用 | **只参考不复制** |

**重要**：即使代码是 MIT，也建议"学架构、自己写"，而不是整包复制——一是避免埋坑，二是你后续要接微信 SDK、做养成玩法，本来就得大改。

---

## 一、最推荐：Scratcher-Clicker（养成类架构范本）

- **地址**：https://github.com/YuankunHuang/Scratcher-Clicker
- **引擎**：Cocos Creator 3.8.8 + TypeScript
- **类型**：放置类（idle/clicker）小游戏 —— **和你的"养成+经济"双循环最接近**
- **许可证**：⚠️ 仓库里**没有 LICENSE 文件** → 法律上不能复制代码，但**可以免费学架构思路**
- **Star**：1（新项目，但架构写得很专业）

**为什么值得看**：
它的架构正好是你正式版需要的骨架：
```
GameManager（总入口）
├── ServiceLocator（存档/音效/UI/事件 四大服务）
├── WindowRegistry（弹窗自动注册）
└── AppFlow（加载页→主页→各功能页流程）
```

**对你项目的直接价值**：
- `SaveManagerImpl` → 对应你的存档系统（现在用 localStorage，微信小游戏要换成 `wx.setStorageSync`）
- `EventManagerImpl` → 对应你的采集/揭晓/新物种事件
- `UIManagerImpl` 的窗口栈 → 对应你的"场景→采集点特写→图鉴"页面跳转
- 数据模型 `GameData.ts` → 对应你的 `CONFIG` 集中配置

**建议用法**：我帮你读它的 `SaveManagerImpl.ts` 和 `GameData.ts`，把思路搬过来写成我们自己的版本（ MIT 都不复制，何况它没 LICENSE）。

---

## 二、次推荐：uni-match3-kit（跨平台 + 微信小游戏适配）

- **地址**：https://github.com/huckhuck12/uni-match3-kit
- **引擎**：Cocos Creator 3.x
- **平台**：Web / **微信小游戏** / Native 三端
- **许可证**：✅ **MIT**（已确认，可商用，保留声明即可）
- **类型**：三消游戏（玩法不同，但**跨平台发布配置**正是你要的）

**为什么值得看**：
- 它已经配好了 **微信小游戏发布流程**——这是你最需要抄的部分（不是玩法）
- 三端构建配置在仓库里，可以直接参考怎么设 `game.json`、怎么接 `wx` API

**建议用法**：等正式版要发微信时，我参考它的构建配置帮你打通发布链路。玩法代码不用看。

---

## 三、其他备选（了解即可）

| 项目 | 说明 | 许可证 | 价值 |
|---|---|---|---|
| [yanjifa/game-template](https://github.com/yanjifa/game-template) | Cocos 模板，45星 | 需确认 | 基础脚手架 |
| [spblackfire-dev/awesome-cocos-creator-game-templates](https://github.com/spblackfire-dev/awesome-cocos-creator-game-templates) | 模板合集列表 | — | 当作索引翻翻 |
| [hoangtuvungcao/tutien2d-for-cocos](https://github.com/hoangtuvungcao/tutien2d-for-cocos) | 修仙养成游戏骨架 | 需确认 | 养成类可参考 |
| [jiangkingwelcome/game-framework](https://github.com/jiangkingwelcome/game-framework) | Oops Framework 3.8.7 | 需确认 | 大型框架，重，暂不需要 |

---

## 四、我的建议（按顺序）

1. **现在不动**：灰盒原型还在迭代玩法，正式版迁移还早。这些项目先存着。
2. **玩法定版后**：让我参考 Scratcher-Clicker 的架构思路，写我们自己的 `SaveManager` / `EventManager` / 页面管理。
3. **准备发微信时**：参考 uni-match3-kit 的跨平台配置打通发布。

> 一句话：**这些是"地图"，不是"砖"**。等路走到那儿了再按图施工，现在先知道路在哪就行。

---

## 五、素材站清单（补充，详见 ASSETS.md）

| 站点 | 网址 | 授权 | 用途 |
|---|---|---|---|
| **Kenney** | https://kenney.nl | CC0 全站 | 场景/UI/音效，首选 |
| **Kenney GitHub 镜像** | https://github.com/shorepine/kenney | CC0 | 带分类目录，方便下载 |
| **itch.io 免费区** | https://itch.io/game-assets/free | 逐个看 | 昆虫像素包（见 ASSETS.md） |
| **OpenGameArt** | https://opengameart.org | 逐个看 | 补充素材 |
| **Lospec** | https://lospec.com | 调色板 | 像素配色参考 |

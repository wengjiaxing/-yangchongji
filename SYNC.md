# 🔄 跨设备同步说明（公司 ↔ 家）

> 目标：在公司电脑上做的东西，回家打开还能接着做。

---

## 一、先搞清楚：什么能同步，什么不能

| 内容 | 存在哪里 | 跨设备能否看到 | 说明 |
|---|---|---|---|
| **项目文件**（index.html / 策划案 / 进度文档） | 本地磁盘 + GitHub 仓库 | ✅ 能 | 这是同步的重点 |
| **对话历史**（你和我聊过的话） | WorkBuddy 账户云端 | ✅ 能 | 登录**同一个 WorkBuddy 账号**，历史对话自动可见，不依赖 GitHub |
| **游戏存档**（金币/图鉴进度） | 浏览器 localStorage | ❌ 不能 | 存在各自浏览器里，换电脑=新存档（灰盒阶段无所谓） |
| **实时同步**（改一个字立刻出现在另一台电脑） | — | ❌ 做不到 | 需要后台常驻进程，AI 只在对话时运行 |

**结论**：靠 GitHub 同步**项目文件**，靠 WorkBuddy 账号同步**对话**。每次收工推送一次，回家前内容一定在仓库里。

---

## 二、仓库信息（已设置完成 ✅ 2026-12-08）

- **账号**：`wengjiaxing`
- **仓库名**：`-yangchongji` —— 注意**前面有一个横杠 `-`**，不是 `yangchongji`
- **地址**：https://github.com/wengjiaxing/-yangchongji
- **可见性**：Private（私人仓库，只有自己能看；游戏创意阶段不公开）
- **状态**：已首次推送，全部 8 个文件在 `master` 分支

> ⚠️ **踩坑记录**：原计划叫 `yangchongji`，实际建成了 `-yangchongji`（多了前导横杠）。就是这一个字符导致认证成功后仍然报 `Repository not found`，排查了三轮才发现。**以后所有仓库地址都用带横杠的版本。**

---

## 三、日常工作流（以后每次）

### 在公司（收工时）
- 直接跟我说"收工，同步一下"
- 我会：更新 `PROGRESS.md` 记录本轮改动 → commit → push 到 GitHub

### 回家（开工时）
1. 把仓库 clone 到家里电脑，或 `git pull` 拉取最新
2. 打开 WorkBuddy，跟我说"继续养虫记项目"
3. 我会先读 `PROGRESS.md` 接上进度，不用你重新解释

### 命令备查（如果想自己操作）
```bash
# 首次在家clone（注意仓库名前有横杠）
git clone https://github.com/wengjiaxing/-yangchongji.git

# 每次开工拉取
git pull

# 每次收工推送（通常由我做）
git add -A
git commit -m "描述本轮改动"
git push
```

---

## 四、本机 git 的注意事项（2026-12-08 更新）

- **网络已恢复**：之前公司代理拦截 GitHub HTTPS 的问题这次没再出现，本机 `git push` 已成功。
- **Git 不在 PATH**：cmd 里直接输 `git` 会报"不是内部或外部命令"。两种解法：
  1. 用完整路径：`"E:\Program Files\WorkBuddy\versions\5.12.3\resources\vendor\PortableGit\mingw64\bin\git.exe" push`
  2. 或把 `E:\Program Files\WorkBuddy\versions\5.12.3\resources\vendor\PortableGit\mingw64\bin` 加到系统环境变量 `PATH`（一次性，以后直接输 `git`）
- **登录凭据已缓存**：首次用 Git Credential Manager 在浏览器登录过一次，Windows 会记住，以后 push 不再弹窗。
- **AI 的 GitHub 连接器读不到这个私人仓库**：连接器能看到账号但打不开 `-yangchongji`（404），所以**日常同步走本机 git 命令行**，这是目前可靠的方式。

---

## 五、注意事项

- `.workbuddy/` 是本地工作记忆目录，**不进 Git**（它是 AI 的内部笔记，项目状态以 `PROGRESS.md` 为准）
- 存档存在浏览器 localStorage 里，换电脑/换浏览器都要重新开局——灰盒阶段这是正常的
- 如果两台电脑都改了同一文件且产生冲突，以 `PROGRESS.md` 里记录的时间线为准手动合并

---

## 六、回家开工操作清单（2026-12-11 实测补充）

> 这次在家电脑上打开，发现"对话停在 v0.5、游戏是老界面"，下面把原因和正确步骤固化下来，免得再对不上。

### ⚠️ 先搞清两件事（最容易踩的坑）
| 误区 | 真相 |
|---|---|
| "数据导入能把游戏代码也带过来" | ❌ **不能**。数据导入只搬 WorkBuddy 的任务/对话/定时任务，**不含任何代码文件**。代码只能靠 Git（`git clone`/`git pull`）。 |
| "导进来对话是旧的 = 进度丢了" | ❌ 对话快照停在旧时间点属正常。**接进度看 `PROGRESS.md`**，它已补齐到 v1.32，AI 读它就能接上，不依赖那段旧对话。 |
| 家里预览的游戏界面很老 | 因为家里那个 `index.html` 是没 clone 的旧文件。clone 后就是最新版（3D 场景 + 虚拟摇杆 + 宠物 RPG + 商店/背包）。 |

### 回家开工步骤（按顺序）
1. **装好 WorkBuddy + 登录同一账号**（公司账号 `wengjiaxing` 对应的 WorkBuddy 账号，数据导入只认同账号）。
2. **公司电脑准备**：保持开机、WorkBuddy 开着、设置 → 数据与安全 → 设备连接 → 打开「允许移动设备远程连接」（用户已手动开好）。
3. **数据导入**（拿对话和任务）：家里电脑 → 设置 → 数据与安全 → 数据导入 → 选公司电脑 → 全部导入。导进来的定时任务默认**暂停**，要手动启用。
4. **拿代码**（游戏本体，关键一步，不能省）：家里电脑终端执行：
   ```bash
   git clone https://github.com/wengjiaxing/-yangchongji.git
   cd -yangchongji
   python -m http.server 8770
   ```
   浏览器打开 `http://127.0.0.1:8770/index.html?quick=1`。
   > 懒得敲命令：在家里 WorkBuddy 说一句"**继续养虫记项目**"，让 AI 帮你 clone + 起服务 + 读进度。
5. **接进度**：跟 AI 说"继续养虫记项目"，它会先读 `PROGRESS.md`（当前 v1.32）接上，`PROGRESS.md` 是进度唯一真相源。

### 以后每次收工（公司）
- 跟 AI 说"收工，同步一下" → AI 更新 `PROGRESS.md` → commit → push 到 GitHub。
- 家里开工前先 `git pull`（或让 AI 拉），确保代码是最新。

### 存档说明
- 金币/宝宝存档在浏览器 localStorage，两台电脑**不通用**，回家是全新开局——灰盒阶段正常。

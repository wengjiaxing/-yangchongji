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

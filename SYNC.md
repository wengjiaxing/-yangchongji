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

## 二、首次设置（只需做一次，约 1 分钟）

目前 GitHub 账号 `wengjiaxing` 是空的，需要一个仓库来装项目。**AI 的 GitHub 连接器没有"建仓库"权限，所以这一步需要你手动做**：

1. 打开 https://github.com/new （登录 `wengjiaxing`）
2. Repository name 填：`yangchongji`
3. 选 **Private**（游戏项目，先不公开）
4. **不要**勾选 "Add a README file" / "Add .gitignore" / "Choose a license"（保持空仓库）
5. 点 **Create repository**

建好后回来跟我说一声"仓库建好了"，我会立刻把全部文件（原型 + 策划案 + 进度文档 + 素材方案）推送上去。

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
# 首次在家clone
git clone https://github.com/wengjiaxing/yangchongji.git

# 每次开工拉取
git pull

# 每次收工推送（通常由我做）
git add -A
git commit -m "描述本轮改动"
git push
```

---

## 四、为什么本机 git push 走不通

这台公司电脑的网络代理拦截了 GitHub 的 HTTPS（SSL 握手失败 / 502），所以命令行 `git push` 在这里用不了。
**但 AI 的 GitHub 连接器走的是另一条通道，可以正常读写仓库**——所以日常同步由我通过连接器完成，不依赖本机网络。

---

## 五、注意事项

- `.workbuddy/` 是本地工作记忆目录，**不进 Git**（它是 AI 的内部笔记，项目状态以 `PROGRESS.md` 为准）
- 存档存在浏览器 localStorage 里，换电脑/换浏览器都要重新开局——灰盒阶段这是正常的
- 如果两台电脑都改了同一文件且产生冲突，以 `PROGRESS.md` 里记录的时间线为准手动合并

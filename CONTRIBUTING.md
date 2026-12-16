# 贡献与开发指南（Contributing）

欢迎交流、提 Issue 或提交 PR 来一起打磨「裹着心的光 · Heartlight · Clawd」！

## 环境要求

- **操作系统**：Windows 10 / 11 x64（原生窗口感知、输入框站位与 Bongo 键鼠采样依赖 Win32 API）
- **Node.js**：22.14+（推荐 22.x / 24.x LTS）

## 本地启动

```powershell
git clone https://github.com/KomorebiLabs/Heartlight-Clawd.git
cd Heartlight-Clawd
npm ci
npm start
```

> 说明：个人自用的本地 GIF 伙伴素材包可放置于 `partners/<pack-id>/`（已被 `.gitignore` 忽略，不随公开仓库提交），也可以直接在应用内「设置 → GIF 伙伴」导入。

## 测试与验证

提交改动前请至少运行以下命令确认无回归：

```powershell
# 1. 全量单元测试（Node 内置测试运行器）
npm test

# 2. 1 / 2 / 5 只桌宠 440 动作确定性模拟
npm run simulate

# 3. Windows 实机 Electron 回归测试（可选，改动渲染层/窗口时建议运行）
npx --no-install electron test/bongo.cjs
npx --no-install electron test/renderers.cjs
npx --no-install electron test/pose.cjs
npx --no-install electron test/gif-partner.cjs
```

## 构建 Windows 便携包

```powershell
npm run portable
# 或指定输出目录：
node tools/portable.mjs node_modules/electron/dist D:\path\to\Heartlight-Clawd-Windows-x64
```

## 代码原则与隐私边界

1. **保持简洁与低耦合**：新功能尽量做成纯领域 `.mjs` 模块（无 Electron 依赖，方便单测），独立浮动窗参考 `src/perm-window.mjs`、`src/bongo-window.mjs`。
2. **渲染进程安全**：开启 `contextIsolation: true`、`sandbox: true`、`nodeIntegration: false` 与严格 CSP，渲染脚本不直接引用 `node:fs` / `node:path`。
3. **尊重用户隐私**：绝不读取窗口标题/输入文本/屏幕截图，不装全局键盘钩子，不上传用户对话或代码。
4. **存档兼容**：`package.json` 的 `name` 保持为 `komorebi-clawd`，新增设置项需在 `src/preferences.mjs` 的 `readBackup` 中保持向后兼容。

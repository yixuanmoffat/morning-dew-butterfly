# 晨露蝶影 · Aurelia Macro

> 105mm f/2.8 微距摄影质感 · 纯代码程序化 3D WebGL 交互式自然艺术网页（零外部模型与贴图依赖）

## 核心特性
- **3 种程序化蝴蝶切换**：
  - **霜雪粉蝶 (*Pieris rapae*)**：程序化翅脉与鳞粉质感，支持逆光次表面散射（SSS）。
  - **蓝闪蝶 (*Morpho menelaus*)**：薄膜干涉结构色（Thin-Film Iridescence），随视角与振翅流动变色。
  - **琉璃透翅蝶 (*Greta oto*)**：透明晶膜翅面与菲涅尔高光。
- **活体微距生态与物理细节**：
  - 随微风同步摇曳的主草茎与伴生草丛、体积晨光柱（God Rays）、流动清晨薄雾、沾露蛛丝与 105mm f/2.8 圆形散景光斑。
  - 蝶背、翅面与草茎上的折射露珠具有**由小变大的凝结生长过程**，成熟后随重力缓慢下滑或因风摇、振翅抖落坠下，随后重新凝结。
- **4 种氛围预设与极简摄影 HUD**：
  - 支持 **晨雾 / 翠露 / 暖金 / 暮夜微萤** 实时过渡（暗夜微光情境下会出现疏朗微弱的呼吸萤火虫与遥远星光）、自动运镜、纯 Web Audio API 合成自然声景、按 `H` 隐藏界面进入禅意模式，以及一键导出高清 PNG 壁纸。

## 本地运行
由于浏览器对 ES Modules (`type="module"`) 的安全限制，请通过本地静态服务器打开（不要直接双击 `index.html`）：

**方式一：Windows PowerShell 一键启动**
```powershell
powershell -ExecutionPolicy Bypass -File .\serve.ps1 -Port 8765
```
然后访问 `http://localhost:8765/`。

**方式二：任意静态服务器（Python / Node）**
```bash
python -m http.server 8765
# 或
npx serve .
```

## 部署到 GitHub Pages
本项目为纯静态前端（Three.js 通过 CDN `importmap` 加载，无需编译构建），推送到 GitHub 仓库后，在仓库 **Settings → Pages** 中选择 `main` 分支的 `/ (root)` 目录保存即可在线访问。

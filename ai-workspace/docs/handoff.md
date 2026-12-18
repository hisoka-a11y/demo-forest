1. **能否直接构建到小红书小工具里**：**目前不能直接打包上传运行**。项目本身**没有**使用被容器禁用的网络、存储、Worker、WASM 等端能力，包体也极小（`dist` 压缩为 ZIP 约 **0.16 MiB**），但当前的构建方式和代码存在**模块脚本（`type="module"`）、ES2019+/Chrome 61 语法不兼容、强依赖 WebGL 2 无兜底、缺少安全区/生命周期适配**等硬性阻塞项，需要先调整配置并补齐适配再构建。
2. **性能是否超限**：**包体与纹理显存未超限，但 3D 渲染管线（每帧 Draw Call、三角形数量、DPR 与后处理像素填充率）已明显超出小工具的移动 WebView 保守预算**，且缺乏运行时降档机制，在中低端机型上存在较严重的掉帧与发烫风险。

以下是逐项静态评估结果（未修改任何文件；真机/模拟器实际帧率、首屏耗时与峰值内存**未实测**）：

---

### 一、构建与容器规范评估

已使用小工具内置审计脚本对构建产物 [projects/demo-forest/dist](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/dist) 进行校验（`audit_artifact.py` 与 `audit_artifact.mjs` 均返回 `PASS: 3 file(s), 0 warning(s)`）：

#### 1. 已达标的部分
- **包体积与文件白名单**：`dist/` 共 3 个文件——[index.html](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/dist/index.html)（2.6 KiB）、[index-B0lHmZQf.js](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/dist/assets/index-B0lHmZQf.js)（602.3 KiB）、[index-Bueu35LD.css](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/dist/assets/index-Bueu35LD.css)（2.7 KiB），未压缩总计 **0.59 MiB**，模拟 `DEFLATE` 压缩成 ZIP 约 **0.16 MiB**，远低于 10 MiB 硬上限与 2 MiB 建议值。
- **离线自包含**：20 张像素风纹理均由 [pixelTextures.js](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/src/art/pixelTextures.js) 在本地 Canvas 2D 程序化生成，业务代码内无外部 `https://` 资源引用，也没有使用被禁能力（如定位、剪贴板、传感器、Worker、WASM、`localStorage` 等）。
- **相对路径**：[vite.config.js](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/vite.config.js#L4) 已配置 `base: './'`。

#### 2. 阻塞构建/运行的规范与兼容问题
- **脚本格式不合规（🔴 阻塞）**：[dist/index.html](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/dist/index.html#L7) 输出的是 `<script type="module" crossorigin ...>`。小工具容器禁止 `type="module"`，必须构建为经典外置脚本（例如 Vite 的 `iife` 单入口产物），同时去掉 Vite 自动注入的 `modulepreload` `fetch(...)` polyfill（该 `fetch` 调用已被检出存在于构建产物 JS 中）。
- **JS 目标版本超出 Chrome 61 / ES2017 基线（🔴 阻塞）**：[vite.config.js](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/vite.config.js#L11) 当前 `build.target` 为 `'es2020'`。实查构建产物 JS，内部残留了 `three@0.174.0` 的 ES2019 可选 `catch{}` 语法（Chrome 66+ 支持）以及 [tyndallBeams.js](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/src/atmosphere/tyndallBeams.js#L42) 中的对象展开 `{...e}`，在最低基线 Android 8.1 Chrome / WebView 61 上会直接解析报错白屏；使用项目内的 `esbuild` 对比 `es2020` 与 `chrome61` 转译结果存在 6,677 行差异。
- **WebGL 2 强依赖且零兜底（🔴 高风险）**：[package.json](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/package.json#L12) 引入 `three@^0.174.0`。实查构建产物中的 `WebGLRenderer` 仅请求 `"webgl2"` 上下文（Three.js r163+ 已移除 WebGL 1 支持），且 [main.js](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/src/main.js#L20-L24) 未对渲染器创建做异常捕获或非 WebGL 降级，也不支持低版本内核回退 WebGL 1。
- **CSS 压缩产物与布局不兼容（⚠️ 需修复）**：
  - 未配置 `build.cssTarget: 'chrome61'`，Vite/esbuild 把 [style.css](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/src/style.css) 中的 `rgba(...)` 压缩成了 8 位十六进制颜色（如 `#101e1a9e`、`#f4fce0f0`，Chrome 62+ 才支持），Chrome 61 会直接丢弃这些颜色声明。
  - 使用了 Flexbox `gap`（Chrome 84+），缺少子项 `margin` 基线回退。
  - [index.html](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/index.html#L5) 的 `viewport` 缺少 `viewport-fit=cover`；[style.css](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/src/style.css#L32-L72) 中的顶部 `.hud-header` 硬编码了 `top: 20px`（窄屏 `top: 14px`），未通过 `--content-top` / `--safe-area-inset-top` 避让，真机与模拟器下会与系统状态栏或胶囊按钮重叠；底部 `.hud-dock` 也未适配 `--safe-area-inset-bottom`。
- **生命周期与首屏状态缺失（⚠️ 需补齐）**：[main.js](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/src/main.js) 未监听 `visibilitychange`（退后台未暂停 `requestAnimationFrame`、回前台未重置时间差），也未处理 `webglcontextlost` / `webglcontextrestored`；入口只放了空 `<canvas>`，无加载状态与失败恢复界面。

---

### 二、性能预算评估（对照小工具 WebGL 基线）

直接运行场景构建模块统计 [worldScene](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/src/main.js#L79) 与 [overlayScene](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/src/main.js#L80)，并结合 [pixelDofPipeline.js](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/src/render/pixelDofPipeline.js) 的多 Pass 管线逐项核对如下：

| 评估指标 | `demo-forest` 实际设计值 | 小工具默认档 / 低档预算 | 结论 |
| --- | --- | --- | --- |
| **Drawing Buffer DPR** | `Math.min(2, devicePixelRatio \|\| 1)`（上限 `2`） | `min(dpr, 1.5)` / `1` | 🔴 **超限** |
| **Drawing Buffer 像素数** | 手机 `390×844` @2x = **132 万**；`430×932` @2x = **160 万**；平板/横屏 `768×1024` @2x = **315 万** | ≤ **200 万** / ≤ **100 万** | ⚠️ **低档必超；大屏超默认档** |
| **单张纹理边长 & 纹理显存** | 20 张程序化纹理，最大 `128×128`，RGBA8 合计 **0.42 MiB** | 边长 ≤ 2048 / 1024；总显存 ≤ 64 / 32 MiB | ✅ **未超限** |
| **离屏 RT + ShadowMap 显存** | `2048×2048` ShadowMap（16 MiB）+ `HalfFloatType` 的 `pixelTarget`(含 `DepthTexture`)、`bloomTargetA/B`、`overlayTarget(0.85×drawSize)`，常见手机约 **25–27 MiB**，平板/桌面可达 **37–41 MiB**（未计主帧缓冲） | 显存合计 ≤ **64 MiB** / ≤ **32 MiB** | ⚠️ **未超默认档，但逼近低档 32 MiB 上限** |
| **每帧 Draw Call** | **~149 次 / 帧**（主世界 **73** + 阴影 Pass 最高 **48** + Bloom 提取与 4 次模糊 **5** + 光柱/孢子叠加 **22** + 景深合成 **1**） | ≤ **100** / ≤ **50** | 🔴 **超限**（超默认档约 1.5 倍，超低档近 3 倍） |
| **每帧三角形数** | 主世界 **153,030** + 阴影 Pass 最高 **117,172** + 叠加层 **4,480**（主场景已超 15 万，含阴影 Pass 最高达 **~27.5 万**） | ≤ **100k** / ≤ **50k** | 🔴 **严重超限** |
| **单帧 Render Pass 与片元采样** | **9 个渲染 Pass / 帧**；主场景含 9-tap `PCFSoftShadowMap` + `discard`；Overlay 有 21 个大面积叠加半透明光柱；**Pass 4 全屏合成含 6 次深度探针 + 28-tap Vogel-Disc 景深（每次同时采样颜色与深度，失焦像素每像素最高 ~66 次纹理采样）** | 控制像素与后处理开销，非必要特效可关闭 | 🔴 **移动端 Fill-Rate 压力极高** |
| **运行时降档与兜底** | 无任何动态降档；默认全开 2048 软阴影、DPR 2、28-tap 景深、Bloom、21 组光柱与 440 孢子 | 需初始低/中档、掉帧降档、支持逐项关闭特效 | 🔴 **不合规（缺失）** |

#### 主要性能超标来源拆解
1. **背景巨树与地面蕨类面数 + 阴影投射过重**：[forestCanopy.js](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/src/world/forestCanopy.js) 贡献了 **61,912 个三角形**（占主场景 40%），其中 76 棵背景巨树（43,776 tris）与约 560 簇地面蕨类（13,440 tris）全部开启了 `castShadow = true`，且通过 `InstancedMesh` 绘制时整批都会进入 `2048×2048` 阴影 Pass。
2. **主体古树与寄生植被的 Draw Call 零散**：[fallenTrees.js](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/src/world/fallenTrees.js) 占 **32 个 Draw Call / 33,170 tris**（含 18 个独立碎木刺 Mesh 和 5 个独立树根 Mesh）；[logFungiAndVines.js](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/src/world/logFungiAndVines.js) 占 **20 个 Draw Call / 19,896 tris**（含 13 根独立气生根 Mesh）。
3. **高分屏全屏后处理（Pass 3 + Pass 4）**：[pixelDofPipeline.js](file:///Users/hisoka/Documents/project/antigraity/rednote-workspace/projects/demo-forest/src/render/pixelDofPipeline.js) 中 `pixelTarget` 虽然按 1/3 分辨率渲染，但 `overlayTarget`（`0.85×` 全分辨率）和最终 `compositeScene`（`1×` 全分辨率，DPR 上限 2）依然工作在百万级以上像素上；尤其是 Pass 4 对屏幕大片失焦区域执行 **28-tap × (颜色 + 深度) 的全屏散景循环**，在移动端 WebView Tile-Based GPU 上带宽开销极大。

---

### 三、核验边界说明
- **在线文档说明**：评估前已拉取小工具在线文档（`/minitool/doc` 与 `/minitool/guide`），确认了 Android 产物需兼容 `Chrome / WebView 61` 与 `ES2017` 的基线要求；在线能力清单下方的长表格内容在抓取时发生截断，具体包体上限、WebGL 预算及兼容性条目以工作区随包规范（`minitool-zip-builder` v1.11.1）为准。
- **未实测声明**：上述包体与三角面/Draw Call 统计为基于现有源码与 `dist/` 产物的静态与脚本精确统计；实际首屏耗时、编译卡顿、真机 FPS 与峰值显存**未在创服平台模拟器及 Android / iOS 真机实测**。

<p align="center">
  <img src="public/mark.svg" width="64" height="64" alt="ForOffer 标志">
</p>
<h1 align="center">ForOffer</h1>
<p align="center"><strong>一份经历，多份简历。为不同岗位挑选内容，在本机完成排版和导出。</strong></p>
<p align="center">
  <a href="#快速启动">快速启动</a> ·
  <a href="docs/images/templates.png">九款模板</a> ·
  <a href="docs/guide.md">使用指南</a> ·
  <a href="docs/development.md">开发与测试</a> ·
  <a href="LICENSE">MIT</a>
</p>

ForOffer 是一款个人简历管理工具。你可以从旧 PDF 提取经历，存进个人资料库，再为每个岗位挑选项目、调整措辞，保留投递时的版本。无需注册、Docker 或外部 AI 服务。

![ForOffer 编辑器左侧选择模块，中间分条编辑工作经历，右侧实时预览 A4 简历](docs/images/editor.png)

## 快速启动

准备 **Node.js 24** 和 npm。下载或克隆项目后，在包含 `package.json` 的目录运行以下命令。

```sh
npm ci
npm run dev
```

打开 [http://127.0.0.1:5173](http://127.0.0.1:5173/)。这条启动命令会同时运行前后端，并在首次使用时创建 SQLite 数据库。PowerShell 如果阻止执行 `npm.ps1`，可将命令中的 `npm` 换成 `npm.cmd`。

**第一次试用**可以直接打开「产品经理 · 社招版」，在「工作经历」中调整两条职责的顺序，再进入「预览与导出」切换模板。示例数据均为虚构，可随时删除。

## 从旧简历到新岗位

| 想做什么 | 在 ForOffer 里怎么做 |
| --- | --- |
| 沿用已有简历 | 导入 PDF，对照原件核对识别结果。文本型 PDF 直接提取文字，扫描页可用本地中英文 OCR。 |
| 复用项目和实习经历 | 在个人资料库批量勾选已有内容，自动跳过重复项。导入新简历后可独立修改。 |
| 针对岗位筛选内容 | 复制一份简历，按需显示、隐藏或排序模块，逐条编辑职责与成果。 |
| 控制篇幅 | 在九款模板间切换，调整字号、间距和页边距。自动排成一页时，内容过长会提示并保留多页。 |
| 保留投递记录 | 在版本历史中为定稿添加备注，随时对比、恢复或另存副本。误删的简历可从回收站找回。 |
| 交付或继续编辑 | 通过浏览器打印保存 A4 PDF，或导出 JSON 供下次导入编辑。 |

## 界面预览

| 多份简历 | 个人资料库 |
| :---: | :---: |
| [![管理、星标和搜索多份简历](docs/images/home.png)](docs/images/home.png) | [![按类型复用照片和经历](docs/images/materials.png)](docs/images/materials.png) |
| **导入 PDF 并核对原件** | **对比两次投递的内容** |
| [![PDF 原件和识别表单并排显示](docs/images/pdf-import.png)](docs/images/pdf-import.png) | [![对照通用版和岗位定制版的修改](docs/images/history.png)](docs/images/history.png) |

<details>
<summary>展开查看同一份简历在九款模板中的排版</summary>

![九款模板的中文 A4 简历预览](docs/images/templates.png)

</details>

## 数据与隐私

- **仅限本机个人使用。** 服务监听 `127.0.0.1`，没有账号隔离。能访问该服务的人可以查看同一份简历库，请勿直接暴露到公网。
- **区分投递和备份。** PDF 适合投递。单份 JSON 还包含照片和隐藏模块。要备份所有简历、资料和历史版本，请等待保存完成、停止服务，再复制整个 `data/` 目录。
- **妥善保管个人数据。** 数据库和 JSON 备份含明文个人信息。请将真实简历、照片和备份放在仓库外，反馈问题时使用虚构示例。

## 项目结构

| 位置 | 职责 |
| --- | --- |
| [src/](src/) | React 和 TypeScript 编辑器、资料库、版本管理与 PDF 核对界面 |
| [Paper.tsx](src/Paper.tsx) · [fit.ts](src/fit.ts) | 在浏览器中测量 A4 内容，计算换行、分页和单页排版参数 |
| [readPdf.ts](src/readPdf.ts) · [pdfResume.ts](src/pdfResume.ts) | 使用 PDF.js 和 Tesseract.js 在本机提取文字，并按模块整理 |
| [server/](server/) | Node.js HTTP 接口、SQLite 存储、版本冲突检查与旧数据迁移 |
| [tests/](tests/) | Node.js 测试和 Playwright 浏览器测试 |

前端由 Vite 提供，通过同源的 `/api` 访问本地后端。详见[接口说明](docs/api.md)和[开发与测试](docs/development.md)。

## 后续计划

当前版本聚焦个人简历管理。后续计划继续优化模板和 PDF 识别，再探索可选的 AI 简历优化与岗位匹配。

## 许可

项目代码采用 [MIT License](LICENSE)。模板设计参考见[使用指南](docs/guide.md#选模板)。

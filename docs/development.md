# 开发与测试

[项目首页](../README.md) · [使用指南](guide.md) · [本地接口](api.md)

## 开发环境

使用 Node.js 24 和 npm，在项目根目录执行 `npm ci`。以下命令采用 PowerShell 写法。在 macOS 或 Linux 中，将 `npm.cmd` 换成 `npm` 即可。

`npm.cmd run dev` 同时启动前后端。若要单独重启后端，可在两个终端中分别启动 `npm.cmd run dev:server` 和 `npm.cmd run dev:web`。后端使用 3001 端口，前端使用 5173 端口。

## 验证改动

- `npm.cmd test` 检查模块、排序、持久化和备份校验。
- `npm.cmd run build` 执行类型检查并生成 `dist/`。关闭开发服务后，可执行 `npm.cmd run preview` 以同一网址预览构建结果。
- `npm.cmd run test:browser` 在独立的 5197 和 5198 端口使用临时内存数据库及本机 Chrome，测试编辑、排版、资料库、版本、回收站和 PDF 导入。无需运行主服务。测试截图与 PDF 保存在 `.test-output/`。要使用 Edge，可先在 PowerShell 设置 `$env:BROWSER_CHANNEL = "msedge"`。
- `npm.cmd run format` 统一源码格式。
- `npm.cmd run format:check` 只检查格式，不改动文件。

[CI 工作流](../.github/workflows/ci.yml) 在推送、拉取请求或手动触发时执行依赖安装、格式检查、单元测试、生产构建和浏览器测试。浏览器测试需要 Chrome 和中文字体。

## 更新项目截图

在项目根目录运行以下命令。截图脚本会在 5199 端口预览刚构建的页面，用新的浏览器会话和内存数据库演示六个界面。运行前请确认该端口空闲。

```sh
npm run build
npm run screenshots
```

这会覆盖 [docs/images](images/) 中的示例截图。脚本使用 [示例简历](../src/examples.ts)，不会打开日常使用的数据库。更新后请检查图片中的信息是否仍为虚构示例。

## 提交前检查

运行 `git diff --cached --stat` 和 `git diff --cached --check` 检查暂存文件。真实简历、照片、数据库、备份及环境变量文件请留在仓库之外。项目根目录仅跟踪列入 [.gitignore](../.gitignore) 例外清单的 JSON 配置文件，新增配置时请同步更新清单。

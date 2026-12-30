# ForOffer 本地接口

[项目首页](../README.md) · [使用指南](guide.md) · [开发与测试](development.md)

前端通过同源路径 `/api` 访问后端。开发与构建预览时，Vite 会把请求转发到 `127.0.0.1:3001`。后端仅供本机使用，不接受跨站请求。

写入时将请求体编码为 JSON，并发送 `Content-Type: application/json`。单次请求体上限为 32 MiB。

## 路由

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| GET | `/api/health` | 服务状态 |
| GET | `/api/resumes` | 简历列表、版本和迁移记录摘要 |
| GET | `/api/resumes/:id` | 单份简历及版本 |
| POST | `/api/resumes` | 创建，正文为 `{doc}` |
| PUT | `/api/resumes/:id` | 修改，正文为 `{doc, revision}` |
| DELETE | `/api/resumes/:id` | 移到回收站，正文为 `{revision}` |
| GET | `/api/resumes/:id/versions` | 当前版本号和历史记录列表 |
| POST | `/api/resumes/:id/versions` | 手动保存版本，正文为 `{revision, note}` |
| GET | `/api/resumes/:id/versions/:versionId` | 读取指定历史版本 |
| POST | `/api/resumes/:id/versions/:versionId/restore` | 备份当前简历并恢复指定版本，正文为 `{revision}` |
| GET | `/api/trash` | 获取回收站列表 |
| POST | `/api/trash/:id/restore` | 恢复简历和历史记录，正文为 `{revision}` |
| DELETE | `/api/trash/:id` | 永久删除回收站中指定简历及其历史，正文为 `{revision}` |
| GET | `/api/materials` | 按更新时间列出资料，可加 `?kind=project` 等类型过滤 |
| POST | `/api/materials` | 新增资料，正文为 `{item}`，含 id、kind、title、data |
| POST | `/api/materials/import` | 从已保存简历批量导入，正文为 `{resumeId, revision, keys}`。条目标识为 `photo`、`basic` 或 `模块类型:条目ID`。返回本次提交的新增数和重复数 `{imported, skipped}` |
| PUT | `/api/materials/:id` | 更新同类资料，正文为 `{item, revision}` |
| DELETE | `/api/materials/:id` | 删除资料，正文为 `{revision}` |
| POST | `/api/migrate` | 旧版导入，正文为 `{initialized, records: [{key, value}]}` |

## 并发修改

新建简历或资料后，保存响应里的 `revision`。下一次修改或删除时一并提交该值。如果其他页面先完成了写入，服务会返回 HTTP 409。此时先保留本地改动，再重新读取最新版本并核对差异。

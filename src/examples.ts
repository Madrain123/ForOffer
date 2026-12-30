import { blank, entry, section, type Resume } from './model.ts'

// The gallery uses one fictional document across all designs. It is never saved.
export function gallerySample(): Resume {
  const doc = blank('模板预览', 'letterpress')
  doc.layout.autoFit = true
  Object.assign(doc.info, {
    name: '陈嘉宁',
    job: '前端开发工程师',
    phone: '138 0000 5678',
    email: 'jianing@example.com',
    city: '杭州',
    experience: '3 年经验',
  })
  doc.sections = [
    section(
      'education',
      entry({
        school: '浙江工业大学',
        major: '软件工程',
        degree: '本科',
        start: '2019.09',
        end: '2023.06',
        detail: '毕业设计《基于公交到站记录的线路准点率分析》，获校级优秀毕业设计。',
      }),
    ),
    section(
      'work',
      entry({
        company: '杭州三里街信息技术有限公司',
        role: '前端开发工程师',
        start: '2024.08',
        end: '至今',
        detail:
          '负责连锁书店的门店订货系统，维护选书、到货核对和退货三个页面。\n跟店员做了两次闭店盘点，发现扫码时频繁切换输入框会漏记。改成连续扫码后，400 本书的盘点时间从 35 分钟缩短到 22 分钟。\n给批量调价加了差异预览，标出定价低于进货价的书目，支持按行撤回。',
      }),
      entry({
        company: '宁波禾川软件有限公司',
        role: '前端开发工程师',
        start: '2023.07',
        end: '2024.07',
        detail:
          '维护仓储管理后台，和两名后端同事一起调整入库单的审核流程。\n库存报表原先一次加载所有仓库，切换门店时还会重复请求。改为按仓库加载并缓存最近一次查询，同批订单的首屏等待时间从 4.6 秒降到 1.9 秒。',
      }),
    ),
    section(
      'project',
      entry({
        project: '门店离线盘点工具',
        role: '前端负责人',
        start: '2025.03',
        end: '2025.06',
        detail:
          '用 IndexedDB 暂存离线盘点记录，网络恢复后按批次补传。每笔记录使用固定编号，服务端收到重复请求时只记一次库存变动。\n用 Playwright 测试断网、刷新、重复扫码等 12 个场景。',
      }),
      entry({
        project: '周末公交地图',
        role: '个人项目',
        start: '2023.10',
        end: '2024.01',
        detail:
          '用 MapLibre 绘制公交线路，按发车间隔筛选周末适合出行的站点。\n为色觉障碍用户增加线型区分，支持键盘切换站点并朗读下一班车的时间。',
      }),
    ),
    section(
      'skills',
      entry({
        detail:
          '开发工具　TypeScript、React、Vite、Node.js\n软件测试　使用 Vitest 和 Playwright 编写测试，用 SQL 核对订单数据。\n语言能力　通过大学英语六级，能独立阅读英文技术文档。',
      }),
    ),
  ]
  return doc
}

// Fictional, editable documents. Only inserted on the first visit.
export function examples(): Resume[] {
  const now = Date.now()
  const pm = blank('产品经理 · 社招版', 'classic')
  pm.starred = true
  pm.edited = now - 7200000
  pm.info = {
    ...pm.info,
    name: '林知夏',
    job: '产品经理',
    city: '上海',
    phone: '138 0000 1234',
    email: 'zhixia@example.com',
    experience: '3 年经验',
    photo: '/xia.svg',
  }
  pm.sections = [
    section(
      'education',
      entry({
        school: '浙江大学',
        major: '信息管理与信息系统',
        degree: '本科',
        start: '2018.09',
        end: '2022.06',
        detail: 'GPA 3.8 / 4.0，专业前 10%  ·  校级优秀毕业生、两次获学业优秀奖学金',
      }),
    ),
    section(
      'work',
      entry({
        company: '上海云帆科技有限公司',
        role: '产品经理',
        start: '2023.07',
        end: '至今',
        detail:
          '负责团队协作平台的需求分析和版本规划，协调设计、研发、运营推进 12 个版本上线。\n走访 24 家企业客户，梳理新成员加入团队的使用路径，将首次创建项目的步骤由 7 步减少至 4 步。\n建立新用户激活漏斗，持续跟进数据表现，推动首周激活率从 38% 提升至 52%。',
      }),
      entry({
        company: '杭州知行网络科技有限公司',
        role: '产品助理',
        start: '2022.07',
        end: '2023.06',
        detail:
          '参与移动端搜索体验改版，设计关键词联想和无结果推荐策略，搜索点击率提升 16%。\n整理客服工单，维护需求池，撰写产品需求文档并跟进上线验收。',
      }),
    ),
    section(
      'project',
      entry({
        project: '云帆协作 · 工作台改版',
        role: '项目负责人',
        start: '2024.04',
        end: '2024.08',
        detail:
          '分析不同岗位用户的高频任务，提出可配置的工作台方案，支持个人视图与团队视图切换。\n使用 Figma 搭建交互原型并组织可用性测试，核心任务平均完成时间缩短 26%。',
      }),
    ),
    section(
      'skills',
      entry({
        detail:
          '产品设计　熟练使用 Figma、Axure、XMind，擅长业务流程梳理、原型设计及需求分析。\n数据分析　掌握 SQL 和 Excel，能够独立设计埋点方案与 A/B 实验。\n语言能力　大学英语六级，可使用英语进行工作交流。',
      }),
    ),
  ]

  const dev = blank('前端开发工程师', 'modern')
  dev.edited = now - 86400000
  dev.info = {
    ...dev.info,
    name: '陈宇航',
    job: '前端开发工程师',
    city: '杭州',
    phone: '139 0000 5678',
    email: 'yuhang@example.com',
    experience: '2 年经验',
  }
  dev.sections = [
    section(
      'education',
      entry({
        school: '华中科技大学',
        major: '计算机科学与技术',
        degree: '本科',
        start: '2019.09',
        end: '2023.06',
        detail: '主修课程　数据结构、计算机网络、操作系统、数据库系统、软件工程',
      }),
    ),
    section(
      'skills',
      entry({
        detail:
          '熟悉 JavaScript、TypeScript、HTML5 和 CSS3，能够独立完成响应式页面开发。\n熟练使用 React、Vue 及其生态工具，具备组件库开发和前端工程化实践经验。\n熟悉 Node.js、Git 及持续集成流程，能使用自动化测试工具保障代码质量。',
      }),
    ),
    section(
      'work',
      entry({
        company: '杭州星图科技有限公司',
        role: '前端开发工程师',
        start: '2023.07',
        end: '至今',
        detail:
          '负责数据分析平台前端开发，使用 React 和 TypeScript 实现多维报表、看板和权限管理。\n重构公共表格和筛选组件，统一 20 多个业务页面的交互与校验逻辑。\n通过路由懒加载、图片压缩与分包加载，将首屏加载时间从 3.2 秒降低到 1.8 秒。',
      }),
    ),
    section(
      'project',
      entry({
        project: '星图数据可视化平台',
        role: '核心开发',
        start: '2024.02',
        end: '2024.10',
        detail:
          '基于 ECharts 实现可配置的图表组件，支持自定义数据源、图表类型和主题样式。\n设计仪表盘的拖拽布局和撤销功能，补充关键路径的单元测试。',
      }),
      entry({
        project: '团队组件库',
        role: '开发与维护',
        start: '2023.10',
        end: '2024.01',
        detail: '沉淀 18 个通用组件，编写组件文档和交互示例，供团队 4 个业务项目使用。',
      }),
    ),
  ]

  const design = blank('UI 设计师 · 校招版', 'elegant')
  design.edited = now - 259200000
  design.info = {
    ...design.info,
    name: '苏雨桐',
    job: 'UI / UX 设计师',
    city: '深圳',
    phone: '136 0000 9876',
    email: 'yutong@example.com',
    photo: '/tong.svg',
  }
  design.sections = [
    section(
      'education',
      entry({
        school: '江南大学',
        major: '视觉传达设计',
        degree: '本科',
        start: '2022.09',
        end: '2026.06',
        detail: '核心课程　交互设计、信息可视化、用户研究、品牌形象设计、字体与版式设计',
      }),
    ),
    section(
      'intern',
      entry({
        company: '深圳微光互动科技有限公司',
        role: 'UI 设计实习生',
        start: '2025.03',
        end: '2025.08',
        detail:
          '参与阅读应用首页及书架改版，从竞品调研、线框图到高保真交互原型全程跟进。\n梳理并统一组件的尺寸、色彩与状态，补充深色模式，协助设计团队维护组件库。\n与研发共同完成设计走查，记录并推动解决 40 余处界面细节问题。',
      }),
    ),
    section(
      'project',
      entry({
        project: '拾光 · 城市漫游指南',
        role: '交互与视觉设计',
        start: '2024.09',
        end: '2024.12',
        detail:
          '访谈 12 名用户，提炼短途出行中信息分散和路线规划困难两类需求，完成产品信息架构设计。\n设计地图探索、路线收藏、游记分享等功能，组织两轮原型测试并优化交互。',
      }),
    ),
    section(
      'award',
      entry({ name: '全国大学生广告艺术大赛', level: '省级一等奖', start: '2024.09' }),
      entry({ name: '校级学业奖学金', level: '一等奖', start: '2023.11' }),
    ),
    section(
      'skills',
      entry({
        detail: '熟练使用 Figma、Illustrator、Photoshop，掌握常用动效设计方法，可独立完成插画及图标设计。',
      }),
    ),
  ]
  return [pm, dev, design].map((doc) => ({ ...doc, example: true }))
}

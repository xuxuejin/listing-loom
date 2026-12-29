# Listing Loom · 商品织录

Listing Loom 是一个基于 **React、TypeScript 6、Vite 7、Tailwind CSS 4 和 CRXJS** 构建的 Chrome / Edge Manifest V3 浏览器扩展。前端以 React 函数组件拆分界面和交互，以 Tailwind 工具类编写样式；开发时通过 Vite 热更新预览，不需要把它作为普通网页使用。

## 环境要求

- Node.js（建议使用当前维护中的 LTS 版本）
- pnpm（仓库使用 `pnpm-lock.yaml` 管理依赖）
- Chrome 或 Edge

## 本地开发与热更新

在项目目录运行：

```bash
pnpm install
pnpm dev
```

第一次开发时，在 Chrome 打开 `chrome://extensions`，或在 Edge 打开 `edge://extensions`：

1. 开启“开发者模式”。
2. 点击“加载已解压的扩展程序”，选择项目生成的 `dev-dist/` 目录。
3. 点击工具栏上的 Listing Loom 图标，打开扩展侧边栏。

保持 `pnpm dev` 运行。修改界面代码和样式时，Vite/CRXJS 会更新开发中的扩展；修改后台脚本时，扩展可能会重新加载。若浏览器未应用更新，可在扩展管理页点击扩展的刷新按钮，再重新打开侧边栏。

开发预览应从扩展图标打开。Vite 使用 `127.0.0.1:5173` 提供热更新资源，开发构建输出在 `dev-dist/`；不需要把 localhost 页面作为产品界面。开发构建会额外声明本机开发服务器的 host permission，生产构建不会带上该权限。

侧边栏保持打开时，点击“采集商品信息”会在点击当下查询当前选中的 gigab2b 商品标签页，并从该页面会话请求商品基础信息和价格接口。商品数据会显示在面板里供核对，点击“提交”后发送给已配置的 FastAPI 服务。

## FastAPI 商品服务

点击顶部齿轮打开“商品服务 API”设置。填写 API 根地址，例如 `http://127.0.0.1:8000`，点击“保存并授权”；插件会请求 Chrome 授予该主机的访问权限。“测试服务”检查 `/health/live`，要求返回 `{ "status": "ok" }`。提交商品时使用 `POST {API 根地址}/api/v1/products/`。

API 地址保存在 `chrome.storage.local`。域名权限是可选权限，插件只在用户保存配置时申请；更换服务域名时需要再次授权。扩展 side panel 的请求依赖 Chrome host permission；若另有普通网页前端直接请求 FastAPI，再为该网页 origin 配置 FastAPI CORS。

## 生产构建

```bash
pnpm build
```

构建脚本先运行 `tsc -b` 做 TypeScript 项目检查，再由 Vite 生成生产扩展。输出目录是 `dist/`。可在 Chrome/Edge 扩展管理页通过“加载已解压的扩展程序”选择 `dist/`，进行生产构建验证或本地使用。发布时使用 `dist/` 内容制作发布包，不要提交 `dev-dist/` 或 `dist/`。

## 采集字段

- Item Code、Product Name
- Product Description（读取接口中的 `description_copy`）
- Original Price（原价）、Sale Price（促销价）、Discount（折扣）
- Available、Fulfillment
- Product Features、Main Color、Main Material、Bed Frame Material
- 组装产品长宽高重、包装长宽高重，以及接口返回的其他规格属性

采集器从 gigab2b 商品基础信息和价格接口解析字段，并从 `retail_ready_info.images` 保存原图名称和去除 URL 参数后的地址。原始接口快照会写入 `raw_payload.source_api`，并排除无关的卖家、仓储和履约细节。

## 草稿存储与 AI

旧的草稿、AI 优化和 Excel 导出页面代码仍保留，入口暂时隐藏。相关 AI Key、主题和模板自定义字段保存在扩展自己的 `chrome.storage.local` 中：

- **Gemini API**：可选择 Gemini 3.8 Flash、3.6 Flash 或 3.5 Flash-Lite。输入 Google Gemini API Key 后保存在本机扩展存储；商品名称、Features 和已采集规格会发送给 Google。请求使用 Gemini Interactions API，并关闭服务端交互存储。
- **DeepSeek API**：可选择 DeepSeek V4.1 Flash 或 V4 Pro，并填写 DeepSeek API Key。DeepSeek-R1 和 V3/V3.2 已作为停用选项标出：官方旧模型 API 已退役，不能继续通过旧模型名调用。
- **Gemini Nano**：无需 Key，通过 Chrome Prompt API 在本机生成。需要支持 Prompt API 的 Chrome 版本、设备和可用模型；不满足时扩展会提示原因。

生成结果包括 Product Title、5–8 条 About This Item、Product Description 和 Search Keywords。AI 文案是待审核草稿，请发布前人工核对商品事实、拼写及平台政策。

## 工程结构

```text
listing-loom/
├── manifest.json        # MV3 权限、后台脚本与侧边栏入口
├── public/icons/         # 128×128 SVG 源图与扩展所需 PNG 尺寸
├── index.html           # 侧边栏 HTML 入口
├── vite.config.ts       # Vite、CRXJS、Tailwind 和开发/生产输出配置
├── pnpm-lock.yaml       # pnpm 依赖锁定文件
├── src/
│   ├── main.tsx         # React 应用入口
│   ├── App.tsx          # 应用状态、采集和草稿操作
│   ├── ai/              # AI 模型、供应商调用、提示词和结果解析
│   ├── components/      # 侧边栏可复用 UI 组件
│   ├── api/             # FastAPI 商品提交与动态 API 主机权限
│   ├── background.ts    # 扩展 service worker；配置点击工具栏图标打开侧边栏
│   ├── gigaScraper.ts   # 从 gigab2b 商品和价格接口提取数据
│   ├── storage.ts       # chrome.storage.local 设置与旧草稿读写
│   ├── style.css        # Tailwind CSS 入口、主题和全局基础样式
│   └── types.ts         # 商品草稿数据类型
├── dev-dist/            # 开发服务器生成，加载到浏览器用于热更新
└── dist/                # 生产构建输出
```

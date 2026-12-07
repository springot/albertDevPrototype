# formcreate-wangeditor-pdf

适用于 Vue 3.5 和 Vue Router 4 的实验报告模块，包含表单记录列表、自定义表单配置和报告配置。报告预览在浏览器生成，导出通过浏览器的「打印 / 另存为 PDF」完成。

## 安装和接入

```sh
npm install formcreate-wangeditor-pdf vue@^3.5 vue-router@^4
```

也可以对本地打包产物执行 `npm install ./formcreate-wangeditor-pdf-0.1.1.tgz`。

```ts
import { createApp } from "vue";
import { createRouter, createWebHistory } from "vue-router";
import { createExperimentReport, createExperimentReportRoutes } from "formcreate-wangeditor-pdf";
import "formcreate-wangeditor-pdf/style.css";
import App from "./App.vue";

const router = createRouter({
  history: createWebHistory(),
  routes: createExperimentReportRoutes({ basePath: "/experiment-report" })
});

createApp(App).use(createExperimentReport()).use(router).mount("#app");
```

在 `App.vue` 中渲染 `<RouterView />`，访问 `/experiment-report` 进入记录列表。接入现有应用时，可将 `createExperimentReportRoutes()` 返回的路由合并到原有路由，并由应用配置侧栏菜单。若同一应用中挂载多套页面，可分别指定 `basePath` 和 `namePrefix`。

包也导出 `ExperimentFormRecords`、`ExperimentFormDesigner` 和 `ExperimentReportDesigner`。手动注册页面时，可用记录列表的 `formRoute` 和 `reportRoute` 属性配置两个导航按钮。表单业务组件包含二维表格、uPlot 曲线和实验参数，曲线和参数查询使用内置示例数据。

## 查看源码和调试

安装后可在 `node_modules/formcreate-wangeditor-pdf/src/` 查看原始的 Vue、TypeScript 和样式文件。应用继续通过包的公开入口调用编译后的 `dist/`，其中 JavaScript 和 CSS 保留可读格式，JavaScript 附带 source map。宿主应用的生产构建可按自己的配置压缩代码和生成 source map。

## 数据存储

默认使用浏览器 IndexedDB，表单配置、报告模板和记录保存在当前站点的浏览器中。可以注入实现了 `ExperimentReportDataSource` 的适配器接入后端；下列 HTTP 适配器与本仓库的实验报告开发接口兼容。

```ts
import { createExperimentReport, createHttpExperimentReportDataSource } from "formcreate-wangeditor-pdf/runtime";

const experimentReport = createExperimentReport({
  dataSource: createHttpExperimentReportDataSource("/api/experiment-report")
});

app.use(experimentReport);
```

HTTP 适配器使用这些相对路径：

| 路径           | 读取                             | 写入                             |
| -------------- | -------------------------------- | -------------------------------- |
| `/definition`  | `{ form } `，含定义和版本号      | 表单定义                         |
| `/records`     | `{ records }`，记录摘要列表      | 表单记录，返回 `{ record }` 摘要 |
| `/record?id=…` | `{ record }`，含填写值和表单定义 |                                  |
| `/draft`       | `{ report }`，报告模板可为空     | `{ content, elements }` 报告模板 |

用 `createBrowserExperimentReportDataSource("my-report-db")` 可以指定单机数据库名。表单定义和报告模板应来自应用信任的配置来源。

## 在当前仓库构建

```sh
npm run build:experiment-report
npm pack --workspace formcreate-wangeditor-pdf
```

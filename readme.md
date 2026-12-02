# Tamshen

一款简洁、克制的 Typecho 博客主题，适合记录设计、技术与日常内容。主题以清晰的文字层级、细线条和留白为主，兼顾桌面端与移动端阅读体验。

![Tamshen 主题展示](screenshot.png)

## 功能

- 响应式首页、分类、标签、作者和搜索结果
- 列表封面接近视口时加载，解码完成后淡入，复用浏览器图片缓存；移动端保持文字优先，不请求封面图片
- 文章目录、图片灯箱、代码高亮与 Mermaid 流程图
- 文章阅读量与游客点赞，眼睛 / 爱心小图标，自定义字段保存计数，后台可手动修正
- AJAX 评论、回复、管理员删除和评论模态框
- 归档与友情链接自定义页面
- 主题配置自动保存与恢复，另支持手动备份
- 本地 Vendor 与可选 CDN 回退
- CSS/JavaScript 兼容构建和 ZIP 发布工具

## 安装

1. 到 [GitHub Releases](https://github.com/Tamshen/Typecho-Theme-Tamshen/releases) 下载 `tamshen-版本号.zip` 附件，不要选 “Source code (zip)” 或 “Code → Download ZIP”。
2. 将安装包解压到 Typecho 的 `usr/themes/`。首次安装可用默认目录名 `tamshen`；已有自定义目录名时，手动更新应沿用原目录名。
3. 在 Typecho 后台进入“控制台 → 外观”，启用 Tamshen。
4. 进入主题设置完成首页、Logo、页脚和前端功能配置。

主题优先加载 `style.min.css` 和 `theme.min.js`；发布包已经包含压缩资源，无需在服务器安装 Node.js。

## 推荐搭配：TypechoPro

Tamshen 可以独立使用。如果你经常在前台编辑文章，或想给登录和评论加上本地验证码，推荐搭配 [TypechoPro](https://github.com/Tamshen/Typecho-Plugin-TypechoPro)。它把两项功能放在同一个插件设置页，**各自独立开关，默认关闭**。

| 模块 | 搭配 Tamshen 可以做什么 |
| :--- | :--- |
| **前台编辑工具栏** | 登录后，页面顶部显示全宽工具栏，可进入后台、撰写文章，或在当前文章和独立页面打开 Typecho 原生编辑器。Tamshen 会让站点导航避开工具栏，访客不会看到工具栏。 |
| **SVG 验证码** | 可为后台登录、文章评论或两者添加验证码。支持字母数字和数学题，图片由站点本机生成，不依赖外部验证码服务。 |

从 [TypechoPro 发布页](https://github.com/Tamshen/Typecho-Plugin-TypechoPro/releases) 下载安装包。在 Typecho 后台启用插件后，进入 **控制台 → 插件 → TypechoPro → 设置**，开启需要的模块并保存。只想用工具栏，无需开启验证码。插件的截图和使用说明见 [TypechoPro README](https://github.com/Tamshen/Typecho-Plugin-TypechoPro#readme)。

**从 2.1.x 升级？** Tamshen 2.2.0 不再内置前台工具栏和编辑弹窗。要保留这项体验，请开启 TypechoPro 的工具栏模块；不开启时，主题不预留顶部空间。原有后台编辑入口、浏览量和点赞字段不受影响。

## 主题设置

- 导航 Logo：留空时显示站点标题。
- 首页导语：配置首页标签和主标题，主标题支持换行。
- 默认封面：文章没有 `cover`、`thumb` 或正文图片时使用。
- 社交链接：每行填写 `名称|URL`。
- 代码高亮：默认开启。
- Mermaid：默认关闭，仅在需要时开启。
- Vendor CDN：开启后优先使用 CDN，失败时回退本地资源。
- 页脚：配置版权起始年份和主题设计署名。

### 配置自动恢复与手动备份

每次点“保存设置”，Tamshen 都会在 Typecho 的 `options` 表中额外保留一份最近配置。Typecho 切换到其他主题时会删除当前配置，但不会删除这份副本；重新启用 Tamshen 时，最近保存的设置会自动恢复。

- **备份当前配置**：把已保存的设置另存为一份手动备份。不会保存表单上尚未提交的改动，也不会被日常保存覆盖；再次手动备份才会替换它。
- **恢复手动备份**：恢复后，这份配置也会成为切回主题时自动使用的最近配置。

配置和备份都只存数据库，不读写 PHP 配置文件。备份不包含文章、评论、主题文件或 Typecho 的全站首页设置。

## 在线更新

在 Typecho 后台进入“控制台 → 外观 → 设置外观”，在“主题在线更新”中点“检查更新”。后台只在手动检查时读取 GitHub 最新正式发行版，不检查预发布版本或开发分支，也不会自动安装。检测结果有效期为 15 分钟；有新版时再点“更新至 …”确认安装。

- 版本检查读取 GitHub 官方 `/releases/latest` 跳转和同一版本的 `update.json` 附件，不调用 REST API，也不需要 Token。没有校验清单的发行版仍会显示版本号，但只能手动安装。
- 在线安装需要 PHP HTTPS 文件访问、`ZipArchive`、可写的主题目录与上级目录，以及 PHP 默认临时目录（Linux 上通常为 `/tmp`）。无需为主题指定暂存路径；PHP 临时目录必须在网站公开目录之外，并与主题安装目录位于同一文件系统。服务器需能访问 GitHub 网页与 Release 下载域名。
- 安装目标以 Typecho 当前启用的主题目录为准。使用自定义目录名时，确认 Typecho 已启用该目录；更新后会保留目录名，不会新建或覆盖旁边的 `tamshen` 目录。
- Git 工作区、独立挂载的主题目录和符号链接目录只提示新版，不从后台覆盖；请用原有部署方式更新。
- 缺少可用的 `ZipArchive`、目录写权限或安全的暂存位置时，后台会说明原因，不提供安装按钮。检查版本不会创建暂存目录。
- 更新先在私有目录完成下载、SHA-256 校验、解压和结构检查，再备份并切换目录。下载或解压失败不会改动当前主题；切换失败会尝试恢复。关闭浏览器不取消服务端已开始的安装，重开后台可检查当前版本。若服务器进程被强制终止，可能需要从备份手动恢复。数据库里的主题设置不受影响，自定义主题文件不会合并到新版。
- 备份保存在 PHP 临时目录下的 `.tamshen-update-*` 私有目录，不会在站点上级目录另建暂存区。系统可能自动清理临时文件；要长期保留备份，请及时另存。如需手动回滚，先备份当前目录，再将对应旧版恢复到 Typecho 当前启用的主题目录，保留原目录名。

## 文章点赞

已发布且可阅读的文章会在阅读量旁显示“0 赞”。游客无需登录，点击成功后变为“已赞”，刷新后保留状态；暂不提供取消点赞。请求失败会显示重试提示，不会提前增加页面数字。禁用 JavaScript 时使用普通表单提交并返回文章。

与阅读量一样，点赞数保存在 Typecho 原生自定义字段 `theme_likes` 中。后台编辑文章时，在“自定义字段 → 点赞数”可查看和手动修正，正常保存会保留该字段。编辑器中打开的是当时的计数，发布时以表单提交值为准，与手动修正阅读量的行为一致。不新建表，不使用 `options` 保存访客记录；全部读写使用 Typecho 数据库 API 和查询构造器，由其适配数据库。

游客无需登录。点赞成功后设置有效期一年的 `theme_liked_文章ID` Cookie，配合按钮提交期间禁用，避免常规重复点击；数据库只存计数，不记录访客、IP 或账户信息。清除 Cookie、更换浏览器，或同一浏览器在 Cookie 生效前并发提交，仍可能再次计数；这是与阅读量类似的轻量统计，不是严格防刷或投票系统。

匿名提交令牌用于校验请求，文章页响应使用 `private, no-store`，部署 CDN/页面缓存时不可强制共享缓存此类页面。

## 自定义页面

### 归档

新建独立页面，并选择“时间归档”模板。页面会按年份展示全部文章。

### 友情链接

新建独立页面，选择“友情链接”模板。在“自定义字段 → 友情链接”中直接添加链接，填写名称、网址、简介和图片地址；已有友链默认折叠为名称和网址，点击展开编辑，新增链接自动展开。简介与图片地址使用等高多行编辑框。支持不展开就移除、上移、下移，并使用 Typecho 原有的草稿、自动保存和发布流程。在前台 iframe 编辑页面时也可使用。

可视化表单仍保存为 `linksJson` JSON 数组，兼容已有数据。点击“编辑原始 JSON”可切换到源码编辑，已有格式错误的内容会保留并提示修正，不会被清空。也可在禁用 JavaScript 时直接填写原始字段：

```json
[
  {
    "name": "Typecho",
    "url": "https://typecho.org",
    "description": "Typecho 官方站点",
    "image": ""
  }
]
```

`name` 和 `url` 必填，`description` 和 `image` 可留空。友情链接页面支持正文内容和评论。

## 开发

需要 Node.js 18 或更高版本。主题没有前端框架，直接编辑 PHP、CSS 和 JavaScript：

- 样式源文件：`static/css/style.css`
- 脚本源文件：`static/js/theme.js`
- 模板与配置：根目录 PHP 文件
- PHP 辅助逻辑：`function/`
- 构建工具：`tools/`

`style.min.css` 和 `theme.min.js` 是生成产物，禁止直接编辑。开发前删除这两个文件，主题会自动回退加载源文件。开发期间不需要执行构建。

常用检查：

```sh
find . -maxdepth 2 -name '*.php' -exec php -l {} \;
node --check static/js/theme.js
cd tools
npm install
npm run css:audit
```

## 发布

日常在 `dev` 开发。准备发布时，在 `dev` 提高 `index.php` 文件头里的 `@version`（格式 `X.Y.Z`），再通过 PR 合入 `main`。版本号也用于 CSS/JavaScript 缓存参数和 ZIP 文件名。

`dev` 和 PR 只做构建与校验；`main` 的 GitHub Actions 在测试通过后，用该提交创建 `vX.Y.Z` 正式 Release，自动上传主题 ZIP 和 `update.json`。版本已发布时跳过，不需要手动打标签、上传或填写 Token。

如只需本地打包或排查构建问题，可执行：

```sh
cd tools
npm install
npm run package
npm run check
```

`npm run package` 会自动构建压缩资源，并输出：

```text
dist/tamshen-版本号.zip
dist/update.json
```

安装包只收录发布白名单中的主题模板、运行资源、说明和第三方许可证，解压后得到 `tamshen/` 目录。Git 数据、开发工具、Node.js 依赖、本地配置、数据库和日志不会进入安装包。Git 源码导出也会排除开发工具等杂项，但不能替代带已构建资源的正式安装包。

`update.json` 记录版本、附件名和 ZIP 的 SHA-256，不放进 ZIP；生成后不要修改 ZIP。仅在必须手动发版时，从干净的工作区构建，把 ZIP 和清单一起上传到同一个正式 Release。

上传前可在主题根目录执行 `php tools/test-update.php /path/to/typecho dist/tamshen-版本号.zip`，检查发布包能否被更新器接受，并在临时目录中验证备份和回滚。

## 兼容性

最低浏览器基线：

- Chrome / Edge 84+
- Firefox 78 ESR+
- Safari 14.1+

View Transitions 和原生图片懒加载采用渐进增强，不支持时会自动使用普通行为。

## License

第三方资源许可证位于 `static/js/vendor/`。主题设计与开发：[@Tamshen](https://github.com/Tamshen)。

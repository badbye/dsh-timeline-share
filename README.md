# Timeline Share for DeepSeek Harness

Share one session’s live Timeline using a revocable read-only link. A visitor can follow tasks, open change history, switch trees, zoom the report timeline and drill into child reports. Viewing choices stay in that browser.

**Compatibility** · DSH Web / Desktop 0.4.0-rc.1 with the built-in Timeline enabled. The repository root is the installable bundle `@local/timeline-share`. It ships the browser assets and requires no build scripts at installation.

## Install from GitHub

Use the DSH plugin manager on the intended profile. Install the public Git URL pinned to the **full commit SHA** of a reviewed release. For example, the following prints the installation spec for the v1.0.2 lightweight tag.

```sh
repo=https://github.com/badbye/dsh-timeline-share.git
git ls-remote --exit-code "$repo" refs/tags/v1.0.2 |
  awk -v repo="$repo" 'length($1)==40 {print "git+" repo "#" $1}'
```

Paste the resulting string in the plugin manager, or use it as the target of `plugin_manager` with action `install_bundle`. Check that the operation is applied and the plugin is active. Keep DSH compatibility checks enabled. The npm private flag prevents accidental registry publication and does not prevent Git installation.

## Use and revoke

Open Timeline in the chosen session and select **Share** in the top right. Review the disclosure, choose **Start sharing**, then **Copy link**. A read-only field lets you copy manually if the clipboard is unavailable. Choose **Sharing → Stop sharing** to invalidate the link and close existing subscriptions.

The compact button uses an icon. If the panel is too narrow, the title is owned by another provider, or the layout is unfamiliar, right-click the Timeline tab and choose **Manage timeline sharing**. The plugin leaves the native panel, controls and composer in place. Its optional header adapter depends on the current sidebar, DockKit and Timeline markup.

**Treat a link as a secret.** Sharing is off by default. Anyone with the complete link can access this session's current and future projected tasks, notes, history, reports and discussions without signing in. Free text may contain private information despite filtering. A link can be forwarded or retained in browser history or the clipboard. Revocation cannot recover previously saved content.

Links live in Host memory. Session release, plugin unload or Host restart can end a share. The recipient must be able to reach the same DSH origin. Loopback addresses only work locally. DSH may reject cross-site navigation, in which case paste the full link in the address bar. Use a trusted network and HTTPS for sensitive content. This package does not expose a new port or configure network access.

## Updates

Updates are manual. For a Git installation pinned to a commit, the DSH 0.4.0-rc.1 plugin manager supports a higher semantic version from the same repository and directory, pinned to another full SHA. Use the Git update action where available. The corresponding authenticated Remote method is `pluginManager/updateBundle` with `name`, `version` and `options.spec`. The agent tool's `set_plugin` does not pull Git changes. If only install/remove actions are available, plan a removal and fresh pinned installation when no links are in use. Updates may unload the plugin and invalidate links.

## 中文说明

在目标 DSH 的插件管理器中安装上面命令输出的 Git 地址。请保留完整提交哈希，以便日后从同一仓库手动更新。首次安装后，确认插件已启用且运行正常。更新要求更高版本号和新的完整提交哈希，不会自动跟随主分支。更新或卸载可能导致全部旧链接失效。

在指定会话的时间线右上角点击「分享」，阅读提示后开启并复制链接。剪贴板不可用时可手动复制。面板过窄或布局不兼容时，可右键点击时间线标签，选择「管理时间线分享」。访客只能浏览，不能管理分享或编辑内容。持有链接的人无需登录即可查看当前及后续任务、历史、报告和讨论。链接可以转发，请先检查敏感信息。点击「分享中」可以停止分享。

## Development

Host entry, display filter and owner UI are maintained directly in `index.js`, `display.js` and `client.js`. The viewer is built separately under `dev/`. With Node 24, npm, Chrome and a trusted installation of `@deepseek-ai/dsh-timeline` 0.4.0-rc.1 containing its source and license, run the following in a clean checkout.

```sh
cd dev
npm ci --ignore-scripts
export DSH_TIMELINE_DIR="/path/to/node_modules/@deepseek-ai/dsh-timeline"
# For an ASAR path, also set DSH_ELECTRON to the matching Electron executable.
npm run build
npm test
git diff -- ../viewer.js ../viewer.css ../NOTICE.txt
```

The build validates the upstream package, stages temporary source in the ignored work directory and adapts Timeline presentation components. It removes write controls, uses plain text for Markdown and binds navigation to local state. No upstream source checkout or DSH profile is needed at runtime beyond the installed host and Timeline. Tests use synthetic sessions and temporary loopback fixtures. Recheck the header adapter, projection format and native APIs before changing the DSH version constraint.

## Attribution

This independent plugin includes adapted MIT-licensed Timeline UI and styles from [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) and bundled React and D3 components. See [NOTICE.txt](NOTICE.txt) for third-party copyrights and terms.

# Timeline Share for DeepSeek Harness

Share one session’s live Timeline using a revocable read-only link. A visitor can follow tasks, open change history, switch trees, zoom the report timeline and drill into child reports. Viewing choices stay in that browser.

**Compatibility** · DSH Web / Desktop 0.4.0-rc.1 with the built-in Timeline enabled. The repository root is the installable bundle `@local/timeline-share`. It ships the browser assets and requires no build scripts at installation.

## Install from GitHub

Use the DSH plugin manager on the intended profile. Install the public Git URL pinned to the **full commit SHA** of a reviewed release. The following prints the installation spec for the v1.1.0 lightweight tag.

```sh
repo=https://github.com/badbye/dsh-timeline-share.git
git ls-remote --exit-code "$repo" refs/tags/v1.1.0 |
  awk -v repo="$repo" 'length($1)==40 {print "git+" repo "#" $1}'
```

Paste the resulting string in the plugin manager, or use it as the target of `plugin_manager` with action `install_bundle`. Check that the operation is applied and the plugin is active. Keep DSH compatibility checks enabled. The npm private flag prevents accidental registry publication and does not prevent Git installation.

## Use and revoke

Open Timeline in the chosen session and select **Share** in the top right. Review the disclosure, choose **Start sharing**, then **Copy link**. A read-only field lets you copy manually if the clipboard is unavailable. Choose **Sharing → Stop sharing** to invalidate the link and close existing subscriptions.

The compact button uses an icon. If the panel is too narrow, the title is owned by another provider, or the layout is unfamiliar, right-click the Timeline tab and choose **Manage timeline sharing**. The plugin leaves the native panel, controls and composer in place. Its optional header adapter depends on the current sidebar, DockKit and Timeline markup.

**Treat a link as a secret.** Sharing is off by default. Anyone with the complete link can access this session's current and future projected tasks, notes, history, reports and discussions without signing in. Free text may contain private information despite filtering. A link can be forwarded or retained in browser history or the clipboard. Revocation cannot recover previously saved content.

From 1.1.0, the DSH credential store keeps the token, session ID and creation time for each active share. The plugin reloads the Timeline from the original session on demand. Restarting or releasing a session keeps its token. If the address changes, copy the link again to use the new address with the same token. Stop sharing before uninstalling to prevent access from resuming after reinstallation. Starting again after a stop creates a different token. Legacy in-memory links must be created again once. Loopback addresses only work locally. Use a trusted network and HTTPS for sensitive content.

## Updates

Updates are manual. For a Git installation pinned to a commit, the DSH 0.4.0-rc.1 plugin manager supports a higher semantic version from the same repository and directory, pinned to another full SHA. Use the Git update action where available. The corresponding authenticated Remote method is `pluginManager/updateBundle` with `name`, `version` and `options.spec`. The agent tool's `set_plugin` does not pull Git changes. If only install/remove actions are available, plan a removal and fresh pinned installation when no links are in use. Updates may unload the plugin and invalidate links.

## 中文说明

在目标 DSH 的插件管理器中安装上面命令输出的 Git 地址。请保留完整提交哈希，以便日后从同一仓库手动更新。首次安装后，确认插件已启用且运行正常。

从 1.1.0 起，DSH 凭据库保存分享令牌、会话标识和创建时间。首次访问按需读取原会话的时间线。重启或释放会话不会撤销令牌。地址未变时原链接可继续使用，域名或端口改变后重新复制即可。停止分享后再开启会生成新令牌。卸载前请先停止分享，避免重装后恢复访问。早期版本的内存链接升级后需重新开启一次。

在指定会话的时间线右上角点击「分享」，阅读提示后开启并复制链接。剪贴板不可用时可手动复制。面板过窄或布局不兼容时，可右键点击时间线标签，选择「管理时间线分享」。访客只能浏览，不能管理分享或编辑内容。持有链接的人无需登录即可查看当前及后续任务、历史、报告和讨论。链接可以转发，请先检查敏感信息。点击「分享中」可以停止分享。

## Development

Host entry, display filter and owner UI are maintained directly in `index.js`, `display.js` and `client.js`. The viewer is built separately under `dev/`. With Node 24, npm, Chrome and a trusted installation of `@deepseek-ai/dsh-timeline` 0.4.0-rc.1 containing its source and license, run the following in a clean checkout.

```sh
cd dev
npm ci --ignore-scripts
export DSH_TIMELINE_DIR="/path/to/node_modules/@deepseek-ai/dsh-timeline"
# For an ASAR path, also set DSH_ELECTRON to the matching Electron executable.
npm run build
ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" tests/restart.cjs # Desktop with DSH_INSTALL_DIR set
npm test
git diff -- ../viewer.js ../viewer.css ../NOTICE.txt
```

The build validates the upstream package, stages temporary source in the ignored work directory and adapts Timeline presentation components. It removes write controls, uses plain text for Markdown and binds navigation to local state. No upstream source checkout or DSH profile is needed at runtime beyond the installed host and Timeline. Tests use synthetic sessions and temporary loopback fixtures. Recheck the header adapter, projection format and native APIs before changing the DSH version constraint.

## Attribution

This independent plugin includes adapted MIT-licensed Timeline UI and styles from [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) and bundled React and D3 components. See [NOTICE.txt](NOTICE.txt) for third-party copyrights and terms.

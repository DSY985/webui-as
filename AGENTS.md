# Afisha WebUI 元服务维护说明

## 当前源码

- 版本：1.0.13（1000013）。
- 站点：`https://www.afisha.ru/`。
- Bundle：`com.atomicservice.6917621348930095147`。
- 类型：atomicService。
- 入口：`EntryAbility` 直接加载 `pages/Template`。
- 本目录采用 codetask 已同步源码，来源、完整性和验收状态见上级 `SOURCE_SYNC.json`。

## 构建和签名

在上级项目目录执行 `sh tools/build-unsigned.sh`。此公开工程不包含本地签名配置或设备 Profile。
需要私有真机安装包时，遵循仓库签名技能及用户约定，在用户自己的华为开发者账号中核对当时完整设备清单，再准备和验证对应签名。不要复用旧文档中的固定设备、Peer 或本地路径。

## 翻译与验收

Afisha 为动态 PWA。保留现有工具栏触发的受控翻译和 SDK 接线，优先使用页面配置处理可见区域、滚动后动态文本、缓存和请求合并。
不要将全量 `translate.execute()` 作为大页面漏译的默认修复方式。重复文本的所有 DOM 实例都应更新，网络请求可按源文本去重。
保留价格、货币、表单、脚本、SVG、Canvas 等安全边界。当前配置位于 `entry/src/main/resources/rawfile/profiles/template_config.json`。

源码同步、未签名构建和既有记录均不等于新的设备或业务验收。登录、验证码、订购和支付须遵循用户授权及测试契约边界。

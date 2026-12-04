# feat: 3 ~ feat: 6.6 变更文件树

范围：`a604fadf^..当前工作区`（HEAD `c827c8af` + 未提交改动）。仅包含当前项目仍存在的 `.vue` / `.ts` / `.css` 文件，已排除 `.md`、测试文件与 `fonts/*`；已删除文件不列入。共 44 个文件，已剔除应用级成员/发布审批等与 140591776 无关的文件；含本次新增 `observation-scope-alert.vue`、迁入 `member/composables/` 的 2 个 hook、集中权限 hook `use-space-role-permission.ts`、`api/modules-temp` 临时接口层，以及 `env/observability.vue` 的本轮改动。

在 `feat: 1`（`ccc70c84`）或 `feat: 2`（`a05c9b59`）中实际变更过的文件为 0 个，因此本树无 tag。

```text
└── src
    ├── composables
    │   ├── use-space-role-permission.ts
    │   └── use-space-roles.ts
    ├── pages
    │   ├── application
    │   │   └── detail
    │   │       ├── deploy
    │   │       │   ├── instance-list
    │   │       │   │   └── full-update.vue
    │   │       │   ├── deploy.vue
    │   │       │   ├── feature-env.vue
    │   │       │   ├── quickly-deploy-form.vue
    │   │       │   ├── quickly-deploy.vue
    │   │       │   └── remove-deploy.vue
    │   │       ├── helm-deploy
    │   │       │   ├── deploy-application.vue
    │   │       │   ├── deploy-history.vue
    │   │       │   ├── index.vue
    │   │       │   └── preview-rollback.vue
```

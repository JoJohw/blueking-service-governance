<!--
 - TencentBlueKing is pleased to support the open source community by making
 - 蓝鲸智云 - 服务治理 (BlueKing Service Governance) available.
 - Copyright (C) Tencent. All rights reserved.
 - Licensed under the MIT License (the "License"); you may not use this file except
 - in compliance with the License. You may obtain a copy of the License at
 -
 -  http://opensource.org/licenses/MIT
 -
 - Unless required by applicable law or agreed to in writing, software distributed under
 - the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND,
 - either express or implied. See the License for the specific language governing permissions and
 - limitations under the License.
 -
 - We undertake not to change the open source license (MIT license) applicable
 - to the current version of the project delivered to anyone in the future.
-->

<template>
  <main class="flex h-[calc(100%+32px)] -mx-[24px] -my-[16px] min-h-0 bkms-bg-page">
    <!-- 骨架屏必须包住整个 ResizeLayout：只包主区会让侧栏在加载态空白 -->
    <Skeleton
      :loading="pageLoading"
      theme="gray"
    >
      <template #loading>
        <div class="flex h-full w-full">
          <div class="w-[280px] shrink-0 flex flex-col gap-[12px] px-[16px] py-[12px]">
            <Layout.shape
              height="32"
              width="100%"
            />
            <Layout.shape
              height="32"
              width="100%"
            />
            <Layout.shape
              height="36"
              width="100%"
            />
            <Layout.shape
              height="36"
              width="100%"
            />
          </div>
          <div class="flex-1 flex flex-col gap-[16px] px-[24px] py-[18px]">
            <Layout.shape
              height="20"
              width="160"
            />
            <Layout.shape
              height="40"
              width="100%"
            />
            <div class="flex items-center gap-[16px]">
              <Layout.shape
                height="20"
                width="110"
              />
              <Layout.shape
                height="20"
                width="50%"
              />
            </div>
            <Layout.table :rows="8" />
          </div>
        </div>
      </template>
      <ResizeLayout
        :border="false"
        class="flex-1 min-w-0 min-h-0"
        collapsible
        :initial-divide="280"
        :max="400"
        :min="280"
      >
        <template #aside>
          <div class="h-full w-full bkms-bg-page flex flex-col min-h-0">
            <div class="px-[16px] py-[12px]">
              <Radio.Group
                v-model="perspective"
                class="perspective-switch mb-[12px] flex w-full"
                type="capsule"
              >
                <Radio.Button label="role">{{ $t('角色视角') }}</Radio.Button>
                <Radio.Button label="member">{{ $t('成员视角') }}</Radio.Button>
              </Radio.Group>
              <Button
                v-if="perspective === 'role'"
                v-bk-tooltips="{ content: $t('仅空间管理员可以修改'), disabled: canManage }"
                class="w-full mb-[12px] !bkms-bg-card"
                :disabled="!canManage"
                @click="openRoleCreate()"
              >
                <Plus
                  :height="24"
                  :width="24"
                />
                {{ $t('新建角色') }}
              </Button>
              <Button
                v-else
                v-bk-tooltips="{ content: $t('仅空间管理员可以修改'), disabled: canManage }"
                class="w-full mb-[12px] !bkms-bg-card"
                :disabled="!canManage"
                @click="isAddMemberShow = true"
              >
                <Plus
                  :height="24"
                  :width="24"
                />
                {{ $t('添加成员') }}
              </Button>
              <Input
                v-model.trim="keyword"
                clearable
                :placeholder="perspective === 'role' ? $t('搜索角色名称') : $t('搜索用户名')"
                type="search"
              />
            </div>
            <EntityListRow
              v-if="perspective === 'role'"
              :active="activeId === 'all'"
              :count="memberTotal"
              divided
              @select="activeId = 'all'"
            >
              <span class="inline-flex shrink-0 w-[20px] justify-center">
                <i
                  :class="[
                    'bkms-icon bkms-icon-quanbu-xuanzhong text-[14px]',
                    activeId === 'all' ? 'bkms-text-brand' : 'bkms-text-secondary',
                  ]"
                ></i>
              </span>
              <span class="text-[12px] truncate ml-[8px]">{{ $t('全部') }}</span>
            </EntityListRow>
            <div
              v-if="currentList.length"
              class="flex-1 overflow-auto mb-[16px]"
              :class="{ 'mt-[8px]': perspective === 'role' }"
            >
              <template v-if="perspective === 'role'">
                <EntityListItem
                  v-for="role in filteredRoles"
                  :key="role.roleCode"
                  :active="isSelected(role.roleCode)"
                  :entity="role"
                  type="role"
                  @select="selectRole(role.roleCode)"
                >
                  <template #actions>
                    <!-- 角色（含内置）可见：克隆到新角色；无管理权限时置灰，上层拦截 -->
                    <i
                      v-bk-tooltips="actionTip($t('克隆'))"
                      class="bkms-icon bkms-icon-clone p-[3px] text-[16px]"
                      :class="actionClass()"
                      @click="openRoleCreate(role)"
                    ></i>
                    <!-- 内置角色常驻只读：不挂 click，图标只承载不可重命名提示 -->
                    <EditLine
                      v-if="role.builtin"
                      v-bk-tooltips="canManage ? $t('内置角色不可重命名') : $t('仅空间管理员可以修改')"
                      class="p-[3px] text-[16px] bkms-text-disabled cursor-not-allowed"
                    />
                    <!-- 自定义角色：可管理时重命名；无管理权限时置灰 -->
                    <EditLine
                      v-else
                      v-bk-tooltips="actionTip($t('重命名'))"
                      class="p-[3px] text-[16px]"
                      :class="actionClass()"
                      @click="openRoleRename(role)"
                    />
                    <!-- 内置角色常驻只读：不挂 click，图标只承载不可删除提示 -->
                    <Del
                      v-if="role.builtin"
                      v-bk-tooltips="canManage ? $t('内置角色不可删除') : $t('仅空间管理员可以修改')"
                      class="p-[3px] text-[16px] bkms-text-disabled cursor-not-allowed"
                    />
                    <!-- 自定义角色：可管理时删除，带二次确认；无管理权限时置灰 -->
                    <Del
                      v-else
                      v-bk-tooltips="actionTip($t('删除'))"
                      class="p-[3px] text-[16px]"
                      :class="actionClass('danger')"
                      @click="requestDeleteRole(role)"
                    />
                  </template>
                </EntityListItem>
              </template>
              <template v-else>
                <EntityListItem
                  v-for="row in filteredMembers"
                  :key="row.username"
                  :active="activeMember === row.username"
                  :entity="row"
                  type="user"
                  @select="activeMember = row.username"
                >
                  <template #actions>
                    <!-- 成员可见：可管理时移出空间，带二次确认；无管理权限时置灰 -->
                    <Del
                      v-bk-tooltips="actionTip($t('删除'))"
                      class="p-[3px] text-[16px]"
                      :class="actionClass('danger')"
                      @click="handleDeleteMember(row.username)"
                    />
                  </template>
                </EntityListItem>
              </template>
            </div>
            <div
              v-else
              class="flex-1 overflow-auto"
            >
              <TableException
                v-if="keyword"
                type="search"
                @clear="keyword = ''"
              />
              <div
                v-else
                class="py-[16px] px-[12px] text-[12px] bkms-text-disabled text-center"
              >
                {{ $t('暂无数据') }}
              </div>
            </div>
            <div class="px-[16px] py-[12px] border-t bkms-line-light">
              <Button
                text
                theme="primary"
                @click="isMatrixShow = true"
                >{{ $t('查看内置权限模型') }}</Button
              >
            </div>
          </div>
        </template>
        <template #main>
          <div class="flex-1 min-w-0 min-h-0 h-full overflow-auto bkms-bg-card">
            <!-- 视图一：角色视角选中某个具体角色时的详情，默认视图 -->
            <SpaceRoles
              v-if="perspective === 'role' && activeId !== 'all'"
              v-model:active-id="activeId"
              :app-list="appList"
              :can-manage="canManage"
              :env-list="envList"
              @add-member="openRoleMember"
              @edit-permission="openRolePermission"
              @edit-scope="openRoleScope"
              @remove-member="removeRoleMember"
            />
            <!-- 视图二：成员视角，展示某个成员所有角色的只读范围与权限 -->
            <MemberPerspective
              v-else-if="perspective === 'member'"
              :app-list="appList"
              :can-manage="canManage"
              :env-list="envList"
              :member="currentMember"
            />
            <!-- 视图三：角色视角选中「全部」时的成员表 -->
            <MemberTable
              v-else-if="perspective === 'role'"
              :app-list="appList"
              :can-manage="canManage"
              :env-list="envList"
              role-filter="all"
              @add-member="isAddMemberShow = true"
            />
          </div>
        </template>
      </ResizeLayout>
    </Skeleton>
  </main>

  <Sideslider
    v-model:is-show="isMatrixShow"
    :title="$t('内置权限模型')"
    :width="960"
  >
    <PermissionMatrix class="px-[24px] pt-[18px]" />
  </Sideslider>

  <!-- 成员视角的「添加成员」：把用户加进空间，可同时选角色 -->
  <MemberAddSlider
    v-model:is-show="isAddMemberShow"
    :app-list="appList"
    :can-manage="canManage"
    :env-list="envList"
    @added="handleMemberAdded"
  />

  <!-- 角色视角的「新建角色」和「克隆」，source 为克隆来源；不带成员 -->
  <RoleCreateDrawer
    v-model:is-show="isRoleCreateShow"
    :app-list="appList"
    :env-list="envList"
    :source="roleCreateSource"
    @created="handleRoleCreated"
  />

  <!-- 角色详情「编辑生效范围」：应用 + 环境，改动会同时影响该角色成员 -->
  <RoleScopeDrawer
    v-model:is-show="isRoleScopeShow"
    :app-list="appList"
    :env-list="envList"
    :role="actionRole"
  />

  <!-- 角色详情「编辑权限」：勾选角色能做的操作 -->
  <RolePermissionDrawer
    v-model:is-show="isRolePermissionShow"
    :role="actionRole"
  />

  <!-- 角色详情「添加成员」：只往当前角色加人，和上面的空间添加成员不同 -->
  <RoleMemberDialog
    v-model:is-show="isRoleMemberShow"
    :role="actionRole"
    @saved="syncActiveRole"
  />

  <!-- 角色详情「重命名」，校验空间内重名 -->
  <RoleRenameDialog
    v-model:is-show="isRoleRenameShow"
    :role="actionRole"
    @saved="syncActiveRole"
  />
</template>

<script setup lang="ts">
  import { computed, h, onMounted, ref, watch } from 'vue';

  import { Button, InfoBox, Input, Message, Radio, ResizeLayout, Sideslider } from 'bkui-vue';
  import { Del, EditLine, Plus } from 'bkui-vue/lib/icon';
  import { useI18n } from 'vue-i18n';
  import { SpaceRoleService } from '~/api/modules-temp/space-roles';
  import { AppService, EnvService, WorkspaceService } from '~/api/modules/v1';
  import Layout from '~/components/skeleton/skeleton-layout';
  import { loadSpaceRoles, spaceRolesState } from '~/composables/use-space-roles';
  import { useSpaceStore } from '~/stores/space';

  import EntityListItem from './components/entity-list-item.vue';
  import EntityListRow from './components/entity-list-row.vue';
  import { type RemoveMemberParams, useSpaceRoleUpdate } from './composables/use-space-role-update';
  import PermissionMatrix from './role/permission-matrix.vue';
  import RoleCreateDrawer from './role/role-create-drawer.vue';
  import RoleMemberDialog from './role/role-member-dialog.vue';
  import RolePermissionDrawer from './role/role-permission-drawer.vue';
  import RoleRenameDialog from './role/role-rename-dialog.vue';
  import RoleScopeDrawer from './role/role-scope-drawer.vue';
  import SpaceRoles from './role/space-roles.vue';
  import MemberAddSlider from './user/member-add-slider.vue';
  import MemberPerspective from './user/member-perspective.vue';
  import MemberTable from './user/member-table.vue';

  import type { AppInfoOutputObj } from '~/@types/v1/app';
  import type { EnvOutput } from '~/@types/v1/env';
  import type { SpaceRoleOutputObj } from '~/api/modules-temp/v1/space-roles.d';
  import type { WorkspaceDetailWithAdminOutputObj } from '~/api/modules-temp/v1/workspace.d';

  const spaceStore = useSpaceStore();
  const { t } = useI18n();
  const { removeRoleMember: updateRemoveRoleMember } = useSpaceRoleUpdate();

  const keyword = ref('');
  const perspective = ref<'member' | 'role'>('role');
  /** 'all' 是「全部成员」视图的哨兵值，不对应任何真实角色 */
  const activeId = ref('');
  const activeMember = ref('');
  const initLoading = ref(true);
  const rolesLoading = ref(true);
  /** 工作空间详情/应用环境列表与角色列表是两条独立请求，任一未回来都保持骨架屏 */
  const pageLoading = computed(() => initLoading.value || rolesLoading.value);

  // 弹层状态
  const isMatrixShow = ref(false);
  const isAddMemberShow = ref(false);
  const isRoleCreateShow = ref(false);
  const isRoleScopeShow = ref(false);
  const isRolePermissionShow = ref(false);
  const isRoleMemberShow = ref(false);
  const isRoleRenameShow = ref(false);
  /** 非 null 表示克隆，新建角色时为 null */
  const roleCreateSource = ref<null | SpaceRoleOutputObj>(null);
  /** 角色编辑类弹层共用的操作对象，不随视图切换清空 */
  const actionRole = ref<null | SpaceRoleOutputObj>(null);
  const workspace = ref<WorkspaceDetailWithAdminOutputObj>();
  const appList = ref<AppInfoOutputObj[]>([]);
  const envList = ref<EnvOutput[]>([]);

  /** 管理权限取自工作空间详情，角色列表本身不包含这个信息 */
  const canManage = computed(() => Boolean(workspace.value?.currentUserIsSpaceAdmin));
  const currentMember = computed(() => memberRows.value.find(row => row.username === activeMember.value) || null);
  const currentList = computed(() => (perspective.value === 'role' ? filteredRoles.value : filteredMembers.value));
  /** 成员去重后的总数，与 memberRows 分开算，避免为计数重复构建聚合表 */
  const memberTotal = computed(() => new Set(roles.value.flatMap(role => role.members)).size);
  const roles = computed(() => spaceRolesState.roles);
  const filteredRoles = computed(() => {
    const text = keyword.value.trim().toLowerCase();
    if (!text) return roles.value;
    return roles.value.filter(role => role.name.toLowerCase().includes(text));
  });
  /** 从一个角色多次出现的成员里聚合成「人 → 所属角色列表」 */
  const memberRows = computed(() => {
    const byUser = new Map<string, SpaceRoleOutputObj[]>();
    for (const role of roles.value) {
      for (const username of role.members) {
        byUser.set(username, [...(byUser.get(username) || []), role]);
      }
    }
    return [...byUser]
      .map(([username, memberRoles]) => ({ roles: memberRoles, username }))
      .sort((left, right) => left.username.localeCompare(right.username));
  });
  const filteredMembers = computed(() => {
    const text = keyword.value.trim().toLowerCase();
    if (!text) return memberRows.value;
    return memberRows.value.filter(row => row.username.toLowerCase().includes(text));
  });

  /** 只读态只做视觉禁用；真正的权限兜底在各操作函数里，避免漏拦 */
  function actionClass(tone: 'danger' | 'default' = 'default') {
    if (!canManage.value) return 'cursor-not-allowed bkms-text-disabled';
    return tone === 'danger'
      ? 'cursor-pointer bkms-text-secondary hover:text-bkms-danger-2'
      : 'cursor-pointer bkms-text-secondary hover:bkms-text-brand';
  }

  /** 把「仅空间管理员可修改」收敛到一处，避免每个按钮重复拼 tooltip */
  function actionTip(label: string) {
    return canManage.value ? label : t('仅空间管理员可以修改');
  }

  /** 删除确认的通用内容：对象名称 + 灰底影响说明 */
  function confirmContent(label: string, name: string, notice: string) {
    return h('div', [
      h('div', [`${label}：`, h('span', { class: 'bkms-text-title' }, name)]),
      h('p', { class: 'mt-[16px] px-[16px] py-[12px] bkms-bg-page' }, notice),
    ]);
  }

  /** 从空间维度移除成员，会退出他的所有角色；与 removeRoleMember 的单角色移除不同 */
  function handleDeleteMember(username: string) {
    if (!canManage.value) return;
    InfoBox({
      title: t('确定删除该成员？'),
      contentAlign: 'left',
      content: confirmContent(t('成员'), username, t('删除后该用户将退出此空间的所有角色，请谨慎操作！')),
      confirmText: t('删除'),
      cancelText: t('取消'),
      confirmButtonTheme: 'danger',
      onConfirm: async () => {
        await SpaceRoleService.removeWorkspaceUser(
          { userID: username, workspaceID: spaceStore.currentSpace },
          { validateCode: false },
        );
        await loadSpaceRoles(spaceStore.currentSpace, true);
        Message({ theme: 'success', message: t('操作成功') });
      },
    });
  }

  /** 添加成功后直接选中第一个新增成员，省去再找一次 */
  function handleMemberAdded(usernames: string[]) {
    if (usernames.length) activeMember.value = usernames[0];
  }

  /** 新建或克隆成功后选中新角色，让用户立刻看到结果 */
  function handleRoleCreated(id: string) {
    if (id) activeId.value = id;
  }

  /**
   * 应用和环境列表两个视图都要用来翻译资源范围，放在页面级拉一次。
   * 这三项失败只降级为空值，页面仍可用，所以这里关掉默认错误提示。
   */
  async function init(workspaceID: string) {
    if (!workspaceID) return;
    initLoading.value = true;
    try {
      const [detail, apps, envs] = await Promise.all([
        WorkspaceService.getWorkspace({ workspaceID }, { validateCode: false }).catch(() => undefined),
        AppService.listApps({ workspaceID }, { interceptorErr: false }).catch(() => []),
        EnvService.listEnvs({ workspaceID }, { interceptorErr: false }).catch(() => []),
      ]);
      workspace.value = detail as WorkspaceDetailWithAdminOutputObj;
      appList.value = apps || [];
      envList.value = envs || [];
    } finally {
      initLoading.value = false;
    }
  }

  /** 列表项与「全部」哨兵值共用同一套选中判断 */
  function isSelected(roleID: string) {
    return roleID === activeId.value;
  }

  /** 包一层只为记录骨架屏的 loading，业务加载仍交给 loadSpaceRoles */
  async function loadRoles(workspaceID: string) {
    if (!workspaceID) return;
    rolesLoading.value = true;
    try {
      await loadSpaceRoles(workspaceID, true);
    } finally {
      rolesLoading.value = false;
    }
  }

  /** 传 source 表示克隆，会以它预填生效范围和权限；新建时不带成员 */
  function openRoleCreate(source?: SpaceRoleOutputObj) {
    if (!canManage.value) return;
    roleCreateSource.value = source || null;
    isRoleCreateShow.value = true;
  }

  /** 角色编辑类弹层共用 actionRole，避免为每个弹层维护一份当前角色 */
  function openRoleMember(role: SpaceRoleOutputObj) {
    actionRole.value = role;
    isRoleMemberShow.value = true;
  }

  /** 权限勾选的草稿在弹层内维护，这里只负责传入目标角色 */
  function openRolePermission(role: SpaceRoleOutputObj) {
    actionRole.value = role;
    isRolePermissionShow.value = true;
  }

  /** 重名校验在弹层里做，这里只做权限兜底 */
  function openRoleRename(role: SpaceRoleOutputObj) {
    if (!canManage.value) return;
    actionRole.value = role;
    isRoleRenameShow.value = true;
  }

  /** 生效范围改动会同时影响角色成员，影响说明在弹层里展示 */
  function openRoleScope(role: SpaceRoleOutputObj) {
    actionRole.value = role;
    isRoleScopeShow.value = true;
  }

  /** 单角色移除，成功提示由 hook 统一给出；这里只做权限兜底 */
  function removeRoleMember({ role, username }: { role: SpaceRoleOutputObj; username: string }) {
    if (!canManage.value) return;
    const params: RemoveMemberParams = {
      role,
      username,
    };
    void updateRemoveRoleMember(params);
  }

  /** 删除角色要二次确认，影响说明里会提示该角色成员将失去权限 */
  function requestDeleteRole(role: SpaceRoleOutputObj) {
    if (!canManage.value) return;
    InfoBox({
      title: t('确定删除这个角色？'),
      contentAlign: 'left',
      content: confirmContent(t('角色'), role.name, t('删除后，该角色下的成员将失去此角色的所有权限')),
      confirmText: t('删除'),
      cancelText: t('取消'),
      confirmButtonTheme: 'danger',
      onConfirm: async () => {
        await SpaceRoleService.deleteSpaceRole({ roleCode: role.roleCode, workspaceID: spaceStore.currentSpace });
        await loadSpaceRoles(spaceStore.currentSpace, true);
        Message({ theme: 'success', message: t('已删除角色') });
      },
    });
  }

  /** 列表点击只切换详情，不打开任何编辑弹层 */
  function selectRole(roleID: string) {
    activeId.value = roleID;
  }

  /** 只有角色编辑弹层保存时才会触发，此时 actionRole 必然有值 */
  function syncActiveRole() {
    activeId.value = actionRole.value!.id;
  }

  /** 角色列表刷新后选中项可能已不存在，回落到第一个；'all' 视图不参与回落 */
  watch(
    roles,
    list => {
      if (activeId.value === 'all') return;
      if (list.length && !list.some(role => role.roleCode === activeId.value)) activeId.value = list[0].roleCode;
    },
    { immediate: true },
  );

  /** 两个视角的关键词分别匹配角色名和用户名，切换时不能沿用 */
  watch(perspective, () => {
    keyword.value = '';
  });

  /** 成员列表变化后选中项失效时同样回落到第一个 */
  watch(
    memberRows,
    list => {
      if (!list.some(row => row.username === activeMember.value)) {
        activeMember.value = list[0]?.username || '';
      }
    },
    { immediate: true },
  );

  watch(
    () => spaceStore.currentSpace,
    workspaceID => {
      void init(workspaceID);
      void loadRoles(workspaceID);
    },
  );

  onMounted(() => {
    void init(spaceStore.currentSpace);
    void loadRoles(spaceStore.currentSpace);
  });
</script>
<style lang="postcss" scoped>
  :deep(.bk-resize-layout) {
    > .bk-resize-layout-aside {
      transition: none !important;

      .bk-resize-layout-aside-content {
        display: flex;
      }
    }

    > .bk-resize-layout-main {
      display: flex;
      min-width: 0;
      min-height: 0;
    }
  }

  :deep(.bk-resize-layout-collapsed) {
    /* 收起后宽度为 0，组件默认 border-right 会剩 1px 线 */
    > .bk-resize-layout-aside {
      min-width: 0;
      border-right-width: 0;
    }
  }

  .perspective-switch {
    :deep(.bk-radio-button) {
      flex: 1;
      min-width: 0;
    }
  }
</style>

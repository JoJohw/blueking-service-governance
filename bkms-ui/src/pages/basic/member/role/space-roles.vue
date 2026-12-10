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
  <div
    v-if="activeRole"
    v-bkloading="{ loading }"
    class="px-[24px] py-[14px]"
  >
    <div class="flex items-center mb-[12px]">
      <EntityAvatar
        active
        :size="24"
        type="role"
      />
      <h3 class="ml-[8px] text-[16px] font-bold bkms-text-title">
        {{ activeRole.name }} ( {{ memberUsernames.length }} )
      </h3>
      <Tag
        v-if="activeRole.builtin"
        class="ml-[8px]"
        size="small"
      >
        {{ $t('内置') }}
      </Tag>
    </div>
    <Alert
      class="mb-[12px]"
      theme="info"
    >
      <template v-if="activeRole.builtin">
        {{ $t('内置角色的权限和生效范围都不可修改。如需调整，请克隆成自定义角色') }}
      </template>
      <template v-else>
        <div>{{ $t('成员只能在下面设置的应用和环境里使用这个角色的权限。') }}</div>
        <div>
          {{
            $t(
              '自定义角色不能修改多个环境共用的配置（如北极星配置、组件等），也不能查看公共环境变量等跨环境的敏感信息。',
            )
          }}
        </div>
      </template>
    </Alert>

    <div class="mb-[12px] flex items-center justify-between">
      <h3 class="text-[14px] font-bold bkms-text-title">{{ $t('生效范围') }}</h3>
      <Button
        v-bk-tooltips="{
          content: activeRole.builtin
            ? $t('内置角色的生效范围不可修改，可以克隆成自定义角色再改')
            : $t('仅空间管理员可以修改'),
          disabled: canManage && !activeRole.builtin,
        }"
        :disabled="!canManage || activeRole.builtin"
        text
        theme="primary"
        @click="emits('editScope', activeRole)"
      >
        {{ $t('编辑') }}
      </Button>
    </div>
    <RoleScopeView
      :apps="roleScopeText(activeRole).apps"
      :envs="roleScopeText(activeRole).envs"
    />

    <div class="mt-[24px] mb-[12px] flex items-center justify-between">
      <h3 class="text-[14px] font-bold bkms-text-title">{{ $t('权限') }}</h3>
      <Button
        v-bk-tooltips="{
          content: activeRole.builtin
            ? $t('内置角色的权限不可修改，可以克隆成自定义角色再改')
            : $t('仅空间管理员可以修改'),
          disabled: canManage && !activeRole.builtin,
        }"
        :disabled="!canManage || activeRole.builtin"
        text
        theme="primary"
        @click="emits('editPermission', activeRole)"
      >
        {{ $t('编辑') }}
      </Button>
    </div>
    <ObservationScopeAlert
      :app-limited="activeRole.appScope.mode === 'apps'"
      :builtin="activeRole.builtin"
      class="mb-[12px]"
      :has-observation-permission="activeRole.permissions.includes(OBSERVATION_PERMISSION_KEY)"
    />
    <RolePermissionView :permissions="activeRole.permissions" />

    <div class="mt-[24px] mb-[12px]">
      <h3 class="text-[14px] font-bold bkms-text-title">{{ $t('成员信息') }}</h3>
    </div>
    <FlexRow class="mb-[12px]">
      <template #left>
        <div class="flex items-center gap-[8px]">
          <Button
            v-bk-tooltips="{ content: $t('仅空间管理员可以修改'), disabled: canManage }"
            :disabled="!canManage"
            theme="primary"
            @click="emits('addMember', activeRole)"
          >
            <Plus
              :height="24"
              :width="24"
            />
            {{ $t('新增成员') }}
          </Button>
        </div>
      </template>
    </FlexRow>
    <div
      v-if="memberLoading"
      class="pt-[8px]"
    >
      <Layout.table :rows="8" />
    </div>
    <div v-else>
      <Table
        :data="memberRows"
        :pagination="memberPagination"
        :row-config="{ isHover: true, isCurrent: true }"
      >
        <template #empty>
          <TableException type="empty" />
        </template>
        <TableColumn
          field="username"
          :label="$t('用户名')"
          min-width="220"
        />
        <TableColumn
          :label="$t('操作')"
          :width="120"
        >
          <template #default="{ row }: { row: { username: string } }">
            <PopConfirm
              :content="$t('移除后，{0} 将失去该角色的所有权限', [row.username])"
              :disabled="!canManage"
              placement="top"
              :title="$t('确认移除该成员？')"
              trigger="click"
              width="280"
              @confirm="emits('removeMember', { role: activeRole, username: row.username })"
            >
              <Button
                v-bk-tooltips="{ content: $t('仅空间管理员可以修改'), disabled: canManage }"
                :disabled="!canManage || removingUsername === row.username"
                :loading="removingUsername === row.username"
                text
                theme="primary"
              >
                {{ $t('移除') }}
              </Button>
            </PopConfirm>
          </template>
        </TableColumn>
      </Table>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, ref, watch } from 'vue';

  import { Table, TableColumn } from '@blueking/table';
  import { Alert, Button, PopConfirm, Tag } from 'bkui-vue';
  import { Plus } from 'bkui-vue/lib/icon';
  import { SpaceRoleService } from '~/api/modules-temp/space-roles';
  import { OBSERVATION_PERMISSION_KEY } from '~/common/permissions';
  import Layout from '~/components/skeleton/skeleton-layout';
  import usePersistentStorage from '~/composables/use-persistent-storage';
  import { useSpaceStore } from '~/stores/space';
  import { useSpaceRolesStore } from '~/stores/space-roles';

  import EntityAvatar from '../components/entity-avatar.vue';
  import { useRoleScopeDisplay } from '../composables/use-role-scope-display';
  import ObservationScopeAlert from './observation-scope-alert.vue';
  import RolePermissionView from './role-permission-view.vue';
  import RoleScopeView from './role-scope-view.vue';

  import type { AppInfoOutputObj } from '~/@types/v1/app';
  import type { EnvOutput } from '~/@types/v1/env';
  import type { SpaceRoleOutputObj } from '~/api/modules-temp/v1/space-roles.d';

  const props = defineProps<{
    appList: AppInfoOutputObj[];
    canManage: boolean;
    envList: EnvOutput[];
    /** 正在移出的成员，用于该行等待提示 */
    removingUsername?: string;
  }>();

  const emits = defineEmits<{
    (e: 'addMember', role: SpaceRoleOutputObj): void;
    (e: 'editPermission', role: SpaceRoleOutputObj): void;
    (e: 'editScope', role: SpaceRoleOutputObj): void;
    (e: 'removeMember', payload: { role: SpaceRoleOutputObj; username: string }): void;
  }>();

  const { roleScopeText } = useRoleScopeDisplay(
    () => props.appList,
    () => props.envList,
  );
  const spaceStore = useSpaceStore();
  const spaceRolesStore = useSpaceRolesStore();

  const activeId = defineModel<string>('activeId', { default: '' });

  const loading = ref(false);
  const { usePagination } = usePersistentStorage();
  const {
    resetToFirstPage,
    tablePagination: memberPagination,
    updateCount,
  } = usePagination({
    defaultLimit: 10,
    hideOnSinglePage: true,
    storageKey: 'role-member-table',
  });

  const roles = computed(() => spaceRolesStore.roles);
  const activeRole = computed(() => roles.value.find(role => role.roleCode === activeId.value));
  const canManage = computed(() => props.canManage);

  const memberUsernames = ref<string[]>([]);
  const memberRows = computed(() => memberUsernames.value.map(username => ({ username })));
  const memberLoading = ref(false);

  async function fetchRoleMembers() {
    if (!spaceStore.currentSpace || !activeId.value) {
      memberUsernames.value = [];
      return;
    }
    memberLoading.value = true;
    try {
      memberUsernames.value = await SpaceRoleService.listRoleUsers({
        workspaceID: spaceStore.currentSpace,
        roleCode: activeId.value,
      });
    } catch (error) {
      console.error(error);
      memberUsernames.value = [];
    } finally {
      memberLoading.value = false;
    }
  }

  async function init(workspaceID: string) {
    if (!workspaceID) return;
    loading.value = true;
    try {
      await spaceRolesStore.fetchRolesList(workspaceID);
    } finally {
      loading.value = false;
    }
  }

  watch(
    memberRows,
    rows => {
      updateCount(rows.length);
    },
    { immediate: true },
  );

  watch(
    () => activeId.value,
    () => {
      resetToFirstPage();
    },
  );

  watch(
    () => spaceStore.currentSpace,
    workspaceID => {
      void init(workspaceID);
    },
  );

  watch(
    [() => activeId.value, () => spaceStore.currentSpace],
    () => {
      void fetchRoleMembers();
    },
    { immediate: true },
  );

  watch(
    () => spaceRolesStore.revision,
    () => {
      void fetchRoleMembers();
    },
  );

  onMounted(() => {
    void init(spaceStore.currentSpace);
  });
</script>

<style lang="postcss" scoped>
  /* 提示条内容常驻两行，图标贴第一行左上角而不是整体垂直居中 */
  :deep(.bk-alert-icon-info) {
    align-self: flex-start;
    margin-top: 1px;
  }
</style>

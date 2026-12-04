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
  <div class="px-[24px] py-[14px]">
    <h3 class="text-[16px] font-bold bkms-text-title mb-[12px]">{{ heading }} ( {{ tableData.length }} )</h3>
    <FlexRow class="mb-[12px]">
      <template #left>
        <Button
          v-bk-tooltips="{ content: $t('仅空间管理员可以修改'), disabled: canManage }"
          :disabled="!canManage"
          theme="primary"
          @click="openAdd"
        >
          <Plus
            :height="24"
            :width="24"
          />
          {{ $t('新增成员') }}
        </Button>
      </template>
      <template #right>
        <Input
          v-model.trim="searchValue"
          class="w-[320px]"
          clearable
          :placeholder="$t('搜索用户名')"
          type="search"
        />
      </template>
    </FlexRow>

    <Table
      :data="tableData"
      :pagination="pagination"
      :row-config="{ isHover: true, isCurrent: true }"
    >
      <template #empty>
        <TableException
          :type="curExceptionType"
          @clear="searchValue = ''"
          @refresh="refresh"
        />
      </template>
      <TableColumn
        field="username"
        :label="$t('用户名')"
        :width="220"
      />
      <TableColumn
        :label="$t('角色')"
        min-width="240"
      >
        <template #default="{ row }: { row: Row }">
          <span
            v-for="role in row.roles"
            :key="role.roleCode"
            class="inline-block mr-[4px] px-[8px] h-[20px] leading-[20px] text-[10px]"
            :class="roleTagClass(role)"
          >
            {{ role.name }}
          </span>
        </template>
      </TableColumn>
      <TableColumn
        :label="$t('应用')"
        min-width="160"
      >
        <template #default="{ row }: { row: Row }">
          {{ memberScopeText(row.roles).apps }}
        </template>
      </TableColumn>
      <TableColumn
        :label="$t('环境')"
        min-width="180"
      >
        <template #default="{ row }: { row: Row }">
          {{ memberScopeText(row.roles).envs }}
        </template>
      </TableColumn>
      <TableColumn
        :label="$t('可部署')"
        min-width="180"
      >
        <template #default="{ row }: { row: Row }">
          {{ row.deployableText }}
        </template>
      </TableColumn>
      <TableColumn
        :label="$t('操作')"
        :width="120"
      >
        <template #default="{ row }: { row: Row }">
          <Button
            v-bk-tooltips="{ content: $t('仅空间管理员可以修改'), disabled: canManage }"
            :disabled="!canManage"
            text
            theme="primary"
            @click="handleDeleteMember(row)"
            >{{ $t('删除成员') }}</Button
          >
        </template>
      </TableColumn>
    </Table>
  </div>
</template>

<script setup lang="ts">
  import type { Ref } from 'vue';
  import { computed, h, ref, watch } from 'vue';

  import { Table, TableColumn } from '@blueking/table';
  import { Button, InfoBox, Input, Message } from 'bkui-vue';
  import { Plus } from 'bkui-vue/lib/icon';
  import { useI18n } from 'vue-i18n';
  import { SpaceRoleService } from '~/api/modules-temp/space-roles';
  import { DEPLOY_PERMISSION_KEY } from '~/common/permissions';
  import useDebouncedRef from '~/composables/use-debounce';
  import { loadSpaceRoles, spaceRolesState } from '~/composables/use-space-roles';
  import useTableEmpty from '~/composables/use-table-empty';
  import { useSpaceStore } from '~/stores/space';

  import { useRoleScopeDisplay } from '../composables/use-role-scope-display';

  import type { AppInfoOutputObj } from '~/@types/v1/app';
  import type { EnvOutput } from '~/@types/v1/env';
  import type { SpaceRoleOutputObj } from '~/api/modules-temp/v1/space-roles.d';

  interface Row {
    deployableText: string;
    roles: SpaceRoleOutputObj[];
    username: string;
  }

  const props = defineProps<{
    appList: AppInfoOutputObj[];
    canManage: boolean;
    envList: EnvOutput[];
    roleFilter?: string;
  }>();
  const emits = defineEmits<{
    'add-member': [];
  }>();

  const { t } = useI18n();
  const { memberScopeText } = useRoleScopeDisplay(
    () => props.appList,
    () => props.envList,
  );
  const spaceStore = useSpaceStore();

  const BUILTIN_TAG_CLASS: Record<string, string> = {
    admin: 'bg-bkms-success-6 text-bkms-success-1',
    developer: 'bkms-bg-warning text-bkms-warning-1',
    sre: 'bkms-bg-brand-soft bkms-text-brand',
    operator: 'bg-bkms-cyan-5 text-bkms-cyan-1',
  };

  const pagination = ref({ count: 0, limit: 10, current: 1 });
  const searchValue = useDebouncedRef('', 300) as Ref<string>;

  const { curExceptionType } = useTableEmpty({ filters: searchValue });

  const roles = computed(() => spaceRolesState.roles);
  const heading = computed(() => {
    if (!props.roleFilter || props.roleFilter === 'all') return t('全部');
    return roles.value.find(role => role.roleCode === props.roleFilter)?.name || t('全部');
  });
  const canManage = computed(() => props.canManage);

  /** 成员来自角色本身，自定义角色里的人也会出现在这里 */
  const allMembers = computed<Row[]>(() => {
    const byUser = new Map<string, SpaceRoleOutputObj[]>();
    for (const role of roles.value) {
      for (const username of role.members) {
        byUser.set(username, [...(byUser.get(username) || []), role]);
      }
    }
    return [...byUser].map(([username, memberRoles]) => {
      const deployableRoles = memberRoles.filter(role => role.permissions.includes(DEPLOY_PERMISSION_KEY));
      return {
        deployableText: deployableRoles.length ? memberScopeText(deployableRoles).envs : t('不可部署'),
        roles: memberRoles,
        username,
      };
    });
  });

  const tableData = computed(() =>
    allMembers.value.filter(row => {
      const matchRole =
        !props.roleFilter || props.roleFilter === 'all' || row.roles.some(role => role.roleCode === props.roleFilter);
      if (!searchValue.value) return matchRole;
      return matchRole && row.username.toLowerCase().includes(searchValue.value.toLowerCase());
    }),
  );

  function handleDeleteMember(row: Row) {
    if (!canManage.value) return;
    InfoBox({
      title: t('确定删除该成员？'),
      contentAlign: 'left',
      content: h('div', [
        h('div', [`${t('成员')}：`, h('span', { class: 'bkms-text-title' }, row.username)]),
        h(
          'p',
          { class: 'mt-[16px] px-[16px] py-[12px] bkms-bg-page' },
          t('删除后该用户将退出此空间的所有角色，请谨慎操作！'),
        ),
      ]),
      confirmText: t('删除'),
      cancelText: t('取消'),
      confirmButtonTheme: 'danger',
      onConfirm: async () => {
        await SpaceRoleService.removeWorkspaceUser(
          { userID: row.username, workspaceID: spaceStore.currentSpace },
          { validateCode: false },
        );
        await refresh();
        Message({ theme: 'success', message: t('操作成功') });
      },
    });
  }

  function openAdd() {
    if (!canManage.value) return;
    emits('add-member');
  }

  async function refresh() {
    await loadSpaceRoles(spaceStore.currentSpace, true);
  }

  function roleTagClass(role: SpaceRoleOutputObj) {
    if (role.builtin) return BUILTIN_TAG_CLASS[role.roleCode] || 'bg-bkms-neutral-6 bkms-text-body';
    return 'bg-bkms-purple-7 text-bkms-nav-indicator-2';
  }

  watch(searchValue, () => {
    pagination.value.current = 1;
  });

  watch(
    () => props.roleFilter,
    () => {
      pagination.value.current = 1;
    },
  );

  watch(
    tableData,
    value => {
      pagination.value.count = value.length;
    },
    { immediate: true },
  );

  watch(
    () => spaceStore.currentSpace,
    workspaceID => {
      void loadSpaceRoles(workspaceID, true);
    },
    { immediate: true },
  );
</script>

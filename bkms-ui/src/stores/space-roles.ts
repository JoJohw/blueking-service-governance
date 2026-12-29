/*
 * TencentBlueKing is pleased to support the open source community by making
 * 蓝鲸智云 - 服务治理 (BlueKing Service Governance) available.
 * Copyright (C) Tencent. All rights reserved.
 * Licensed under the MIT License (the "License"); you may not use this file except
 * in compliance with the License. You may obtain a copy of the License at
 *
 *  http://opensource.org/licenses/MIT
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND,
 * either express or implied. See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * We undertake not to change the open source license (MIT license) applicable
 * to the current version of the project delivered to anyone in the future.
 */

import { ref, watch } from 'vue';

import { defineStore } from 'pinia';
import { WorkspaceService } from '~/api/modules/v1/workspace';
import { useLoadStatus } from '~/composables/use-load-status';
import { useRequestDedup } from '~/composables/use-request-dedup';
import { useSpaceStore } from '~/stores/space';

import type { ListWorkspaceRolesOutput, ListWorkspaceRolesRequest, RoleOutputObj } from '~/@types/v1/workspace';

/** 后端返回结构即业务结构，内置角色排在自定义角色之后 */
function normalizeSpaceRoles(value: RoleOutputObj[]): RoleOutputObj[] {
  // 接口按创建时间正序返回；自定义角色新→旧展示（最新在最上面），内置角色保持接口顺序排在后面
  const custom = value.filter(role => !role.builtin).reverse();
  return [...custom, ...value.filter(role => role.builtin)];
}

/** 空间角色。角色配置页和各个发布入口共用一份，改完立刻反映到按钮上 */
export const useSpaceRolesStore = defineStore('spaceRoles', () => {
  const spaceStore = useSpaceStore();

  const loadStatus = useLoadStatus();
  const permissions = ref<string[]>([]);
  const roles = ref<RoleOutputObj[]>([]);
  const workspaceID = ref('');
  const requestDedup = useRequestDedup();

  function resetWorkspaceContext(targetWorkspaceID: string) {
    if (workspaceID.value === targetWorkspaceID) return;
    requestDedup.invalidate();
    workspaceID.value = targetWorkspaceID;
    loadStatus.reset();
    roles.value = [];
    permissions.value = [];
  }

  async function requestRoles(targetWorkspaceID: string, seq: number) {
    loadStatus.start();
    try {
      const res = await WorkspaceService.listWorkspaceRoles<ListWorkspaceRolesRequest, ListWorkspaceRolesOutput>(
        { workspaceID: targetWorkspaceID },
        { needRes: true },
      );
      if (!requestDedup.isCurrent(seq)) return;
      permissions.value = res.permissions ?? [];
      roles.value = normalizeSpaceRoles(res.data ?? []);
      loadStatus.succeed();
    } catch {
      if (!requestDedup.isCurrent(seq)) return;
      permissions.value = [];
      roles.value = [];
      loadStatus.fail();
    }
  }

  function updateRoles(targetWorkspaceID: string, nextRoles: RoleOutputObj[]) {
    if (workspaceID.value !== targetWorkspaceID) return;
    requestDedup.invalidate();
    roles.value = normalizeSpaceRoles(nextRoles);
    loadStatus.succeed();
  }

  function fetchRolesList(targetWorkspaceID: string, force = true) {
    if (!targetWorkspaceID) return;
    if (!force && workspaceID.value === targetWorkspaceID && loadStatus.status.value === 'loaded') return;
    resetWorkspaceContext(targetWorkspaceID);
    return requestDedup.run(targetWorkspaceID, seq => requestRoles(targetWorkspaceID, seq));
  }

  /**
   * 跟随当前空间自动加载角色列表，切换空间后重新拉取。
   */
  watch(
    () => spaceStore.currentSpace,
    workspaceID => {
      if (workspaceID) void fetchRolesList(workspaceID, false);
    },
    { immediate: true },
  );

  return { fetchRolesList, loadStatus, permissions, roles, updateRoles, workspaceID };
});

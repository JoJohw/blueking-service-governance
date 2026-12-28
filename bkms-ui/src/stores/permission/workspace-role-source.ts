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

import { ref } from 'vue';

import { WorkspaceService } from '~/api/modules/v1/workspace';
import { useLatestRequest } from '~/composables/use-latest-request';
import { useSpaceStore } from '~/stores/space';

import type { ListWorkspaceRolesOutput, ListWorkspaceRolesRequest, RoleOutputObj } from '~/@types/v1/workspace';

/** 空间角色权限数据源：负责角色接口、缓存、刷新和过期请求保护。 */
export function createWorkspaceRoleSource() {
  const spaceStore = useSpaceStore();
  function normalizeSpaceRoles(value: RoleOutputObj[]): RoleOutputObj[] {
    const custom = value.filter(role => !role.builtin).reverse();
    return [...custom, ...value.filter(role => role.builtin)];
  }
  const hasLoaded = ref(false);
  const loading = ref(false);
  const error = ref(false);
  const permissions = ref<string[]>([]);
  const roles = ref<RoleOutputObj[]>([]);
  const workspaceID = ref('');
  const requestGuard = useLatestRequest();

  async function fetchWorkspaceRoles(targetWorkspaceID: string, force = false) {
    if (!targetWorkspaceID) return;
    if (!force && workspaceID.value === targetWorkspaceID && hasLoaded.value) return;

    const seq = requestGuard.next();
    if (workspaceID.value !== targetWorkspaceID) {
      hasLoaded.value = false;
      roles.value = [];
      permissions.value = [];
    }
    error.value = false;
    loading.value = true;
    try {
      const res = await WorkspaceService.listWorkspaceRoles<ListWorkspaceRolesRequest, ListWorkspaceRolesOutput>(
        { workspaceID: targetWorkspaceID },
        { needRes: true },
      );
      if (!requestGuard.isCurrent(seq)) return;
      permissions.value = res.permissions ?? [];
      roles.value = normalizeSpaceRoles(res.data ?? []);
      hasLoaded.value = true;
      workspaceID.value = targetWorkspaceID;
    } catch {
      if (!requestGuard.isCurrent(seq)) return;
      if (!hasLoaded.value || workspaceID.value !== targetWorkspaceID) {
        permissions.value = [];
        roles.value = [];
        hasLoaded.value = false;
        error.value = true;
      }
      workspaceID.value = targetWorkspaceID;
    } finally {
      if (requestGuard.isCurrent(seq)) loading.value = false;
    }
  }

  function ensureWorkspaceRoles(targetWorkspaceID = spaceStore.currentSpace) {
    return fetchWorkspaceRoles(targetWorkspaceID, false);
  }

  function refreshWorkspaceRoles(targetWorkspaceID = spaceStore.currentSpace) {
    return fetchWorkspaceRoles(targetWorkspaceID, true);
  }

  return {
    ensureWorkspaceRoles,
    error,
    hasLoaded,
    loading,
    permissions,
    refreshWorkspaceRoles,
    roles,
    workspaceID,
  };
}

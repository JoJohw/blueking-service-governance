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
import { useLoadStatus } from '~/composables/use-load-status';
import { useRequestDedup } from '~/composables/use-request-dedup';
import { useSpaceStore } from '~/stores/space';

import type { ListWorkspaceRolesOutput, ListWorkspaceRolesRequest, RoleOutputObj } from '~/@types/v1/workspace';

/** 空间角色权限数据源：负责角色接口、加载状态和请求保护。 */
export function createWorkspaceRoleSource() {
  const spaceStore = useSpaceStore();
  function normalizeSpaceRoles(value: RoleOutputObj[]): RoleOutputObj[] {
    const custom = value.filter(role => !role.builtin).reverse();
    return [...custom, ...value.filter(role => role.builtin)];
  }
  const loadStatus = useLoadStatus();
  const roles = ref<RoleOutputObj[]>([]);
  const workspaceID = ref('');
  const requestDedup = useRequestDedup<string>();

  function resetWorkspaceContext(targetWorkspaceID: string) {
    if (workspaceID.value === targetWorkspaceID) return;

    // 让旧请求失效
    requestDedup.invalidate();

    // 清理旧空间数据
    workspaceID.value = targetWorkspaceID;
    roles.value = [];

    // 重置加载状态
    loadStatus.reset();
  }

  async function fetchWorkspaceRoles(targetWorkspaceID: string, seq: number) {
    if (!targetWorkspaceID) return;

    loadStatus.start();
    try {
      const res = await WorkspaceService.listWorkspaceRoles<ListWorkspaceRolesRequest, ListWorkspaceRolesOutput>(
        { workspaceID: targetWorkspaceID },
        { needRes: true },
      );
      if (!requestDedup.isCurrent(seq)) return;
      roles.value = normalizeSpaceRoles(res.data ?? []);
      loadStatus.succeed();
    } catch {
      if (!requestDedup.isCurrent(seq)) return;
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

  /** 同一空间上下文复用已完成数据和在途请求。 */
  function loadWorkspaceRoles(targetWorkspaceID = spaceStore.currentSpace) {
    if (!targetWorkspaceID) return;
    if (workspaceID.value === targetWorkspaceID && loadStatus.status.value === 'loaded') return;
    resetWorkspaceContext(targetWorkspaceID);
    return requestDedup.run(targetWorkspaceID, seq => fetchWorkspaceRoles(targetWorkspaceID, seq));
  }

  return {
    loadStatus,
    loadWorkspaceRoles,
    roles,
    updateRoles,
  };
}

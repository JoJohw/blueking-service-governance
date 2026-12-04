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

import { reactive } from 'vue';

import { SpaceRoleService } from '~/api/modules-temp/space-roles';

import type { SpaceRoleOutputObj } from '~/api/modules-temp/v1/space-roles.d';

/** 空间角色。角色配置页和各个发布入口共用一份，改完立刻反映到按钮上 */
export const spaceRolesState = reactive({
  loaded: false,
  permissions: [] as string[],
  roles: [] as SpaceRoleOutputObj[],
  workspaceID: '',
});

export async function loadSpaceRoles(workspaceID: string, force = false) {
  if (!workspaceID) return;
  if (!force && spaceRolesState.workspaceID === workspaceID && spaceRolesState.loaded) return;
  try {
    const res = await SpaceRoleService.listSpaceRoles({ workspaceID });
    spaceRolesState.permissions = res.permissions;
    spaceRolesState.roles = normalizeSpaceRoles(res.data);
    spaceRolesState.loaded = true;
  } catch {
    spaceRolesState.permissions = [];
    spaceRolesState.roles = [];
    spaceRolesState.loaded = false;
  }
  spaceRolesState.workspaceID = workspaceID;
}

/** 后端返回结构即业务结构，直接按 roleCode 排序 */
export function normalizeSpaceRoles(value: SpaceRoleOutputObj[]): SpaceRoleOutputObj[] {
  return [...value.filter(role => !role.builtin), ...value.filter(role => role.builtin)];
}

if (import.meta.env.DEV) {
  (globalThis as { __bkmsSpaceRoles?: typeof spaceRolesState }).__bkmsSpaceRoles = spaceRolesState;
}

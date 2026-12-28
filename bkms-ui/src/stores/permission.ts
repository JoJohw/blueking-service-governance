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

import { computed } from 'vue';

import { defineStore } from 'pinia';

import { createAppEnvAccessSource } from './permission/app-env-access-source';
import { createWorkspaceRoleSource } from './permission/workspace-role-source';

import type { AppEnvAccessOptions } from './permission/app-env-access-source';

export type { AppEnvAccessOptions };

/**
 * 权限数据统一入口。
 *
 * 当前阶段只编排两个真实数据源，不改变旧业务调用链；
 * 权限结果计算仍由迁移前的公共逻辑负责，后续业务迁移时再接入这里。
 */
export const usePermissionStore = defineStore('permission', () => {
  const workspaceRoleSource = createWorkspaceRoleSource();
  const appEnvAccessSource = createAppEnvAccessSource();

  const rolesLoading = computed(() => !workspaceRoleSource.hasLoaded && !workspaceRoleSource.error);
  const deployLoading = computed(() => appEnvAccessSource.deployLoadStatus.isLoading);

  async function ensureWorkspacePermission(workspaceID?: string) {
    await workspaceRoleSource.ensureWorkspaceRoles(workspaceID);
  }

  async function refreshWorkspacePermission(workspaceID?: string) {
    await workspaceRoleSource.refreshWorkspaceRoles(workspaceID);
  }

  async function ensureAppPermission(options: AppEnvAccessOptions = {}) {
    await appEnvAccessSource.ensureAppEnvAccess(options);
  }

  async function refreshAppPermission(options: AppEnvAccessOptions = {}) {
    await appEnvAccessSource.refreshAppEnvAccess(options);
  }

  return {
    appEnvAccess: appEnvAccessSource,
    deployLoading,
    ensureAppPermission,
    ensureWorkspacePermission,
    refreshAppPermission,
    refreshWorkspacePermission,
    rolesLoading,
    workspaceRole: workspaceRoleSource,
  };
});

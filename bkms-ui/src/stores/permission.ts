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
import { buildPermissionMessage, PERMISSION_KEY } from '~/common/permissions';
import { canUsePermission } from '~/common/permissions/rules';
import { buildStandardEnvMap, getFeatureSourceEnv } from '~/composables/use-env-manager';
import { useAppDetail } from '~/stores/app-detail';
import { useUserStore } from '~/stores/user';

import { createAppEnvAccessSource } from './permission/app-env-access-source';
import { createWorkspaceRoleSource } from './permission/workspace-role-source';

import type { AppEnvAccessOptions } from './permission/app-env-access-source';
import type { PermissionKey, PermissionResult } from '~/common/permissions';
import type { PermissionRole, RoleTarget } from '~/common/permissions/rules';
import type { PermissionEnvTarget, PermissionTarget, PermissionTargetMap } from '~/common/permissions/types';

export type { AppEnvAccessOptions, PermissionEnvTarget, PermissionTarget, PermissionTargetMap };

/**
 * 权限数据与结果统一入口。
 *
 * workspaceRoleSource 提供角色原始数据，appEnvAccessSource 提供服务端环境范围；
 * 本 store 只编排数据源并暴露 check(permission, target)，不按页面新增权限方法。
 * 角色范围计算继续委托 common/permissions/rules.ts，部署范围直接使用服务端结果。
 */
export const usePermissionStore = defineStore('permission', () => {
  const appDetailStore = useAppDetail();
  const workspaceRoleSource = createWorkspaceRoleSource();
  const appEnvAccessSource = createAppEnvAccessSource();
  const userStore = useUserStore();

  const rolesLoading = computed(() => !workspaceRoleSource.hasLoaded.value && !workspaceRoleSource.error.value);
  const deployLoading = computed(() => appEnvAccessSource.deployLoadStatus.isLoading);

  function permissionLoadingResult(): PermissionResult {
    return { allowed: false, loading: true, message: buildPermissionMessage({ state: 'loading' }) };
  }

  function rolesPendingResult(): null | PermissionResult {
    if (workspaceRoleSource.error.value) {
      return {
        allowed: false,
        loading: false,
        message: buildPermissionMessage({ source: 'workspace', state: 'error' }),
      };
    }
    if (!workspaceRoleSource.hasLoaded.value) return permissionLoadingResult();
    return null;
  }

  /** 将业务环境转换为 rules.ts 的判定目标；特性环境使用其来源标准环境。 */
  function toRoleTarget(target: PermissionEnvTarget): RoleTarget {
    const standardEnvMap = buildStandardEnvMap(appEnvAccessSource.envList.value);
    if (target.kind === 'feature') {
      const sourceEnv = getFeatureSourceEnv(target, standardEnvMap);
      if (!sourceEnv) return { appID: appDetailStore.appID };
      return {
        appID: appDetailStore.appID,
        envID: sourceEnv.id,
        envName: sourceEnv.name,
        envType: sourceEnv.type,
      };
    }
    return {
      appID: appDetailStore.appID,
      envID: target.id,
      envName: target.name,
      envType: target.type,
    };
  }

  /** 部署权限直接消费服务端 perm=deploy 结果，不再用角色规则重复推导。 */
  function getDeployPermission(target: PermissionEnvTarget): PermissionResult {
    if (appEnvAccessSource.envLoadStatus.isLoading.value || appEnvAccessSource.deployLoadStatus.isLoading.value) {
      return permissionLoadingResult();
    }
    if (appEnvAccessSource.envLoadStatus.isError.value) {
      return {
        allowed: false,
        loading: false,
        message: buildPermissionMessage({ source: 'env-list', state: 'error' }),
      };
    }
    if (appEnvAccessSource.deployLoadStatus.isError.value) {
      return {
        allowed: false,
        loading: false,
        message: buildPermissionMessage({ source: 'deployable-env', state: 'error' }),
      };
    }
    if (!appEnvAccessSource.envLoadStatus.isLoaded.value || !appEnvAccessSource.deployLoadStatus.isLoaded.value) {
      return permissionLoadingResult();
    }

    const sourceEnv =
      target.kind === 'feature'
        ? getFeatureSourceEnv(target, buildStandardEnvMap(appEnvAccessSource.envList.value))
        : null;
    const allowed =
      appEnvAccessSource.deployableEnvNames.value.has(target.name) ||
      Boolean(sourceEnv?.name && appEnvAccessSource.deployableEnvNames.value.has(sourceEnv.name));
    return {
      allowed,
      loading: false,
      message: allowed
        ? ''
        : buildPermissionMessage({ permission: PERMISSION_KEY.ENV_DEPLOY, state: 'denied', target }),
    };
  }

  /**
   * 唯一业务查询出口；target 由 permission key 在类型层约束。
   * 1. 部署权限直接读取服务端返回的可部署环境范围；
   * 2. 其他权限等待空间角色数据就绪；
   * 3. 将业务 target 转成 rules.ts 的 RoleTarget；
   * 4. 统一返回 allowed、loading 和 message。
   */
  function check<K extends PermissionKey>(permission: K, target: PermissionTarget<K>): PermissionResult {
    if (permission === PERMISSION_KEY.ENV_DEPLOY) return getDeployPermission(target as PermissionEnvTarget);
    const pending = rolesPendingResult();
    if (pending) return pending;

    const roles = workspaceRoleSource.roles.value as PermissionRole[];
    const typedTarget = target as PermissionTargetMap[K];
    const roleTarget = typedTarget && 'id' in typedTarget ? toRoleTarget(typedTarget) : typedTarget;
    const allowed = canUsePermission(roles, userStore.currentUsername, permission, roleTarget as RoleTarget);
    const envTarget = typedTarget && 'id' in typedTarget ? (typedTarget as PermissionEnvTarget) : undefined;
    return {
      allowed,
      loading: false,
      message: allowed ? '' : buildPermissionMessage({ permission, state: 'denied', target: envTarget }),
    };
  }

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
    check,
    deployLoading,
    ensureAppPermission,
    ensureWorkspacePermission,
    refreshAppPermission,
    refreshWorkspacePermission,
    rolesLoading,
    workspaceRole: workspaceRoleSource,
  };
});

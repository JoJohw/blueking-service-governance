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

import { computed, watch } from 'vue';

import { defineStore } from 'pinia';
import { buildPermissionMessage, PERMISSION_KEY } from '~/common/permissions';
import { canUsePermission } from '~/common/permissions/rules';
import { buildStandardEnvMap, envTypeMap, getFeatureSourceEnv } from '~/composables/use-env-manager';
import { useAppDetail } from '~/stores/app-detail';
import { useSpaceStore } from '~/stores/space';
import { useSpaceRolesStore } from '~/stores/space-roles';
import { useUserStore } from '~/stores/user';

import { createAppEnvAccessSource } from './app-env-access-source';

import type { EnvOutput } from '~/@types/v1/env';
import type { PermissionKey, PermissionMessageTarget, PermissionResult } from '~/common/permissions';
import type { PermissionRole, RoleTarget } from '~/common/permissions/rules';
import type { PermissionEnvTarget, PermissionTarget, PermissionTargetMap } from '~/common/permissions/types';

export type { PermissionEnvTarget, PermissionTarget, PermissionTargetMap };

export type PermissionCacheUpdate =
  | { appID: string; envList: EnvOutput[]; type: 'app-env-list' }
  | { appID: string; envNames: string[]; type: 'deployable-envs' }
  | { roles: PermissionRole[]; type: 'workspace-roles'; workspaceID: string };

type PermissionCheckArgs<K extends PermissionKey> =
  undefined extends PermissionTarget<K> ? [target?: PermissionTarget<K>] : [target: PermissionTarget<K>];

/**
 * 权限数据与结果统一入口。
 *
 * spaceRolesStore 提供共享角色数据，appEnvAccessSource 提供服务端环境范围；
 * 本 store 负责权限计算并暴露 check(permission, target)，不按页面新增权限方法。
 * 角色范围计算继续委托 common/permissions/rules.ts，部署范围直接使用服务端结果。
 */
export const usePermissionStore = defineStore('permission', () => {
  const appDetailStore = useAppDetail();
  const spaceRolesStore = useSpaceRolesStore();
  const appEnvAccessSource = createAppEnvAccessSource();
  const spaceStore = useSpaceStore();
  const userStore = useUserStore();
  const workspaceRoleError = computed(() => spaceRolesStore.loadStatus.isError);
  const envList = computed(() => appEnvAccessSource.envList.value);
  const deployableEnvNames = computed(() => appEnvAccessSource.deployableEnvNames.value);

  function permissionLoadingResult(): PermissionResult {
    return { allowed: false, loading: true, message: buildPermissionMessage({ state: 'loading' }) };
  }

  function rolesPendingResult(): null | PermissionResult {
    if (spaceRolesStore.loadStatus.isError) {
      return {
        allowed: false,
        loading: false,
        message: buildPermissionMessage({ source: 'workspace', state: 'error' }),
        errorSource: 'workspace',
        retry: retryWorkspaceRoles,
      };
    }
    if (!spaceRolesStore.loadStatus.isLoaded) return permissionLoadingResult();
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
  function getDeployPermission(target?: PermissionEnvTarget): PermissionResult {
    // 成功结果由数据源缓存；失败后保持错误态，避免 check 重复触发请求，仅通过 retry 显式重试
    if (!appEnvAccessSource.envLoadStatus.isError.value && !appEnvAccessSource.deployLoadStatus.isError.value) {
      appEnvAccessSource.loadAppEnvAccess({ withDeploy: true });
    }
    if (appEnvAccessSource.envLoadStatus.isLoading.value || appEnvAccessSource.deployLoadStatus.isLoading.value) {
      return permissionLoadingResult();
    }
    if (appEnvAccessSource.envLoadStatus.isError.value) {
      return {
        allowed: false,
        loading: false,
        message: buildPermissionMessage({ source: 'env-list', state: 'error' }),
        errorSource: 'env-list',
        retry: retryAppEnvAccess,
      };
    }
    if (appEnvAccessSource.deployLoadStatus.isError.value) {
      return {
        allowed: false,
        loading: false,
        message: buildPermissionMessage({ source: 'deployable-env', state: 'error' }),
        errorSource: 'deployable-env',
        retry: retryAppEnvAccess,
      };
    }
    if (!appEnvAccessSource.envLoadStatus.isLoaded.value || !appEnvAccessSource.deployLoadStatus.isLoaded.value) {
      return permissionLoadingResult();
    }

    if (!target) {
      if (appEnvAccessSource.envList.value.length === 0) {
        return {
          allowed: false,
          loading: false,
          message: buildPermissionMessage({
            permission: PERMISSION_KEY.ENV_DEPLOY,
            reason: 'no-app-env',
            state: 'denied',
          }),
        };
      }
      const allowed = appEnvAccessSource.deployableEnvNames.value.size > 0;
      return {
        allowed,
        loading: false,
        message: allowed ? '' : buildPermissionMessage({ permission: PERMISSION_KEY.ENV_DEPLOY, state: 'denied' }),
      };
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

  /** 业务已拿到最新权限数据时直接更新当前上下文，避免 permission source 重复请求。 */
  function updateCache(update: PermissionCacheUpdate) {
    switch (update.type) {
      case 'workspace-roles':
        spaceRolesStore.updateRoles(update.workspaceID, update.roles);
        break;
      case 'app-env-list':
        appEnvAccessSource.updateEnvList(update.appID, update.envList);
        break;
      case 'deployable-envs':
        appEnvAccessSource.updateDeployableEnvs(update.appID, update.envNames);
        break;
    }
  }

  function retryWorkspaceRoles() {
    const workspaceID = spaceStore.currentSpace || spaceRolesStore.workspaceID;
    if (!workspaceID) return;
    return spaceRolesStore.fetchRolesList(workspaceID);
  }

  function retryAppEnvAccess() {
    return appEnvAccessSource.loadAppEnvAccess({ withDeploy: true });
  }

  /** 判断权限目标是否为已有的具体环境。 */
  function isPermissionEnvTarget(target: unknown): target is PermissionEnvTarget {
    return Boolean(target && typeof target === 'object' && 'id' in target && 'name' in target);
  }

  /** 判断权限目标是否为创建环境时使用的环境类型。 */
  function isEnvCreateTarget(target: unknown): target is { envType?: string } {
    return Boolean(target && typeof target === 'object' && 'envType' in target);
  }

  /** 将权限目标转换为提示文案需要展示的目标名称。 */
  function getPermissionMessageTarget(permission: PermissionKey, target: unknown): PermissionMessageTarget | undefined {
    if (permission === PERMISSION_KEY.ENV_CREATE && isEnvCreateTarget(target) && target.envType) {
      return { displayName: envTypeMap[target.envType]?.name };
    }
    if (isPermissionEnvTarget(target)) return target;
    return undefined;
  }

  /** 将已有环境目标转换为权限规则使用的目标格式。 */
  function getRoleTarget(target: unknown): RoleTarget {
    return isPermissionEnvTarget(target) ? toRoleTarget(target) : (target as RoleTarget);
  }

  function getDefaultTarget(permission: PermissionKey) {
    if (
      permission === PERMISSION_KEY.APP_DELETE ||
      permission === PERMISSION_KEY.APP_EDIT ||
      permission === PERMISSION_KEY.APP_VIEW
    ) {
      return { appID: appDetailStore.appID };
    }
    return undefined;
  }

  /**
   * 唯一业务查询出口；target 由 permission key 在类型层约束。
   * 1. 部署权限直接读取服务端返回的可部署环境范围；
   * 2. 其他权限等待空间角色数据就绪；
   * 3. 将业务 target 转成 rules.ts 的 RoleTarget；
   * 4. 统一返回 allowed、loading 和 message。
   */
  function check<K extends PermissionKey>(permission: K, ...args: PermissionCheckArgs<K>): PermissionResult {
    const [target] = args;
    const effectiveTarget = target ?? getDefaultTarget(permission);
    if (permission === PERMISSION_KEY.ENV_DEPLOY) return getDeployPermission(effectiveTarget as PermissionEnvTarget);
    const pending = rolesPendingResult();
    if (pending) return pending;

    const roles = spaceRolesStore.roles as PermissionRole[];
    const typedTarget = effectiveTarget as PermissionTargetMap[K];
    const roleTarget = getRoleTarget(typedTarget);
    const allowed = canUsePermission(roles, userStore.currentUsername, permission, roleTarget);
    const messageTarget = getPermissionMessageTarget(permission, typedTarget);
    return {
      allowed,
      loading: false,
      message: allowed ? '' : buildPermissionMessage({ permission, state: 'denied', target: messageTarget }),
    };
  }

  /**
   * [权限同步] 根据上下文准备对应数据源。
   * 空间变化只加载角色；应用变化只加载可见环境，部署范围由 check 内部按需加载。
   */
  watch(
    () => appDetailStore.appID,
    () => {
      appEnvAccessSource.loadAppEnvAccess();
    },
    { immediate: true },
  );

  return {
    check,
    deployableEnvNames,
    envList,
    retryAppEnvAccess,
    retryWorkspaceRoles,
    updateCache,
    workspaceRoleError,
  };
});

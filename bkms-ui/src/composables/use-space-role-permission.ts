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

import { useI18n } from 'vue-i18n';
import { PERMISSION_KEY, PERMISSION_LIST } from '~/common/permissions';
import { canUsePermission } from '~/common/permissions/rules';
import { buildStandardEnvMap, getFeatureSourceEnv } from '~/composables/use-env-manager';
import { useAppDetail } from '~/stores/app-detail';
import { useAppEnvPermissionStore } from '~/stores/app-env-permission';
import { useSpaceStore } from '~/stores/space';
import { useSpaceRolesStore } from '~/stores/space-roles';
import { useUserStore } from '~/stores/user';

import type { EnvOutput } from '~/@types/v1/env';
import type { PermissionKey } from '~/common/permissions';
import type { PermissionRole, RoleTarget } from '~/common/permissions/rules';
import type { EnvWithSource } from '~/composables/use-env-manager';

export type EnvOperateTarget = EnvOutput & Required<Pick<EnvOutput, 'id' | 'name'>>;

export interface PermissionResult {
  allowed: boolean;
  loading: boolean;
  message: string;
}

interface DeniedTarget {
  appName?: string;
  env?: EnvOperateTarget;
}

/** 无权限提示里的动作短名，比权限表的全名更口语（如「部署」而非「部署到环境」） */
const PERMISSION_ACTION: Partial<Record<PermissionKey, string>> = {
  [PERMISSION_KEY.ENV_DEPLOY]: '部署',
  [PERMISSION_KEY.ENV_EDIT]: '编辑',
  [PERMISSION_KEY.ENV_DELETE]: '删除',
  [PERMISSION_KEY.APP_OBSERVATION_VIEW]: '查看观测数据',
};

/** 部署/回滚/下架/观测页共用的空间角色权限入口 */
export function useSpaceRolePermission() {
  const { t } = useI18n();
  const appDetailStore = useAppDetail();
  const appEnvStore = useAppEnvPermissionStore();
  const spaceRolesStore = useSpaceRolesStore();
  const spaceStore = useSpaceStore();
  const userStore = useUserStore();
  const standardEnvMap = computed(() => buildStandardEnvMap(appEnvStore.envList));

  /** 角色数据是否仍在加载；失败由 rolesError 表达，不再一直停留在加载中 */
  const rolesLoading = computed(() => !spaceRolesStore.hasLoaded && !spaceRolesStore.error);
  /** 角色列表加载失败状态 */
  const rolesError = computed(() => spaceRolesStore.error);
  /** 可部署环境权限加载中（每次加载都会重新拉取，期间不沿用旧权限结果） */
  const deployLoading = computed(() => appEnvStore.deployableEnvsLoading);

  /** 特性环境换成来源环境的身份再判定 */
  function toTarget(env: EnvOperateTarget): RoleTarget {
    if (env.kind === 'feature') {
      const sourceEnv = getFeatureSourceEnv(env, standardEnvMap.value);
      if (!sourceEnv) return { appID: appDetailStore.appID };
      return {
        appID: appDetailStore.appID,
        envID: sourceEnv.id,
        envName: sourceEnv.name,
        envType: sourceEnv.type,
      };
    }
    return { appID: appDetailStore.appID, envID: env.id, envName: env.name, envType: env.type };
  }

  function envLabel(env: EnvOperateTarget) {
    return env.displayName || env.name || t('该环境');
  }

  /**
   * 部署权限：按后端 perm=deploy 返回的可部署环境集合判断。
   * 后端特性环境鉴权走来源标准环境，且 perm=deploy 会按来源环境权限返回特性环境，
   * 因此命中来源环境或特性环境自身都视为可部署，与后端判定保持一致。
   */
  function canDeployEnv(env: EnvOperateTarget) {
    const target = toTarget(env);
    const deployableEnvNames = appEnvStore.deployableEnvNames;
    const canDeploySourceEnv = Boolean(target.envName && deployableEnvNames.has(target.envName));
    const canDeployDirectEnv = deployableEnvNames.has(env.name);
    return canDeploySourceEnv || canDeployDirectEnv;
  }

  /** 角色权限：按当前用户角色并集与权限项元数据判定 */
  function canUseRolePermissionByEnv(permission: PermissionKey, env: EnvOperateTarget) {
    return canUsePermission(
      spaceRolesStore.roles as PermissionRole[],
      userStore.currentUsername,
      permission,
      toTarget(env),
    );
  }

  /** 部署权限：可部署环境集合可能正在刷新，刷新期间保留旧结果仅用于稳定展示，由 loading 标记阻止操作 */
  function getDeployPermission(env: EnvOperateTarget): PermissionResult {
    const loading = appEnvStore.deployableEnvsLoading;
    const hasResult = appEnvStore.hasDeployResult;
    if (loading) {
      const allowed = hasResult ? canDeployEnv(env) : false;
      return {
        allowed,
        loading: true,
        message: allowed || !hasResult ? '' : deniedMessage(PERMISSION_KEY.ENV_DEPLOY, { env }),
      };
    }
    if (!appEnvStore.deployableEnvsLoaded) return { allowed: false, loading: true, message: '' };
    if (appEnvStore.deployableEnvsError) {
      return { allowed: false, loading: false, message: t('权限加载失败，请重试') };
    }
    const allowed = canDeployEnv(env);
    return {
      allowed,
      loading: false,
      message: allowed ? '' : deniedMessage(PERMISSION_KEY.ENV_DEPLOY, { env }),
    };
  }

  /** 判定某个环境上的权限：部署走可部署环境集合，其余走角色权限 */
  function getPermission(permission: PermissionKey, env: EnvOperateTarget): PermissionResult {
    if (permission === PERMISSION_KEY.ENV_DEPLOY) return getDeployPermission(env);
    if (!spaceRolesStore.hasLoaded) {
      return {
        allowed: false,
        loading: !spaceRolesStore.error,
        message: spaceRolesStore.error ? t('权限加载失败，请重试') : '',
      };
    }
    const allowed = canUseRolePermissionByEnv(permission, env);
    return { allowed, loading: false, message: allowed ? '' : deniedMessage(permission, { env }) };
  }

  /** 环境未就绪时 fail-closed，仍如实反映权限加载态；供页面统一调用，避免重复判空与字段展开 */
  function getEnvPermission(permission: PermissionKey, env?: EnvWithSource | null): PermissionResult {
    if (!env?.id || !env.name) {
      const loading = permission === PERMISSION_KEY.ENV_DEPLOY ? deployLoading.value : rolesLoading.value;
      return { allowed: false, loading, message: '' };
    }
    return getPermission(permission, env as EnvOperateTarget);
  }

  /** 创建环境权限：不传 envType 时判断是否存在可创建的环境范围，传入时按目标环境分类判断 */
  function getCreateEnvPermission(envType?: string): PermissionResult {
    if (!spaceRolesStore.hasLoaded) {
      return {
        allowed: false,
        loading: !spaceRolesStore.error,
        message: spaceRolesStore.error ? t('权限加载失败，请重试') : '',
      };
    }
    const roles = spaceRolesStore.roles as PermissionRole[];
    const allowed = canUsePermission(roles, userStore.currentUsername, PERMISSION_KEY.ENV_CREATE, { envType });
    if (allowed) return { allowed: true, loading: false, message: '' };
    return {
      allowed: false,
      loading: false,
      message: deniedMessage(PERMISSION_KEY.ENV_CREATE),
    };
  }

  /** 统一的无权限提示出口：按权限项 scope 与环境/应用目标选择文案 */
  function deniedMessage(permission: PermissionKey, target: DeniedTarget = {}) {
    const item = PERMISSION_LIST.find(entry => entry.key === permission);
    const action = actionText(permission);
    if (item?.scope === 'app' && target.appName) {
      return t('暂无 {app} 应用的{action}权限，请联系空间管理员申请。', { action, app: target.appName });
    }
    if ((item?.scope === 'env' || item?.scope === 'app-env') && target.env) {
      return t('暂无 {env} 环境的{action}权限，请联系空间管理员申请。', { action, env: envLabel(target.env) });
    }
    return t('暂无{action}的权限，请联系空间管理员申请。', { action });
  }

  function actionText(permission: PermissionKey) {
    const actionKey =
      PERMISSION_ACTION[permission] || PERMISSION_LIST.find(item => item.key === permission)?.operation || permission;
    return t(actionKey);
  }

  /** 空间级权限判定（如空间编辑）：仅校验角色是否拥有权限项，不区分应用/环境范围 */
  function getSpacePermission(permission: PermissionKey): PermissionResult {
    if (!spaceRolesStore.hasLoaded) {
      return {
        allowed: false,
        loading: !spaceRolesStore.error,
        message: spaceRolesStore.error ? t('权限加载失败，请重试') : '',
      };
    }
    const roles = spaceRolesStore.roles as PermissionRole[];
    if (canUsePermission(roles, userStore.currentUsername, permission)) {
      return { allowed: true, loading: false, message: '' };
    }
    return {
      allowed: false,
      loading: false,
      message: deniedMessage(permission),
    };
  }

  /** 角色列表加载失败后重试 */
  function retryRoles() {
    const workspaceID = spaceStore.currentSpace || spaceRolesStore.workspaceID;
    if (workspaceID) void spaceRolesStore.fetchRolesList(workspaceID);
  }

  watch(
    () => appDetailStore.appID,
    appID => {
      void appEnvStore.loadAppEnvPermission(appID);
    },
    { immediate: true },
  );

  return {
    deployLoading,
    getCreateEnvPermission,
    getEnvPermission,
    getPermission,
    getSpacePermission,
    retryRoles,
    rolesError,
    rolesLoading,
  };
}

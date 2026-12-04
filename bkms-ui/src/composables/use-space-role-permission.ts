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

import { computed, reactive, watch } from 'vue';

import { useI18n } from 'vue-i18n';
import { EnvService } from '~/api/modules/v1';
import { DEPLOY_PERMISSION_KEY, OBSERVATION_PERMISSION_KEY } from '~/common/permissions';
import { useAppDetail } from '~/stores/app-detail';
import { useSpaceStore } from '~/stores/space';
import { useUserStore } from '~/stores/user';

import { loadSpaceRoles, spaceRolesState } from './use-space-roles';

import type { SpaceRoleOutputObj } from '~/api/modules-temp/v1/space-roles.d';

export type EnvOperateTarget = string | undefined | { displayName?: string; name?: string; type?: string };
export type RoleTarget = { appID?: string; envName?: string; envType?: string };
/** 业务侧直接使用后端返回的角色结构，id 只是 UUID，roleCode 才是角色标识 */

interface EnvCatalogItem {
  displayName: string;
  kind: string;
  sourceEnvID: string;
  type: string;
}

const envCatalog = reactive<{
  appID: string;
  meta: Record<string, EnvCatalogItem>;
  nameById: Record<string, string>;
  typeById: Record<string, string>;
}>({ appID: '', meta: {}, nameById: {}, typeById: {} });

export function canUseRolePermission(roles: SpaceRoleOutputObj[], username: string, permission: string, target: RoleTarget) {
  return rolesGranting(roles, username, permission, target).length > 0;
}

/** APM 只看环境范围；内置角色保留原模板权限，自定义角色需要显式勾选 */
export function canViewApm(roles: SpaceRoleOutputObj[], username: string, target: RoleTarget) {
  return roles.some(
    role =>
      role.members.includes(username) &&
      (role.builtin || role.permissions.includes(OBSERVATION_PERMISSION_KEY)) &&
      roleCoversEnv(role, target),
  );
}

/** 某个环境上谁有这个权限，以及权限来自哪些角色 */
export function permissionHolders(roles: SpaceRoleOutputObj[], permission: string, target: RoleTarget) {
  const holders = new Map<string, string[]>();
  for (const role of roles) {
    if (!role.permissions.includes(permission)) continue;
    if (!roleCoversApp(role, target.appID) || !roleCoversEnv(role, target)) continue;
    for (const username of role.members) {
      const names = holders.get(username) || [];
      names.push(role.name);
      holders.set(username, names);
    }
  }
  return [...holders].map(([username, roleNames]) => ({ roleNames, username }));
}

/** 应用范围：指定应用时按 apps[].id 判断 */
export function roleCoversApp(role: SpaceRoleOutputObj, appID?: string) {
  if (role.appScope.mode === 'all') return true;
  if (!appID) return false;
  return role.appScope.apps.some(app => app.id === appID);
}

/** 环境范围：指定环境按 envs[].name，按类型走 envTypes */
export function roleCoversEnv(role: SpaceRoleOutputObj, target: RoleTarget) {
  if (role.envScope.mode === 'all') return true;
  if (role.envScope.mode === 'types') {
    if (!target.envType) return true;
    return role.envScope.envTypes.includes(target.envType);
  }
  if (!target.envName) return true;
  return role.envScope.envs.some(env => env.name === target.envName);
}

/** 一个人的权限 = 所在角色的并集；这里返回实际授予该权限的角色 */
export function rolesGranting(roles: SpaceRoleOutputObj[], username: string, permission: string, target: RoleTarget) {
  return roles.filter(
    role =>
      role.members.includes(username) &&
      role.permissions.includes(permission) &&
      roleCoversApp(role, target.appID) &&
      roleCoversEnv(role, target),
  );
}

/** 部署/回滚/下架/观测页共用的空间角色权限入口 */
export function useSpaceRolePermission() {
  const { t } = useI18n();
  const appDetailStore = useAppDetail();
  const spaceStore = useSpaceStore();
  const userStore = useUserStore();

  watch(
    () => appDetailStore.appID,
    appID => {
      if (appID && envCatalog.appID !== appID) void loadEnvCatalog(appID);
    },
    { immediate: true },
  );

  watch(
    () => appDetailStore.appDetail?.workspaceID || spaceStore.currentSpace,
    workspaceID => {
      if (workspaceID) void loadSpaceRoles(workspaceID);
    },
    { immediate: true },
  );

  const appID = computed(() => appDetailStore.appID);

  /** 特性环境换成来源环境的名字和类型再判定 */
  function toTarget(env: EnvOperateTarget): RoleTarget {
    const name = typeof env === 'string' ? env : env?.name || '';
    const meta = envCatalog.appID === appID.value ? envCatalog.meta[name] : undefined;
    const declaredType = typeof env === 'string' ? '' : env?.type || '';
    if (meta?.kind === 'feature') {
      return {
        appID: appID.value,
        envName: envCatalog.nameById[meta.sourceEnvID] || '',
        envType: envCatalog.typeById[meta.sourceEnvID] || '',
      };
    }
    return { appID: appID.value, envName: name, envType: declaredType || meta?.type || '' };
  }

  function envLabel(env: EnvOperateTarget) {
    if (env && typeof env !== 'string' && env.displayName) return env.displayName;
    const name = typeof env === 'string' ? env : env?.name || '';
    if (name && envCatalog.appID === appID.value && envCatalog.meta[name]) {
      return envCatalog.meta[name].displayName;
    }
    return name || t('该环境');
  }

  function canDeployIn(env: EnvOperateTarget) {
    if (!spaceRolesState.loaded) return true;
    return canUseRolePermission(spaceRolesState.roles, userStore.currentUsername, DEPLOY_PERMISSION_KEY, toTarget(env));
  }

  function deployDeniedMessage(env: EnvOperateTarget) {
    return `${t('你没有部署权限：')}${envLabel(env)}。${t('你的角色都没有覆盖这个环境，请联系空间管理员。')}`;
  }

  /** 特性环境按类型判定；角色还没拉到时先放行，避免接口慢导致整页闪无权限 */
  function canViewApmIn(env?: null | { kind?: string; name?: string; type?: string }) {
    if (!spaceRolesState.loaded) return true;
    const envName = env?.kind === 'feature' ? '' : env?.name || '';
    return canViewApm(spaceRolesState.roles, userStore.currentUsername, { envName, envType: env?.type || '' });
  }

  return {
    canDeployIn,
    deployDeniedMessage,
    canViewApmIn,
  };
}

async function loadEnvCatalog(appID: string) {
  if (!appID) {
    envCatalog.appID = '';
    envCatalog.meta = {};
    envCatalog.nameById = {};
    envCatalog.typeById = {};
    return;
  }
  const res = await EnvService.listAppEnvs({ appID }, { interceptorErr: false });
  const meta: Record<string, EnvCatalogItem> = {};
  const nameById: Record<string, string> = {};
  const typeById: Record<string, string> = {};
  for (const env of res || []) {
    if (!env.name) continue;
    meta[env.name] = {
      displayName: env.displayName || env.name,
      kind: env.kind || '',
      sourceEnvID: env.sourceEnvID || '',
      type: env.type || '',
    };
    if (env.id) {
      nameById[env.id] = env.name;
      if (env.type) typeById[env.id] = env.type;
    }
  }
  envCatalog.meta = meta;
  envCatalog.nameById = nameById;
  envCatalog.typeById = typeById;
  envCatalog.appID = appID;
}

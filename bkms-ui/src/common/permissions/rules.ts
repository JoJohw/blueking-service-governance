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

import { PERMISSION_LIST } from './catalog';

import type { PermissionItem, PermissionKey } from './catalog';
import type { PermissionErrorSource } from './message';
import type { RoleOutputObj, RoleResourceOutputObj } from '~/@types/v1/workspace';

const PERMISSION_ITEM_MAP = new Map<string, PermissionItem>(PERMISSION_LIST.map(item => [item.key, item]));

const BUILTIN_ROLE_KEYS = new Set<string>(['admin', 'developer', 'operator', 'sre']);

/** 权限判定结果：业务只拿它判分支，按钮/禁用展示由消费方按需换算 */
export interface PermissionResult {
  /** 是否允许操作 */
  allowed: boolean;
  /** 产生失败提示的数据源，供组件按来源渲染重试浮层 */
  errorSource?: PermissionErrorSource;
  /** 权限是否仍在加载 */
  loading: boolean;
  /** 无权限或加载中的提示文案 */
  message: string;
  /** 加载失败时的显式重试入口；组件据此在浮层中提供「请重试」 */
  retry?: () => Promise<void> | void;
}

/** 权限规则依赖的角色字段：由消费方保证响应结构完整 */
export type PermissionRole = Required<
  Pick<RoleOutputObj, 'appScope' | 'envScope' | 'members' | 'name' | 'permissions'>
> &
  RoleOutputObj & {
    appScope: { apps: RoleResourceOutputObj[] };
    envScope: { envs: RoleResourceOutputObj[]; envTypes: string[] };
  };

/** 权限判定目标：应用 ID、环境 ID、环境名或环境类型（按环境范围规则匹配） */
export type RoleTarget = { appID?: string; envID?: string; envName?: string; envType?: string };

/** 按后端返回的 key 和顺序展示权限项；本地表只提供展示元数据 */
export function availablePermissions(keys: string[]) {
  return keys
    .map(key => {
      const item = PERMISSION_ITEM_MAP.get(key);
      /** 后端新增权限项时降级为原始 key，避免整块权限面板因契约不一致渲染失败 */
      if (!item) {
        console.error(`未登记的权限项：${key}`);
        return { key, operation: key, resource: key };
      }
      if (item.isAdminOnly) return null;
      return { key, operation: item.operation, resource: item.resource };
    })
    .filter((item): item is { key: string; operation: string; resource: string } => Boolean(item));
}

/** 通用权限判定：按 PERMISSION_LIST 里的 scope/envTarget 元数据匹配应用与环境范围 */
export function canUsePermission(
  roles: PermissionRole[],
  username: string,
  permission: PermissionKey,
  target: RoleTarget = {},
) {
  return rolesGranting(roles, username, permission, target).length > 0;
}

/** 应用范围：指定应用时按 apps[].id 判断 */
export function roleCoversApp(role: PermissionRole, appID?: string) {
  if (role.appScope.mode === 'all') return true;
  if (!appID) return false;
  return role.appScope.apps.some(app => app.id === appID);
}

/** 环境范围：指定环境按 envs[].id，按类型走 envTypes；缺环境信息时按「不覆盖」处理（fail-closed） */
export function roleCoversEnv(role: PermissionRole, target: RoleTarget) {
  if (role.envScope.mode === 'all') return true;
  if (role.envScope.mode === 'types') {
    if (!target.envType) return false;
    return role.envScope.envTypes.includes(target.envType);
  }
  if (!target.envID) return false;
  return role.envScope.envs.some(env => Boolean(env.id) && env.id === target.envID);
}

/** 成员权限取所有角色的并集；这里返回实际授予该权限的角色 */
export function rolesGranting(
  roles: PermissionRole[],
  username: string,
  permission: PermissionKey,
  target: RoleTarget = {},
) {
  return roles.filter(
    role => roleGrantsPermission(role, username, permission) && roleCoversTarget(role, permission, target),
  );
}

function getPermissionItem(permission: PermissionKey): PermissionItem {
  const item = PERMISSION_ITEM_MAP.get(permission);
  if (!item) throw new Error(`未登记的权限项：${permission}`);
  return item;
}

/** 创建环境：仅「全部环境」或「按环境类型」可覆盖（指定环境不包含之后新建的环境） */
function roleCoversEnvCreate(role: PermissionRole, envType?: string) {
  if (role.envScope.mode === 'all') return true;
  if (role.envScope.mode !== 'types' || !role.envScope.envTypes.length) return false;
  return !envType || role.envScope.envTypes.includes(envType);
}

/** 按权限项元数据判断角色是否覆盖目标的应用/环境范围 */
function roleCoversTarget(role: PermissionRole, permission: PermissionKey, target: RoleTarget) {
  const item = getPermissionItem(permission);
  if (item.scope === 'space') return true;
  const appCovered = roleCoversApp(role, target.appID);
  const envCovered =
    item.envTarget === 'create' ? roleCoversEnvCreate(role, target.envType) : roleCoversEnv(role, target);
  switch (item.scope) {
    case 'app':
      return appCovered;
    case 'env':
      return envCovered;
    case 'app-env':
      return appCovered && envCovered;
    default:
      return false;
  }
}

/** 角色是否具备权限项：成员命中后看显式权限列表，内置角色按目录布尔值兜底 */
function roleGrantsPermission(role: PermissionRole, username: string, permission: PermissionKey) {
  if (!role.members.includes(username)) return false;
  if (role.permissions.includes(permission)) return true;
  if (!role.builtin || !role.roleCode || !BUILTIN_ROLE_KEYS.has(role.roleCode)) return false;
  return Boolean(getPermissionItem(permission)[role.roleCode as 'admin' | 'developer' | 'operator' | 'sre']);
}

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

import { describe, expect, it, vi } from 'vitest';

import { availablePermissions, PERMISSION_KEY } from '../src/common/permissions';
import { canUsePermission, rolesGranting } from '../src/common/permissions/rules';

import type { PermissionRole } from '../src/common/permissions/rules';

const DEPLOY = 'env.deploy';

function role(partial: Partial<PermissionRole> & { roleCode: string }): PermissionRole {
  const roleData: PermissionRole = {
    appScope: { apps: [], mode: 'all' },
    builtin: false,
    envScope: { envs: [], envTypes: [], mode: 'all' },
    id: partial.roleCode,
    memberCount: partial.members?.length ?? 0,
    members: [],
    name: partial.roleCode,
    permissions: [DEPLOY],
    ...partial,
  };
  return roleData;
}

const prod = { appID: 'app-a', envID: 'env-prod', envName: 'prod', envType: 'production' };
const dev = { appID: 'app-a', envID: 'env-dev', envName: 'dev', envType: 'development' };

describe('space role permission', () => {
  it('grants nothing to a user without roles', () => {
    expect(canUsePermission([], 'carol', DEPLOY, prod)).toBe(false);
  });

  it('grants a permission when the role covers everything', () => {
    const roles = [role({ roleCode: 'developer', members: ['carol'] })];
    expect(canUsePermission(roles, 'carol', DEPLOY, prod)).toBe(true);
    expect(canUsePermission(roles, 'dave', DEPLOY, prod)).toBe(false);
  });

  it('denies a role that does not have the permission item', () => {
    const roles = [role({ roleCode: 'operator', members: ['carol'], permissions: ['env.view'] })];
    expect(canUsePermission(roles, 'carol', DEPLOY, prod)).toBe(false);
  });

  it('limits a role to its environment types', () => {
    const roles = [
      role({
        roleCode: 'developer',
        members: ['carol'],
        envScope: { envs: [], envTypes: ['development', 'test'], mode: 'types' },
      }),
    ];
    expect(canUsePermission(roles, 'carol', DEPLOY, dev)).toBe(true);
    expect(canUsePermission(roles, 'carol', DEPLOY, prod)).toBe(false);
  });

  it('limits a role to the named environments only', () => {
    const roles = [
      role({
        roleCode: 'prod-release',
        members: ['carol'],
        envScope: {
          envs: [{ id: 'env-prod', name: '生产环境', type: 'production' }],
          envTypes: [],
          mode: 'envs',
        },
      }),
    ];
    expect(canUsePermission(roles, 'carol', DEPLOY, prod)).toBe(true);
    expect(canUsePermission(roles, 'carol', DEPLOY, { ...prod, envID: 'env-prod-gz', envName: 'prod-gz' })).toBe(false);
    expect(canUsePermission(roles, 'carol', DEPLOY, { ...prod, envID: 'env-other', envName: '生产环境' })).toBe(false);
  });

  it('limits a role to the named apps', () => {
    const roles = [
      role({
        roleCode: 'app-only',
        members: ['carol'],
        appScope: { apps: [{ id: 'app-b', name: '应用 B' }], mode: 'apps' },
      }),
    ];
    expect(canUsePermission(roles, 'carol', DEPLOY, prod)).toBe(false);
    expect(canUsePermission(roles, 'carol', DEPLOY, { ...prod, appID: 'app-b' })).toBe(true);
  });

  it('unions the roles a user holds', () => {
    const roles = [
      role({
        roleCode: 'developer',
        members: ['carol'],
        envScope: { envs: [], envTypes: ['development'], mode: 'types' },
      }),
      role({
        roleCode: 'prod-release',
        members: ['carol'],
        envScope: { envs: [], envTypes: ['production'], mode: 'types' },
      }),
    ];
    expect(canUsePermission(roles, 'carol', DEPLOY, dev)).toBe(true);
    expect(canUsePermission(roles, 'carol', DEPLOY, prod)).toBe(true);
    expect(rolesGranting(roles, 'carol', DEPLOY, prod).map(item => item.roleCode)).toEqual(['prod-release']);
  });

  it('treats an unknown environment as not covered', () => {
    const roles = [
      role({
        roleCode: 'developer',
        members: ['carol'],
        envScope: { envs: [], envTypes: ['development'], mode: 'types' },
      }),
    ];
    // fail-closed：环境类型未知时视为不覆盖，不再兜底放行
    expect(canUsePermission(roles, 'carol', DEPLOY, { appID: 'app-a', envName: '', envType: '' })).toBe(false);
  });

  it('lets observation data follow environments only, ignoring the app scope', () => {
    const appOnly = role({
      roleCode: 'app-only',
      appScope: { apps: [{ id: 'app-b', name: '应用 B' }], mode: 'apps' },
      envScope: { envs: [], envTypes: ['development'], mode: 'types' },
      members: ['carol'],
      permissions: [PERMISSION_KEY.APP_OBSERVATION_VIEW],
    });
    expect(
      canUsePermission([appOnly], 'carol', PERMISSION_KEY.APP_OBSERVATION_VIEW, {
        envName: 'dev',
        envType: 'development',
      }),
    ).toBe(true);
    expect(canUsePermission([appOnly], 'carol', PERMISSION_KEY.APP_OBSERVATION_VIEW, prod)).toBe(false);
  });

  it('denies observation data to custom roles without the permission item', () => {
    const noItem = role({ roleCode: 'no-item', members: ['carol'], permissions: ['app.view'] });
    const builtin = role({ roleCode: 'operator', builtin: true, members: ['dave'], permissions: [] });
    expect(canUsePermission([noItem], 'carol', PERMISSION_KEY.APP_OBSERVATION_VIEW, prod)).toBe(false);
    expect(canUsePermission([builtin], 'dave', PERMISSION_KEY.APP_OBSERVATION_VIEW, prod)).toBe(true);
  });

  it('grants observation data to every builtin role', () => {
    for (const code of ['admin', 'developer', 'sre', 'operator'] as const) {
      const builtinRole = role({ roleCode: code, builtin: true, members: ['dave'], permissions: [] });
      expect(canUsePermission([builtinRole], 'dave', PERMISSION_KEY.APP_OBSERVATION_VIEW, prod)).toBe(true);
    }
  });
});

describe('environment management permissions', () => {
  it('matches env.edit/delete by env scope only, ignoring app scope', () => {
    const editor = role({
      roleCode: 'env-editor',
      appScope: { apps: [{ id: 'app-b', name: '应用 B' }], mode: 'apps' },
      envScope: { envs: [{ id: 'env-prod', name: '生产环境', type: 'production' }], envTypes: [], mode: 'envs' },
      members: ['carol'],
      permissions: [PERMISSION_KEY.ENV_EDIT, PERMISSION_KEY.ENV_DELETE],
    });
    expect(canUsePermission([editor], 'carol', PERMISSION_KEY.ENV_EDIT, prod)).toBe(true);
    expect(canUsePermission([editor], 'carol', PERMISSION_KEY.ENV_DELETE, prod)).toBe(true);
    expect(canUsePermission([editor], 'carol', PERMISSION_KEY.ENV_EDIT, dev)).toBe(false);
    expect(canUsePermission([editor], 'dave', PERMISSION_KEY.ENV_EDIT, prod)).toBe(false);
  });

  it('matches env.edit by env type and rejects unknown env type', () => {
    const typeEditor = role({
      roleCode: 'type-editor',
      envScope: { envs: [], envTypes: ['test'], mode: 'types' },
      members: ['carol'],
      permissions: [PERMISSION_KEY.ENV_EDIT],
    });
    expect(canUsePermission([typeEditor], 'carol', PERMISSION_KEY.ENV_EDIT, { envType: 'test' })).toBe(true);
    expect(canUsePermission([typeEditor], 'carol', PERMISSION_KEY.ENV_EDIT, prod)).toBe(false);
    expect(canUsePermission([typeEditor], 'carol', PERMISSION_KEY.ENV_EDIT, {})).toBe(false);
  });

  it('allows env.create only for all environments or matching env types', () => {
    const allCreator = role({
      roleCode: 'all-creator',
      members: ['carol'],
      permissions: [PERMISSION_KEY.ENV_CREATE],
    });
    const typedCreator = role({
      roleCode: 'typed-creator',
      envScope: { envs: [], envTypes: ['test', 'development'], mode: 'types' },
      members: ['dave'],
      permissions: [PERMISSION_KEY.ENV_CREATE],
    });
    const namedCreator = role({
      roleCode: 'named-creator',
      envScope: { envs: [{ id: 'env-prod', name: 'prod', type: 'production' }], envTypes: [], mode: 'envs' },
      members: ['eve'],
      permissions: [PERMISSION_KEY.ENV_CREATE],
    });

    expect(canUsePermission([allCreator], 'carol', PERMISSION_KEY.ENV_CREATE)).toBe(true);
    expect(canUsePermission([allCreator], 'carol', PERMISSION_KEY.ENV_CREATE, { envType: 'production' })).toBe(true);
    expect(canUsePermission([typedCreator], 'dave', PERMISSION_KEY.ENV_CREATE)).toBe(true);
    expect(canUsePermission([typedCreator], 'dave', PERMISSION_KEY.ENV_CREATE, { envType: 'test' })).toBe(true);
    expect(canUsePermission([typedCreator], 'dave', PERMISSION_KEY.ENV_CREATE, { envType: 'production' })).toBe(false);
    expect(canUsePermission([namedCreator], 'eve', PERMISSION_KEY.ENV_CREATE)).toBe(false);
    expect(canUsePermission([namedCreator], 'eve', PERMISSION_KEY.ENV_CREATE, { envType: 'production' })).toBe(false);
    expect(canUsePermission([allCreator], 'dave', PERMISSION_KEY.ENV_CREATE)).toBe(false);
  });

  it('checks space.edit only by membership and permission item', () => {
    const editor = role({
      roleCode: 'space-editor',
      appScope: { apps: [{ id: 'app-b', name: '应用 B' }], mode: 'apps' },
      envScope: { envs: [], envTypes: ['test'], mode: 'types' },
      members: ['carol'],
      permissions: [PERMISSION_KEY.SPACE_EDIT],
    });
    const other = role({ roleCode: 'other', members: ['dave'], permissions: [PERMISSION_KEY.ENV_EDIT] });

    expect(canUsePermission([editor], 'carol', PERMISSION_KEY.SPACE_EDIT)).toBe(true);
    expect(canUsePermission([editor], 'dave', PERMISSION_KEY.SPACE_EDIT)).toBe(false);
    expect(canUsePermission([other], 'dave', PERMISSION_KEY.SPACE_EDIT)).toBe(false);
  });
});

describe('permission display list', () => {
  it('degrades unregistered keys to the raw key instead of throwing', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const items = availablePermissions(['env.deploy', 'app.archive']);

    expect(items).toEqual([
      { key: 'env.deploy', operation: '部署到环境', resource: '环境' },
      { key: 'app.archive', operation: 'app.archive', resource: 'app.archive' },
    ]);
    expect(errorSpy).toHaveBeenCalledWith('未登记的权限项：app.archive');
    errorSpy.mockRestore();
  });
});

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

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PERMISSION_KEY } from '~/common/permissions';
import { useAppDetail } from '~/stores/app-detail';
import { usePermissionStore } from '~/stores/permission';
import { useSpaceStore } from '~/stores/space';
import { useSpaceRolesStore } from '~/stores/space-roles';
import { useUserStore } from '~/stores/user';

import type { PermissionRole } from '~/common/permissions/rules';
import type { PermissionEnvTarget } from '~/stores/permission';

const mocks = vi.hoisted(() => ({
  listAppEnvs: vi.fn(),
  listWorkspaceRoles: vi.fn(),
}));

vi.mock('~/api/modules/v1/env', () => ({ EnvService: { listAppEnvs: mocks.listAppEnvs } }));
vi.mock('~/api/modules/v1/workspace', () => ({
  WorkspaceService: { listWorkspaceRoles: mocks.listWorkspaceRoles },
}));

describe('permission store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mocks.listAppEnvs.mockReset().mockResolvedValue([]);
    mocks.listWorkspaceRoles.mockReset().mockResolvedValue({ data: [], permissions: [] });

    useSpaceStore().currentSpace = 'ws-a';
    useAppDetail().updateAppID('app-a');
    useUserStore().setUserInfo({ user_id: 'alice' });
  });

  it('空间角色权限在同一空间复用已加载结果', async () => {
    const store = usePermissionStore();

    await vi.waitFor(() => expect(mocks.listWorkspaceRoles).toHaveBeenCalledTimes(1));
    expect(store.check(PERMISSION_KEY.SPACE_VIEW)).toMatchObject({ allowed: false });
    expect(mocks.listWorkspaceRoles).toHaveBeenCalledTimes(1);
    expect(mocks.listWorkspaceRoles).toHaveBeenCalledWith({ workspaceID: 'ws-a' }, { needRes: true });
  });

  it('业务更新角色后可直接写入权限缓存', async () => {
    const store = usePermissionStore();
    const roles: PermissionRole[] = [
      {
        appScope: { apps: [], mode: 'all' },
        envScope: { envs: [], envTypes: ['test'], mode: 'types' },
        members: ['alice'],
        name: '测试角色',
        permissions: ['env.create'],
        roleCode: 'custom',
      },
    ];

    await vi.waitFor(() => expect(mocks.listWorkspaceRoles).toHaveBeenCalledTimes(1));
    store.updateCache({ roles, type: 'workspace-roles', workspaceID: 'ws-a' });

    expect(store.check(PERMISSION_KEY.ENV_CREATE)).toMatchObject({ allowed: true, loading: false });
    expect(mocks.listWorkspaceRoles).toHaveBeenCalledTimes(1);
  });

  it('普通应用权限只加载可见环境列表', async () => {
    usePermissionStore();

    await vi.waitFor(() => expect(mocks.listAppEnvs).toHaveBeenCalledTimes(1));

    expect(mocks.listAppEnvs).toHaveBeenCalledTimes(1);
    expect(mocks.listAppEnvs).toHaveBeenCalledWith({ appID: 'app-a' });
  });

  it('业务更新可部署环境后直接使用新缓存', async () => {
    const store = usePermissionStore();
    const env: PermissionEnvTarget = { id: 'env-a', name: 'env-a', type: 'standard' };

    await vi.waitFor(() => expect(mocks.listAppEnvs).toHaveBeenCalledTimes(1));
    store.updateCache({ appID: 'app-a', envNames: ['env-a'], type: 'deployable-envs' });

    expect(store.check(PERMISSION_KEY.ENV_DEPLOY, env)).toMatchObject({ allowed: true, loading: false });
    expect(mocks.listAppEnvs).toHaveBeenCalledTimes(1);
  });

  it('部署权限首次判断时才加载可部署环境范围', async () => {
    const store = usePermissionStore();
    const env: PermissionEnvTarget = { id: 'env-a', name: 'env-a', type: 'standard' };

    store.check(PERMISSION_KEY.ENV_DEPLOY, env);
    await vi.waitFor(() => expect(mocks.listAppEnvs).toHaveBeenCalledTimes(2));

    expect(mocks.listAppEnvs).toHaveBeenCalledTimes(2);
    expect(mocks.listAppEnvs).toHaveBeenCalledWith({ appID: 'app-a' });
    expect(mocks.listAppEnvs).toHaveBeenCalledWith({ appID: 'app-a', perm: 'deploy' });

    store.check(PERMISSION_KEY.ENV_DEPLOY, env);
    expect(mocks.listAppEnvs).toHaveBeenCalledTimes(2);
  });

  it('权限判断和成员管理共用一份角色请求与缓存', async () => {
    const memberRolesStore = useSpaceRolesStore();
    const permissionStore = usePermissionStore();
    const roles: PermissionRole[] = [
      {
        appScope: { apps: [], mode: 'all' },
        envScope: { envs: [], envTypes: ['test'], mode: 'types' },
        members: ['alice'],
        name: '测试角色',
        permissions: ['env.create'],
        roleCode: 'custom',
      },
    ];

    await vi.waitFor(() => expect(mocks.listWorkspaceRoles).toHaveBeenCalled());
    permissionStore.updateCache({ roles, type: 'workspace-roles', workspaceID: 'ws-a' });

    expect(mocks.listWorkspaceRoles).toHaveBeenCalledTimes(1);
    expect(memberRolesStore.roles).toEqual(roles);
    expect(permissionStore.check(PERMISSION_KEY.ENV_CREATE, { envType: 'test' })).toMatchObject({ allowed: true });
  });

  it('同一个 Pinia 实例返回同一个统一权限 store', () => {
    expect(usePermissionStore()).toBe(usePermissionStore());
  });

  it('通过统一 check 出口按权限类型计算创建环境权限', async () => {
    mocks.listWorkspaceRoles.mockResolvedValue({
      data: [
        {
          appScope: { apps: [], mode: 'all' },
          envScope: { envs: [], envTypes: ['test'], mode: 'types' },
          members: ['alice'],
          name: '测试角色',
          permissions: ['env.create'],
          roleCode: 'custom',
        },
      ],
      permissions: ['env.create'],
    });
    const store = usePermissionStore();
    await vi.waitFor(() => expect(mocks.listWorkspaceRoles).toHaveBeenCalledTimes(1));
    expect(useUserStore().currentUsername).toBe('alice');
    expect(store.check(PERMISSION_KEY.ENV_CREATE)).toMatchObject({ allowed: true });
    expect(store.check(PERMISSION_KEY.ENV_CREATE, { envType: 'test' })).toMatchObject({ allowed: true });
    expect(store.check(PERMISSION_KEY.ENV_CREATE, { envType: 'production' })).toMatchObject({ allowed: false });
  });
});

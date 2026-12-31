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
vi.mock('~/modules/i18n', () => ({
  i18n: {
    global: {
      t: (key: string, values: Record<string, string> = {}) =>
        key.replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match),
    },
  },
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

  it('加载角色后直接使用角色权限结果', async () => {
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
    mocks.listWorkspaceRoles.mockResolvedValue({ data: roles, permissions: ['env.create'] });
    const store = usePermissionStore();

    await vi.waitFor(() => expect(mocks.listWorkspaceRoles).toHaveBeenCalledTimes(1));
    expect(store.check(PERMISSION_KEY.ENV_CREATE)).toMatchObject({ allowed: true, loading: false });
    expect(mocks.listWorkspaceRoles).toHaveBeenCalledTimes(1);
  });

  it('普通应用权限只加载可见环境列表', async () => {
    usePermissionStore();

    await vi.waitFor(() => expect(mocks.listAppEnvs).toHaveBeenCalledTimes(1));

    expect(mocks.listAppEnvs).toHaveBeenCalledTimes(1);
    expect(mocks.listAppEnvs).toHaveBeenCalledWith({ appID: 'app-a' });
  });

  it('使用后端返回的可部署环境判断部署权限', async () => {
    const env: PermissionEnvTarget = { id: 'env-a', name: 'env-a', type: 'standard' };
    mocks.listAppEnvs.mockImplementation(({ perm }: { perm?: string }) =>
      perm === 'deploy' ? Promise.resolve([env]) : Promise.resolve([]),
    );
    const store = usePermissionStore();

    store.check(PERMISSION_KEY.ENV_DEPLOY, env);
    await vi.waitFor(() => expect(mocks.listAppEnvs).toHaveBeenCalledTimes(2));

    expect(store.check(PERMISSION_KEY.ENV_DEPLOY, env)).toMatchObject({ allowed: true, loading: false });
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

  it('部署权限只认 perm=deploy 返回的环境，不使用来源环境兜底', async () => {
    const sourceEnv: PermissionEnvTarget = { id: 'env-a', name: 'prod', type: 'production' };
    const featureEnv: PermissionEnvTarget = {
      id: 'feature-a',
      kind: 'feature',
      name: 'ETEST',
      sourceEnvID: sourceEnv.id,
      type: 'development',
    };
    mocks.listAppEnvs.mockImplementation(({ perm }: { perm?: string }) =>
      Promise.resolve(perm === 'deploy' ? [sourceEnv] : [sourceEnv, featureEnv]),
    );
    const store = usePermissionStore();

    store.check(PERMISSION_KEY.ENV_DEPLOY, featureEnv);
    await vi.waitFor(() => expect(store.check(PERMISSION_KEY.ENV_DEPLOY, featureEnv).loading).toBe(false));

    expect(store.check(PERMISSION_KEY.ENV_DEPLOY, featureEnv)).toMatchObject({ allowed: false, loading: false });
  });

  it('reload=true 时失效缓存并立即重拉可见和可部署环境列表', async () => {
    const sourceEnv = { id: 'env-a', name: 'prod', type: 'production' };
    const featureEnv = { id: 'feature-a', name: 'ETEST', kind: 'feature', type: 'development' };
    mocks.listAppEnvs.mockImplementation(({ perm }: { perm?: string }) =>
      Promise.resolve(perm === 'deploy' ? [sourceEnv, featureEnv] : [sourceEnv, featureEnv]),
    );
    const store = usePermissionStore();

    await vi.waitFor(() => expect(mocks.listAppEnvs).toHaveBeenCalledTimes(1));
    await store.invalidateAppEnvAccess({ reload: true });

    expect(mocks.listAppEnvs).toHaveBeenCalledTimes(3);
    expect(mocks.listAppEnvs).toHaveBeenNthCalledWith(2, { appID: 'app-a' });
    expect(mocks.listAppEnvs).toHaveBeenNthCalledWith(3, { appID: 'app-a', perm: 'deploy' });
    expect(store.check(PERMISSION_KEY.ENV_DEPLOY, featureEnv)).toMatchObject({ allowed: true, loading: false });
  });

  it('只标记失效时不立即请求，下次读取部署权限时再按需重拉', async () => {
    const env = { id: 'env-a', name: 'prod', type: 'production' };
    mocks.listAppEnvs.mockResolvedValue([env]);
    const store = usePermissionStore();

    await vi.waitFor(() => expect(mocks.listAppEnvs).toHaveBeenCalledTimes(1));
    await store.invalidateAppEnvAccess();

    expect(mocks.listAppEnvs).toHaveBeenCalledTimes(1);

    store.check(PERMISSION_KEY.ENV_DEPLOY, env);
    await vi.waitFor(() => expect(mocks.listAppEnvs).toHaveBeenCalledTimes(3));

    expect(mocks.listAppEnvs).toHaveBeenCalledWith({ appID: 'app-a' });
    expect(mocks.listAppEnvs).toHaveBeenCalledWith({ appID: 'app-a', perm: 'deploy' });
    expect(store.check(PERMISSION_KEY.ENV_DEPLOY, env)).toMatchObject({ allowed: true, loading: false });
  });

  it('权限判断和成员管理共用一份角色请求与缓存', async () => {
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
    mocks.listWorkspaceRoles.mockResolvedValue({ data: roles, permissions: ['env.create'] });
    const memberRolesStore = useSpaceRolesStore();
    const permissionStore = usePermissionStore();

    await vi.waitFor(() => expect(mocks.listWorkspaceRoles).toHaveBeenCalled());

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

  describe('权限提示文案', () => {
    it('无权限时按权限类型输出中文动作，不露出权限 key', async () => {
      mocks.listWorkspaceRoles.mockResolvedValue({ data: [], permissions: [] });
      const store = usePermissionStore();
      await vi.waitFor(() => expect(mocks.listWorkspaceRoles).toHaveBeenCalledTimes(1));

      expect(store.check(PERMISSION_KEY.ENV_CREATE).message).toBe('你暂无创建标准环境的权限，请联系空间管理员申请。');
      expect(store.check(PERMISSION_KEY.APP_DELETE).message).toBe('你暂无删除该应用的权限，请联系空间管理员申请。');
      expect(store.check(PERMISSION_KEY.APP_EDIT).message).toBe('你暂无编辑该应用配置的权限，请联系空间管理员申请。');
    });

    it('新建环境类型未授权时带出具体环境类型名', async () => {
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

      expect(store.check(PERMISSION_KEY.ENV_CREATE, { envType: 'test' }).message).toBe('');
      expect(store.check(PERMISSION_KEY.ENV_CREATE, { envType: 'production' }).message).toBe(
        '你暂无创建「生产」环境的权限，请联系空间管理员申请。',
      );
    });

    it('部署总览区分无可用环境与无部署权限，实例列表带出环境名', async () => {
      const createStore = () => {
        setActivePinia(createPinia());
        useAppDetail().updateAppID('app-a');
        return usePermissionStore();
      };

      // 没有可用环境
      mocks.listAppEnvs.mockReset().mockResolvedValue([]);
      let store = createStore();
      await vi.waitFor(() => expect(store.check(PERMISSION_KEY.ENV_DEPLOY).loading).toBe(false));
      expect(store.check(PERMISSION_KEY.ENV_DEPLOY).message).toBe(
        '当前应用暂无可用环境，请先创建环境或联系空间管理员创建。',
      );

      // 有可用环境但均无部署权限
      mocks.listAppEnvs
        .mockReset()
        .mockImplementation(({ perm }: { perm?: string }) =>
          perm === 'deploy'
            ? Promise.resolve([])
            : Promise.resolve([{ id: 'env-a', name: 'prod', displayName: '生产', type: 'production' }]),
        );
      store = createStore();
      await vi.waitFor(() => expect(store.check(PERMISSION_KEY.ENV_DEPLOY).loading).toBe(false));
      expect(store.check(PERMISSION_KEY.ENV_DEPLOY).message).toBe(
        '你暂无将该应用部署到任何环境的权限，请联系空间管理员申请。',
      );
      expect(
        store.check(PERMISSION_KEY.ENV_DEPLOY, { id: 'env-a', name: 'prod', displayName: '生产', type: 'production' })
          .message,
      ).toBe('你暂无将该应用部署到「生产」的权限，请联系空间管理员申请。');

      // 仅部分环境可部署
      mocks.listAppEnvs.mockReset().mockImplementation(({ perm }: { perm?: string }) =>
        perm === 'deploy'
          ? Promise.resolve([{ id: 'env-a', name: 'prod', displayName: '生产', type: 'production' }])
          : Promise.resolve([
              { id: 'env-a', name: 'prod', displayName: '生产', type: 'production' },
              { id: 'env-b', name: 'test', displayName: '测试', type: 'test' },
            ]),
      );
      store = createStore();
      await vi.waitFor(() => expect(store.check(PERMISSION_KEY.ENV_DEPLOY).loading).toBe(false));
      expect(store.check(PERMISSION_KEY.ENV_DEPLOY)).toMatchObject({ allowed: true, message: '' });
      expect(
        store.check(PERMISSION_KEY.ENV_DEPLOY, { id: 'env-b', name: 'test', displayName: '测试', type: 'test' })
          .message,
      ).toBe('你暂无将该应用部署到「测试」的权限，请联系空间管理员申请。');
    });

    it('角色加载失败输出权限加载失败提示', async () => {
      mocks.listWorkspaceRoles.mockRejectedValue(new Error('network'));
      const store = usePermissionStore();
      await vi.waitFor(() => expect(store.workspaceRoleError).toBe(true));
      const result = store.check(PERMISSION_KEY.APP_EDIT);
      expect(result.message).toBe('权限加载失败，请重试');
      expect(result.errorSource).toBe('workspace');
      expect(result.retry).toBeTypeOf('function');
    });

    it('应用环境列表加载失败输出应用环境加载失败提示', async () => {
      mocks.listWorkspaceRoles.mockResolvedValue({ data: [], permissions: [] });
      mocks.listAppEnvs.mockRejectedValue(new Error('network'));
      const store = usePermissionStore();
      await vi.waitFor(() => expect(store.check(PERMISSION_KEY.ENV_DEPLOY).message).toBe('应用环境加载失败，请重试'));
      expect(store.check(PERMISSION_KEY.ENV_DEPLOY).errorSource).toBe('env-list');
    });

    it('可部署环境列表加载失败输出可部署环境加载失败提示', async () => {
      mocks.listWorkspaceRoles.mockResolvedValue({ data: [], permissions: [] });
      mocks.listAppEnvs.mockImplementation(({ perm }: { perm?: string }) =>
        perm === 'deploy' ? Promise.reject(new Error('network')) : Promise.resolve([]),
      );
      const store = usePermissionStore();
      await vi.waitFor(() => expect(store.check(PERMISSION_KEY.ENV_DEPLOY).message).toBe('可部署环境加载失败，请重试'));
      expect(store.check(PERMISSION_KEY.ENV_DEPLOY).errorSource).toBe('deployable-env');
    });

    it('失败重试只重拉失败的那一份，不重拉已成功的数据', async () => {
      mocks.listAppEnvs.mockImplementation(({ perm }: { perm?: string }) =>
        perm === 'deploy'
          ? Promise.resolve([{ id: 'env-a', name: 'prod', type: 'production' }])
          : Promise.reject(new Error('network')),
      );
      const store = usePermissionStore();
      await vi.waitFor(() => expect(store.check(PERMISSION_KEY.ENV_DEPLOY).errorSource).toBe('env-list'));
      const callsBeforeRetry = mocks.listAppEnvs.mock.calls.length;

      await store.retryAppEnvAccess();

      expect(mocks.listAppEnvs).toHaveBeenCalledTimes(callsBeforeRetry + 1);
      expect(mocks.listAppEnvs).toHaveBeenLastCalledWith({ appID: 'app-a' });
    });
  });
});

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
/**
 * 场景级测试：成员被移除成功后的收口处理。
 *
 * 覆盖：操作他人直接刷新；操作自己仍可访问刷新；操作自己已失去空间权限回首页；
 * 权限刷新失败不误判为被移除 → V = 4。
 */
import { flushPromises, shallowMount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MemberPage from '~/pages/basic/member/index.vue';

import { i18nGlobalMocks } from '../helpers/mock-i18n';

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  spaceStore: {
    currentSpace: 'ws-1',
    refreshWorkspaceList: vi.fn(),
    updateCurrentSpace: vi.fn(),
  },
  spaceRolesStore: {
    error: null as Error | null,
    fetchRolesList: vi.fn(async () => {}),
    hasLoaded: true,
    loading: false,
    roles: [] as unknown[],
  },
  userStore: { currentUsername: 'me' },
  userNameStore: {
    getDisplayName: (name: string) => name,
    resolveUserNames: vi.fn(),
  },
}));

vi.mock('vue-i18n', async () => (await import('../helpers/mock-i18n')).i18nMockFactory());
vi.mock('vue-router', () => ({ useRouter: () => ({ replace: mocks.replace }) }));
vi.mock('bkui-vue', () => ({
  Button: { template: '<button><slot /></button>' },
  InfoBox: vi.fn(),
  Input: { template: '<input />' },
  Message: vi.fn(),
  Radio: { Button: { template: '<span><slot /></span>' }, Group: { template: '<div><slot /></div>' } },
  ResizeLayout: { template: '<div><slot name="aside" /><slot /></div>' },
  Sideslider: { template: '<div><slot /></div>' },
}));
vi.mock('bkui-vue/lib/icon', () => ({
  Del: { template: '<i />' },
  EditLine: { template: '<i />' },
  Plus: { template: '<i />' },
}));
vi.mock('~/api/modules/v1', () => ({
  AppService: { listApps: vi.fn(async () => []) },
  EnvService: { listEnvs: vi.fn(async () => []) },
}));
vi.mock('~/api/modules/v1/workspace', () => ({
  WorkspaceService: {
    deleteWorkspaceRole: vi.fn(),
    getWorkspace: vi.fn(async () => ({ currentUserIsSpaceAdmin: true })),
    listWorkspaceUsers: vi.fn(async () => []),
    removeWorkspaceUser: vi.fn(),
  },
}));
vi.mock('~/stores/space', () => ({ useSpaceStore: () => mocks.spaceStore }));
vi.mock('~/stores/space-roles', () => ({ useSpaceRolesStore: () => mocks.spaceRolesStore }));
vi.mock('~/stores/user', () => ({ useUserStore: () => mocks.userStore }));
vi.mock('~/stores/user-name', () => ({ useUserNameStore: () => mocks.userNameStore }));
vi.mock('~/components/user-display.vue', () => ({ default: { template: '<span />' } }));
vi.mock('~/components/skeleton/content-skeleton.vue', () => ({ default: { template: '<div><slot /></div>' } }));
vi.mock('~/components/skeleton/skeleton-layout', () => ({
  default: { shape: { template: '<span />' }, table: { template: '<span />' } },
}));
vi.mock('~/pages/basic/member/role/space-roles.vue', () => ({ default: { template: '<div />' } }));
vi.mock('~/pages/basic/member/role/permission-matrix.vue', () => ({ default: { template: '<div />' } }));
vi.mock('~/pages/basic/member/role/role-create-drawer.vue', () => ({ default: { template: '<div />' } }));
vi.mock('~/pages/basic/member/role/role-edit-drawer.vue', () => ({ default: { template: '<div />' } }));
vi.mock('~/pages/basic/member/role/role-member-dialog.vue', () => ({ default: { template: '<div />' } }));
vi.mock('~/pages/basic/member/user/member-add-slider.vue', () => ({ default: { template: '<div />' } }));
vi.mock('~/pages/basic/member/user/member-perspective.vue', () => ({ default: { template: '<div />' } }));
vi.mock('~/pages/basic/member/user/member-table.vue', () => ({ default: { template: '<div />' } }));
vi.mock('~/pages/basic/member/components/entity-list-item.vue', () => ({ default: { template: '<div />' } }));
vi.mock('~/pages/basic/member/components/entity-list-row.vue', () => ({ default: { template: '<div />' } }));

const mountOptions = {
  global: {
    directives: { 'bk-tooltips': {} },
    mocks: i18nGlobalMocks,
    stubs: {
      Skeleton: { template: '<div><slot /></div>' },
    },
  },
};

async function mountPage() {
  const wrapper = shallowMount(MemberPage, mountOptions);
  await flushPromises();
  const state = (wrapper.vm as unknown as { $: { setupState: Record<string, unknown> } }).$.setupState;
  return { wrapper, state };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.spaceStore.currentSpace = 'ws-1';
});

describe('成员移除成功后的收口处理', () => {
  it('操作他人时不查询空间列表，直接刷新相关数据', async () => {
    const { state } = await mountPage();
    mocks.spaceRolesStore.fetchRolesList.mockClear();

    await (state.handleMemberRemoved as (username: string) => Promise<void>)('other');
    await flushPromises();

    expect(mocks.spaceStore.refreshWorkspaceList).not.toHaveBeenCalled();
    expect(mocks.spaceStore.updateCurrentSpace).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
    expect(mocks.spaceRolesStore.fetchRolesList).toHaveBeenCalled();
  });

  it('操作自己且仍可访问空间时，刷新数据不跳转', async () => {
    const { state } = await mountPage();
    mocks.spaceRolesStore.fetchRolesList.mockClear();
    mocks.spaceStore.refreshWorkspaceList.mockResolvedValue([{ id: 'ws-1' }]);

    await (state.handleMemberRemoved as (username: string) => Promise<void>)('me');
    await flushPromises();

    expect(mocks.spaceStore.refreshWorkspaceList).toHaveBeenCalled();
    expect(mocks.spaceStore.updateCurrentSpace).not.toHaveBeenCalledWith('');
    expect(mocks.replace).not.toHaveBeenCalled();
    expect(mocks.spaceRolesStore.fetchRolesList).toHaveBeenCalled();
  });

  it('操作自己且已失去空间访问权限时，清空空间状态并回首页', async () => {
    const { state } = await mountPage();
    mocks.spaceRolesStore.fetchRolesList.mockClear();
    mocks.spaceStore.refreshWorkspaceList.mockResolvedValue([{ id: 'ws-2' }]);

    await (state.handleMemberRemoved as (username: string) => Promise<void>)('me');
    await flushPromises();

    expect(mocks.spaceStore.updateCurrentSpace).toHaveBeenCalledWith('');
    expect(mocks.replace).toHaveBeenCalledWith({ name: 'home' });
    expect(mocks.spaceRolesStore.fetchRolesList).not.toHaveBeenCalled();
  });

  it('权限刷新失败时不误判为被移除，停留在当前页', async () => {
    const { state } = await mountPage();
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.spaceStore.refreshWorkspaceList.mockRejectedValue(new Error('network'));
    mocks.spaceRolesStore.fetchRolesList.mockClear();

    await (state.handleMemberRemoved as (username: string) => Promise<void>)('me');
    await flushPromises();

    expect(mocks.spaceStore.updateCurrentSpace).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
    expect(mocks.spaceRolesStore.fetchRolesList).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});

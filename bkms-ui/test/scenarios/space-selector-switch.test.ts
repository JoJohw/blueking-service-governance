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
 * 场景级测试：空间选择器切换空间时按路由 meta.spaceRedirect 决定落点。
 *
 * 覆盖：403 落应用列表、环境页落环境列表且不保留旧资源参数、未声明落点的页面保留当前页、
 * 端口池与健康诊断落环境列表、应用详情落应用列表、连续切换取最后一次落点、无落点且无 space 参数回退应用列表 → V = 8。
 */
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SpaceSelector from '~/pages/home/space-selector.vue';

import { i18nGlobalMocks } from '../helpers/mock-i18n';

const mocks = vi.hoisted(() => {
  const route: {
    meta?: Record<string, string>;
    name: string;
    params: Record<string, string>;
    query: Record<string, unknown>;
  } = { meta: {}, name: '403', params: {}, query: {} };
  return {
    route,
    replace: vi.fn(),
    push: vi.fn(),
    spaceStore: {
      currentSpace: '',
      list: [{ id: 'ws-1', displayName: '空间一', state: 'Ready' }],
      spaceState: { Ready: 'Ready' },
      updateCurrentSpace: vi.fn(),
    },
  };
});

vi.mock('vue-i18n', async () => (await import('../helpers/mock-i18n')).i18nMockFactory());
vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
}));
vi.mock('~/stores/space', () => ({ useSpaceStore: () => mocks.spaceStore }));
vi.mock('~/pages/home/team-space.vue', () => ({ default: { template: '<div />' } }));
vi.mock('bkui-vue', () => ({
  Loading: { template: '<span><slot /></span>' },
  Select: { template: '<div><slot name="trigger" /><slot name="extension" /></div>' },
  SelectBottomAction: { template: '<div><slot /></div>' },
  SelectBottomActionItem: { template: '<div><slot /></div>' },
}));
vi.mock('bkui-vue/lib/icon', () => ({ AngleDownFill: { template: '<i />' } }));

const mountOptions = {
  global: {
    directives: { test: {} },
    mocks: i18nGlobalMocks,
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.route = {
    meta: { spaceRedirect: 'app' },
    name: '403',
    params: {},
    query: { workspaceID: 'ws-9', redirect: '/ws-9/app' },
  };
});

describe('空间选择器：切换空间兜底', () => {
  it('403 路由切换空间时应跳到目标空间默认页', async () => {
    const wrapper = mount(SpaceSelector, mountOptions);
    const state = (wrapper.vm as unknown as { $: { setupState: Record<string, unknown> } }).$.setupState;

    (state.handleChangeSpace as (name: string) => void)('ws-1');
    await flushPromises();

    expect(mocks.spaceStore.updateCurrentSpace).toHaveBeenCalledWith('ws-1');
    expect(mocks.replace).toHaveBeenCalledWith({ name: 'app', params: { space: 'ws-1' } });
  });

  it('环境详情切换空间时应跳到目标空间环境列表且不保留旧环境参数', async () => {
    mocks.route = {
      meta: { spaceRedirect: 'env' },
      name: 'envDetailItem',
      params: { envId: 'env-1', menuName: 'basicInfo', space: 'ws-1' },
      query: { activeTab: 'overview' },
    };
    const wrapper = mount(SpaceSelector, mountOptions);
    const state = (wrapper.vm as unknown as { $: { setupState: Record<string, unknown> } }).$.setupState;

    (state.handleChangeSpace as (name: string) => void)('ws-2');

    expect(mocks.replace).toHaveBeenCalledWith({ name: 'env', params: { space: 'ws-2' } });
  });

  it('未声明落点的页面切换空间时保留当前页与 query', async () => {
    mocks.route = {
      meta: {},
      name: 'component',
      params: { menuName: 'list', space: 'ws-1' },
      query: { activeTab: 'overview' },
    };
    const wrapper = mount(SpaceSelector, mountOptions);
    const state = (wrapper.vm as unknown as { $: { setupState: Record<string, unknown> } }).$.setupState;

    (state.handleChangeSpace as (name: string) => void)('ws-2');

    expect(mocks.replace).toHaveBeenCalledWith({
      name: 'component',
      params: { space: 'ws-2' },
      query: { activeTab: 'overview' },
    });
  });

  it('端口池页切换空间时回到目标空间环境列表且不携带旧环境参数', async () => {
    mocks.route = {
      meta: { spaceRedirect: 'env' },
      name: 'clusterPortPool',
      params: { envId: 'env-1', space: 'ws-1' },
      query: { cluster: 'bcs-1' },
    };
    const wrapper = mount(SpaceSelector, mountOptions);
    const state = (wrapper.vm as unknown as { $: { setupState: Record<string, unknown> } }).$.setupState;

    (state.handleChangeSpace as (name: string) => void)('ws-2');

    expect(mocks.replace).toHaveBeenCalledWith({ name: 'env', params: { space: 'ws-2' } });
  });

  it('集群健康诊断页切换空间时回到目标空间环境列表且不携带旧环境参数', async () => {
    mocks.route = {
      meta: { spaceRedirect: 'env' },
      name: 'clusterHealthDiagnosis',
      params: { envId: 'env-1', space: 'ws-1' },
      query: { env: 'bkms-test-new' },
    };
    const wrapper = mount(SpaceSelector, mountOptions);
    const state = (wrapper.vm as unknown as { $: { setupState: Record<string, unknown> } }).$.setupState;

    (state.handleChangeSpace as (name: string) => void)('ws-2');

    expect(mocks.replace).toHaveBeenCalledWith({ name: 'env', params: { space: 'ws-2' } });
  });

  it('应用详情切换空间时回到目标空间应用列表', async () => {
    mocks.route = {
      meta: { spaceRedirect: 'app' },
      name: 'detail',
      params: { appName: 'app-1', space: 'ws-1' },
      query: { tab: 'deploy' },
    };
    const wrapper = mount(SpaceSelector, mountOptions);
    const state = (wrapper.vm as unknown as { $: { setupState: Record<string, unknown> } }).$.setupState;

    (state.handleChangeSpace as (name: string) => void)('ws-2');

    expect(mocks.replace).toHaveBeenCalledWith({ name: 'app', params: { space: 'ws-2' } });
  });

  it('快速连续切换空间时最终落点与目标空间一致', async () => {
    const wrapper = mount(SpaceSelector, mountOptions);
    const state = (wrapper.vm as unknown as { $: { setupState: Record<string, unknown> } }).$.setupState;
    const change = state.handleChangeSpace as (name: string) => void;

    change('ws-2');
    change('ws-3');

    expect(mocks.replace).toHaveBeenLastCalledWith({ name: 'app', params: { space: 'ws-3' } });
    expect(mocks.spaceStore.updateCurrentSpace).toHaveBeenLastCalledWith('ws-3');
  });

  it('无落点且无 space 参数的页面切换空间时回退到目标空间应用列表', async () => {
    mocks.route = { meta: {}, name: '403', params: {}, query: {} };
    const wrapper = mount(SpaceSelector, mountOptions);
    const state = (wrapper.vm as unknown as { $: { setupState: Record<string, unknown> } }).$.setupState;

    (state.handleChangeSpace as (name: string) => void)('ws-2');

    expect(mocks.replace).toHaveBeenCalledWith({ name: 'app', params: { space: 'ws-2' } });
  });
});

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
 * 场景级测试：无权限页（403）的返回入口。
 *
 * 覆盖：环境无权限且带原空间 → 返回环境列表；环境无权限但无原空间 → 返回首页；
 * 空间无权限 → 保留申请入口并提供返回首页 → V = 3。
 */
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useForbiddenRedirect } from '~/composables/use-forbidden-redirect';
import Forbidden from '~/pages/app/403.vue';

import { i18nGlobalMocks } from '../helpers/mock-i18n';

const mocks = vi.hoisted(() => {
  const route: {
    params: Record<string, string>;
    query: Record<string, string>;
  } = { params: {}, query: {} };
  return {
    route,
    replace: vi.fn(),
    push: vi.fn(),
    getWorkspace: vi.fn(),
    spaceStore: {
      updateCurrentSpace: vi.fn(),
      spaceState: { Ready: 'Ready' },
    },
  };
});

vi.mock('vue-i18n', async () => (await import('../helpers/mock-i18n')).i18nMockFactory());
vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
}));
vi.mock('~/api/modules/v1/workspace', () => ({
  WorkspaceService: { getWorkspace: mocks.getWorkspace },
}));
vi.mock('~/stores/space', () => ({ useSpaceStore: () => mocks.spaceStore }));
vi.mock('bkui-vue', () => ({
  Button: {
    props: { disabled: Boolean, theme: String },
    template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
  },
  Message: vi.fn(),
}));

const mountOptions = {
  global: {
    directives: { bkloading: {}, 'bk-tooltips': {} },
    mocks: i18nGlobalMocks,
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.route = { params: {}, query: {} };
});

describe('无权限页返回入口', () => {
  it('环境无权限且能确定原空间时，保留原空间并提供返回环境列表', async () => {
    mocks.route = { params: {}, query: { space: 'ws-1', type: 'env' } };
    const wrapper = mount(Forbidden, mountOptions);
    await flushPromises();

    expect(mocks.spaceStore.updateCurrentSpace).toHaveBeenCalledWith('ws-1');
    const buttons = wrapper.findAll('button');
    expect(buttons.map(button => button.text())).toEqual(['返回环境列表']);

    await buttons[0].trigger('click');
    expect(mocks.replace).toHaveBeenCalledWith({ name: 'env', params: { space: 'ws-1' } });
  });

  it('环境无权限但无法确定原空间时，提供返回首页', async () => {
    mocks.route = { params: {}, query: { type: 'env' } };
    const wrapper = mount(Forbidden, mountOptions);
    await flushPromises();

    expect(mocks.spaceStore.updateCurrentSpace).not.toHaveBeenCalled();
    const buttons = wrapper.findAll('button');
    expect(buttons.map(button => button.text())).toEqual(['返回首页']);

    await buttons[0].trigger('click');
    expect(mocks.spaceStore.updateCurrentSpace).toHaveBeenCalledWith('');
    expect(mocks.replace).toHaveBeenCalledWith({ name: 'home' });
  });

  it('空间无权限时保留申请入口并提供返回首页', async () => {
    mocks.route = { params: {}, query: { redirect: '/ws-9/app', workspaceID: 'ws-9' } };
    mocks.getWorkspace.mockRejectedValue({ status: 403, error: { details: [] } });
    const wrapper = mount(Forbidden, mountOptions);
    await flushPromises();

    const texts = wrapper.findAll('button').map(button => button.text());
    expect(texts).toContain('申请成为管理员');
    expect(texts).toContain('申请成为开发者');
    expect(texts).toContain('返回首页');
  });

  it('跳转 403 时携带当前路由的 space', () => {
    mocks.route = { params: { space: 'ws-1' }, query: {} };
    const { redirectTo403 } = useForbiddenRedirect();

    redirectTo403('env');

    expect(mocks.replace).toHaveBeenCalledWith({
      name: '403',
      query: { space: 'ws-1', type: 'env' },
    });
  });
});

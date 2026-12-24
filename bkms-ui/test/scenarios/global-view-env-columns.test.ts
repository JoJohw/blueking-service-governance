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
 * 场景级测试：应用管理全局视图仅展示有查看权限的标准环境列。
 *
 * 覆盖：按查看权限查询并生成列 → 仅显示有部署环境不越权 → 无可见环境不生成列 →
 * 请求失败展示错误态且可重试、不回退全量 → 切换空间丢弃过期响应 → V = 5。
 */
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import GlobalView from '~/pages/application/global-view.vue';

import { i18nGlobalMocks } from '../helpers/mock-i18n';
import { installVxeShims } from '../helpers/mock-table';

const mocks = vi.hoisted(() => ({
  listEnvs: vi.fn(),
}));

vi.mock('vue-i18n', async () => (await import('../helpers/mock-i18n')).i18nMockFactory());
vi.mock('~/api/modules/v1', () => ({
  EnvService: { listEnvs: mocks.listEnvs },
}));
vi.mock('~/stores/space', () => ({ useSpaceStore: () => ({ currentSpace: 'ws-1' }) }));
vi.mock('~/stores/app-detail', () => ({ useAppDetail: () => ({ setNavigationApp: vi.fn() }) }));
vi.mock('~/stores/deploy-env', () => ({ useDeployEnvStore: () => ({ updateCurrentEnv: vi.fn() }) }));
vi.mock('~/composables/use-deploy-status', () => ({
  useDeployStatusMap: () => ({ getDeployStatusInfo: () => ({ icon: 'normal', text: '已部署' }) }),
}));
vi.mock('@blueking/table', async () => {
  const { defineComponent: define } = await import('vue');
  return {
    Table: define({
      name: 'Table',
      props: { columns: { default: () => [], type: Array }, data: { default: () => [], type: Array } },
      template: `<div data-testid="global-view-table">
        <template v-if="data.length">
          <template v-for="column in columns" :key="column.field || column.label">
            <span v-if="column.children" data-testid="env-group">{{ column.label }}</span>
            <span v-for="child in column.children || []" :key="child.field" data-testid="env-column">{{ child.label }}</span>
          </template>
        </template>
        <slot v-else name="empty" />
      </div>`,
    }),
  };
});
vi.mock('~/components/table-exception.vue', async () => {
  const { defineComponent: define } = await import('vue');
  return {
    default: define({
      name: 'TableException',
      props: { type: { default: 'empty', type: String } },
      emits: ['clear', 'refresh'],
      template: `<button data-testid="table-exception" :data-type="type" @click="$emit('refresh')">{{ type }}</button>`,
    }),
  };
});

beforeAll(() => {
  installVxeShims();
});

const env = (name: string, type: string, displayName: string) => ({
  displayName,
  id: `id-${name}`,
  kind: 'standard',
  name,
  type,
});

const app = {
  createdAt: '2026-09-01T10:00:00Z',
  creator: 'tester',
  deployedEnvs: [{ deployStatus: 'deployed', imageTag: 'v1', name: 'test' }],
  id: 'app-1',
  language: 'go',
  lastOperatedAt: '2026-09-01T10:00:00Z',
  lastOperator: 'op-user',
  name: 'app-a',
  type: 'default',
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });
  return { promise, resolve };
}

function mountOptions(space = 'ws-1') {
  return {
    props: { apps: [app], space },
    global: {
      mocks: i18nGlobalMocks,
      plugins: [createPinia()],
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listEnvs.mockResolvedValue([env('test', 'test', '测试环境'), env('dev', 'development', '开发环境')]);
});

describe('全局视图：标准环境列权限过滤', () => {
  it('应按查看权限查询环境，并只生成可见环境列和分组', async () => {
    const wrapper = mount(GlobalView, mountOptions());
    await flushPromises();

    expect(mocks.listEnvs).toHaveBeenCalledWith({ perm: 'view', workspaceID: 'ws-1' }, { validateCode: false });
    expect(wrapper.findAll('[data-testid="env-column"]').map(item => item.text())).toEqual(['开发环境', '测试环境']);
    expect(wrapper.findAll('[data-testid="env-group"]').map(item => item.text())).toEqual(['开发（1）', '测试（1）']);
  });

  it('仅显示有部署环境勾选后只隐藏可见范围内的未部署列，取消后恢复', async () => {
    const wrapper = mount(GlobalView, mountOptions());
    await flushPromises();
    const state = (wrapper.vm as unknown as { $: { setupState: Record<string, unknown> } }).$.setupState;

    expect(wrapper.findAll('[data-testid="env-column"]').map(item => item.text())).toEqual(['开发环境', '测试环境']);

    (state as { onlyDeployedEnvs: boolean }).onlyDeployedEnvs = true;
    await flushPromises();
    expect(wrapper.findAll('[data-testid="env-column"]').map(item => item.text())).toEqual(['测试环境']);

    (state as { onlyDeployedEnvs: boolean }).onlyDeployedEnvs = false;
    await flushPromises();
    expect(wrapper.findAll('[data-testid="env-column"]').map(item => item.text())).toEqual(['开发环境', '测试环境']);
  });

  it('没有可见标准环境时不生成任何环境列和分组', async () => {
    mocks.listEnvs.mockResolvedValue([]);
    const wrapper = mount(GlobalView, mountOptions());
    await flushPromises();

    expect(wrapper.findAll('[data-testid="env-column"]')).toHaveLength(0);
    expect(wrapper.findAll('[data-testid="env-group"]')).toHaveLength(0);
  });

  it('请求失败时展示错误态并支持重试，不渲染全量环境列', async () => {
    mocks.listEnvs
      .mockRejectedValueOnce(new Error('env list failed'))
      .mockResolvedValueOnce([env('test', 'test', '测试环境')]);
    const wrapper = mount(GlobalView, mountOptions());
    await flushPromises();

    const errorState = wrapper.get('[data-testid="table-exception"]');
    expect(errorState.attributes('data-type')).toBe('error');
    expect(wrapper.findAll('[data-testid="env-column"]')).toHaveLength(0);

    await errorState.trigger('click');
    await flushPromises();

    expect(mocks.listEnvs).toHaveBeenCalledTimes(2);
    expect(mocks.listEnvs).toHaveBeenLastCalledWith({ perm: 'view', workspaceID: 'ws-1' }, { validateCode: false });
    expect(wrapper.findAll('[data-testid="env-column"]').map(item => item.text())).toEqual(['测试环境']);
    expect(wrapper.find('[data-testid="table-exception"]').exists()).toBe(false);
  });

  it('切换空间时丢弃旧空间的过期响应，只保留新空间环境列', async () => {
    const first = deferred<ReturnType<typeof env>[]>();
    const second = deferred<ReturnType<typeof env>[]>();
    mocks.listEnvs.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const wrapper = mount(GlobalView, mountOptions('ws-1'));
    await flushPromises();

    await wrapper.setProps({ space: 'ws-2' });

    second.resolve([env('new-env', 'test', '新空间测试环境')]);
    await flushPromises();
    first.resolve([env('old-env', 'test', '旧空间测试环境')]);
    await flushPromises();

    expect(wrapper.findAll('[data-testid="env-column"]').map(item => item.text())).toEqual(['新空间测试环境']);
  });
});

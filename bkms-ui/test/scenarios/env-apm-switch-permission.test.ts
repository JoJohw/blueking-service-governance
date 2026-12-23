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
 * 场景级测试：环境观测页「切换 APM 实例」按 env.edit 权限禁用与拦截。
 *
 * 覆盖：无 env.edit 时按钮禁用并提示、不打开弹窗、不提交绑定/创建请求 → 有 env.edit 时可用 → V = 2。
 */
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ApmInstance from '~/pages/env/apm-instance.vue';

import { i18nGlobalMocks } from '../helpers/mock-i18n';

const mocks = vi.hoisted(() => ({
  envPermission: {
    allowed: true,
    loading: false,
    message: '',
  },
  listApms: vi.fn(),
  bindApmToEnv: vi.fn(),
  createEnvApm: vi.fn(),
}));

vi.mock('vue-i18n', async () => (await import('../helpers/mock-i18n')).i18nMockFactory());
vi.mock('~/api/modules/v1', () => ({
  BkintegrationsBkmonitorService: {
    bindApmToEnv: mocks.bindApmToEnv,
    createEnvApm: mocks.createEnvApm,
    listApms: mocks.listApms,
  },
}));
vi.mock('~/stores/space', () => ({ useSpaceStore: () => ({ currentSpace: 'ws-1' }) }));
vi.mock('~/composables/use-env-manager', () => ({
  envTypeMap: { test: { name: '测试' } },
  envTypeTagClassMap: { test: 'env-tag-test' },
}));
vi.mock('~/composables/use-space-role-permission', () => ({
  useSpaceRolePermission: () => ({
    getEnvPermission: () => mocks.envPermission,
  }),
}));

function applyTooltip(el: HTMLElement, binding: { value: unknown }) {
  const content = typeof binding.value === 'string' ? binding.value : (binding.value as { content?: string })?.content;
  if (content) el.setAttribute('data-tooltip', content);
  else el.removeAttribute('data-tooltip');
}

const tooltipDirective = {
  mounted(el: HTMLElement, binding: { value: unknown }) {
    applyTooltip(el, binding);
  },
  updated(el: HTMLElement, binding: { value: unknown }) {
    applyTooltip(el, binding);
  },
};

const baseProps = {
  props: {
    currentApm: { apmID: '1', name: 'apm-test', token: 'token' },
    data: { id: 'env-1', name: 'test-env', displayName: '测试环境', type: 'test' },
  },
  global: {
    directives: { 'bk-tooltips': tooltipDirective },
    mocks: i18nGlobalMocks,
    stubs: { Dialog: true },
  },
};

function switchButton(wrapper: ReturnType<typeof mount>) {
  return wrapper.findAll('button').find(button => button.text().trim() === '切换 APM 实例');
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.envPermission = { allowed: true, loading: false, message: '' };
  mocks.listApms.mockResolvedValue({ results: [] });
});

describe('环境观测：切换 APM 实例权限控制', () => {
  it('无 env.edit 权限时按钮应禁用并展示提示，不打开弹窗也不发起绑定请求', async () => {
    mocks.envPermission = {
      allowed: false,
      loading: false,
      message: '暂无 测试环境 环境的编辑权限，请联系空间管理员申请。',
    };
    const wrapper = mount(ApmInstance, baseProps);
    await flushPromises();
    const state = (wrapper.vm as unknown as { $: { setupState: Record<string, unknown> } }).$.setupState;

    const button = switchButton(wrapper);
    expect((button?.element as HTMLButtonElement).disabled).toBe(true);
    expect(button?.attributes('data-tooltip')).toBe('暂无 测试环境 环境的编辑权限，请联系空间管理员申请。');

    (state.handleOpenSwitchApm as () => void)();
    expect(state.switchApmDialogVisible).toBe(false);
    await (state.handleConfirmSwitchApm as () => Promise<void>)();
    expect(mocks.bindApmToEnv).not.toHaveBeenCalled();
    expect(mocks.createEnvApm).not.toHaveBeenCalled();
  });

  it('有 env.edit 权限时切换 APM 实例按钮可用并能打开弹窗', async () => {
    const wrapper = mount(ApmInstance, baseProps);
    await flushPromises();
    const state = (wrapper.vm as unknown as { $: { setupState: Record<string, unknown> } }).$.setupState;

    const button = switchButton(wrapper);
    expect((button?.element as HTMLButtonElement).disabled).toBe(false);
    expect(button?.attributes('data-tooltip')).toBeUndefined();

    (state.handleOpenSwitchApm as () => void)();
    expect(state.switchApmDialogVisible).toBe(true);
    await flushPromises();
    expect(mocks.listApms).toHaveBeenCalled();
  });
});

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
 * 场景级测试：公共环境变量写入操作按 space.edit 权限禁用与拦截。
 *
 * 覆盖：无 space.edit 时新增/导入/导出及行操作按钮禁用并展示提示，处理函数同步拦截 →
 * 有 space.edit 时操作按钮可用 → V = 2。
 */
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PublicEnvVarsSideslider from '~/pages/env/public-env-vars/public-env-vars-sideslider.vue';

import { i18nGlobalMocks } from '../helpers/mock-i18n';

const mocks = vi.hoisted(() => ({
  spacePermission: {
    allowed: true,
    loading: false,
    message: '',
  },
  listPublicVars: vi.fn(),
}));

vi.mock('vue-i18n', async () => (await import('../helpers/mock-i18n')).i18nMockFactory());
vi.mock('~/api/modules/v1', () => ({
  EnvvarsService: {
    listPublicScopedEnvVars: mocks.listPublicVars,
  },
}));
vi.mock('~/composables/use-space-role-permission', () => ({
  useSpaceRolePermission: () => ({
    getSpacePermission: () => mocks.spacePermission,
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

const mountOptions = {
  props: { space: 'ws-1', visible: true },
  global: {
    directives: { 'bk-tooltips': tooltipDirective, bkloading: {} },
    mocks: i18nGlobalMocks,
    stubs: {
      CustomFilter: true,
      DeleteEnvVarDialog: true,
      EnvVarFormDialog: true,
      EnvVarsImportSideslider: true,
      HoverCopy: true,
      SearchSelect: true,
      Sideslider: { props: ['isShow'], template: '<div><slot /></div>' },
      Table: true,
      TableColumn: true,
    },
  },
};

function buttonByText(wrapper: ReturnType<typeof mount>, text: string) {
  return wrapper.findAll('button').find(button => button.text().trim() === text);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.spacePermission = { allowed: true, loading: false, message: '' };
  mocks.listPublicVars.mockResolvedValue([]);
});

describe('公共环境变量：空间编辑权限控制', () => {
  it('无 space.edit 权限时写入操作按钮应禁用并展示提示，处理函数不打开弹层', async () => {
    mocks.spacePermission = {
      allowed: false,
      loading: false,
      message: '你暂无编辑空间的权限，请联系空间管理员申请。',
    };
    const wrapper = mount(PublicEnvVarsSideslider, mountOptions);
    await flushPromises();
    const state = (wrapper.vm as unknown as { $: { setupState: Record<string, unknown> } }).$.setupState;

    ['新增环境变量', '导入', '导出'].forEach(text => {
      const button = buttonByText(wrapper, text);
      expect((button?.element as HTMLButtonElement).disabled).toBe(true);
      expect(button?.attributes('data-tooltip')).toBe('你暂无编辑空间的权限，请联系空间管理员申请。');
    });

    await buttonByText(wrapper, '新增环境变量')!.trigger('click');
    await buttonByText(wrapper, '导入')!.trigger('click');
    await flushPromises();
    expect(state.isShowFormDialog).toBe(false);
    expect(state.showImportSlider).toBe(false);
  });

  it('有 space.edit 权限时公共环境变量写入操作按钮可用', async () => {
    const wrapper = mount(PublicEnvVarsSideslider, mountOptions);
    await flushPromises();
    const state = (wrapper.vm as unknown as { $: { setupState: Record<string, unknown> } }).$.setupState;

    ['新增环境变量', '导入', '导出'].forEach(text => {
      const button = buttonByText(wrapper, text);
      expect((button?.element as HTMLButtonElement).disabled).toBe(false);
      expect(button?.attributes('data-tooltip')).toBeUndefined();
    });

    (state.handleCreate as () => void)();
    expect(state.isShowFormDialog).toBe(true);
  });
});

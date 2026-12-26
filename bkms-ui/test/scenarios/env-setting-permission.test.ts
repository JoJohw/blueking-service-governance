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
 * 场景级测试：环境详情「环境配置」页的环境变量操作权限控制。
 *
 * 覆盖：标准环境无 env.edit 时操作按钮禁用并展示提示 / 有 env.edit 时可用 /
 * 特性环境按传入的「编辑应用」权限控制，不受 env.edit 影响 → V = 4。
 */
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Setting from '~/pages/env/setting.vue';

import { i18nGlobalMocks } from '../helpers/mock-i18n';

const mocks = vi.hoisted(() => ({
  envPermission: {
    allowed: true,
    loading: false,
    message: '',
  },
  listVars: vi.fn(),
}));

vi.mock('vue-i18n', async () => (await import('../helpers/mock-i18n')).i18nMockFactory());
vi.mock('vue-router', async () => {
  const { createRouterMock } = await import('../helpers/mock-router');
  return createRouterMock({ route: { path: '/ws-1/env/env-1/setting', params: { envId: 'env-1', space: 'ws-1' } } });
});
vi.mock('~/api/modules/v1', () => ({
  EnvvarsService: {
    listDetailedEnvScopedEnvVars: mocks.listVars,
  },
}));
vi.mock('~/stores/env-detail', async () => {
  const { reactive } = await import('vue');
  const store = reactive({
    currentEnv: { displayName: '环境一', id: 'env-1', name: 'env-1', type: 'test' },
  });
  return { useEnvDetailStore: () => store };
});
vi.mock('~/composables/use-space-role-permission', () => ({
  useSpaceRolePermission: () => ({
    getEnvPermission: () => mocks.envPermission,
  }),
}));
vi.mock('~/components/editable-variable-table/index.vue', () => ({
  default: {
    name: 'EditableVariableTableStub',
    props: ['actionPermission', 'list'],
    template: `<div>
      <button :disabled="actionPermission && !actionPermission.allowed">编辑</button>
      <button :disabled="actionPermission && !actionPermission.allowed">删除</button>
    </div>`,
  },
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
  global: {
    directives: { 'bk-tooltips': tooltipDirective, bkloading: {} },
    mocks: i18nGlobalMocks,
    stubs: {
      EnvBgVarsSideslider: true,
      EnvVarsImportSideslider: true,
      PublicEnvVarsSideslider: true,
    },
  },
};

function buttonByText(wrapper: ReturnType<typeof mount>, text: string) {
  return wrapper.findAll('button').find(button => button.text().trim() === text) as
    ReturnType<ReturnType<typeof mount>['find']> | undefined;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.envPermission = { allowed: true, loading: false, message: '' };
  mocks.listVars.mockResolvedValue([]);
});

describe('环境配置：环境变量权限控制', () => {
  it('标准环境无 env.edit 权限时，变量新增、导入与行操作按钮应禁用并展示提示', async () => {
    mocks.envPermission = {
      allowed: false,
      loading: false,
      message: '暂无 环境一 环境的编辑权限，请联系空间管理员申请。',
    };
    const wrapper = mount(Setting, baseProps);
    await flushPromises();

    const addButton = buttonByText(wrapper, '自定义变量');
    const importButton = buttonByText(wrapper, '导入');
    const exportButton = buttonByText(wrapper, '导出');
    expect((addButton?.element as HTMLButtonElement).disabled).toBe(true);
    expect((importButton?.element as HTMLButtonElement).disabled).toBe(true);
    expect((exportButton?.element as HTMLButtonElement).disabled).toBe(true);
    expect(addButton?.attributes('data-tooltip')).toBe('暂无 环境一 环境的编辑权限，请联系空间管理员申请。');
    expect(exportButton?.attributes('data-tooltip')).toBe('暂无 环境一 环境的编辑权限，请联系空间管理员申请。');
    expect((buttonByText(wrapper, '编辑')?.element as HTMLButtonElement).disabled).toBe(true);
    expect((buttonByText(wrapper, '删除')?.element as HTMLButtonElement).disabled).toBe(true);
  });

  it('标准环境有 env.edit 权限时，变量操作按钮应可用且不展示权限提示', async () => {
    const wrapper = mount(Setting, baseProps);
    await flushPromises();

    const addButton = buttonByText(wrapper, '自定义变量');
    const importButton = buttonByText(wrapper, '导入');
    const exportButton = buttonByText(wrapper, '导出');
    expect((addButton?.element as HTMLButtonElement).disabled).toBe(false);
    expect((importButton?.element as HTMLButtonElement).disabled).toBe(false);
    expect((exportButton?.element as HTMLButtonElement).disabled).toBe(false);
    expect(addButton?.attributes('data-tooltip')).toBeUndefined();
    expect(exportButton?.attributes('data-tooltip')).toBeUndefined();
    expect((buttonByText(wrapper, '编辑')?.element as HTMLButtonElement).disabled).toBe(false);
    expect((buttonByText(wrapper, '删除')?.element as HTMLButtonElement).disabled).toBe(false);
  });

  const featureTarget = {
    displayName: '特性环境',
    id: 'env-feature',
    name: 'feature-1',
    type: 'production',
    workspaceId: 'ws-1',
  };

  it('特性环境无「编辑应用」权限时，变量操作按钮应禁用并展示应用权限提示', async () => {
    const wrapper = mount(Setting, {
      ...baseProps,
      props: {
        editPermission: {
          allowed: false,
          loading: false,
          message: '你暂无编辑应用的权限，请联系空间管理员申请。',
        },
        hidePublicEnvVars: true,
        target: featureTarget,
      },
    });
    await flushPromises();

    const addButton = buttonByText(wrapper, '自定义变量');
    const importButton = buttonByText(wrapper, '导入');
    const exportButton = buttonByText(wrapper, '导出');
    expect((addButton?.element as HTMLButtonElement).disabled).toBe(true);
    expect((importButton?.element as HTMLButtonElement).disabled).toBe(true);
    expect((exportButton?.element as HTMLButtonElement).disabled).toBe(true);
    expect(addButton?.attributes('data-tooltip')).toBe('你暂无编辑应用的权限，请联系空间管理员申请。');
    expect((buttonByText(wrapper, '编辑')?.element as HTMLButtonElement).disabled).toBe(true);
    expect((buttonByText(wrapper, '删除')?.element as HTMLButtonElement).disabled).toBe(true);
  });

  it('特性环境有「编辑应用」权限时，变量操作按钮可用', async () => {
    const wrapper = mount(Setting, {
      ...baseProps,
      props: {
        editPermission: { allowed: true, loading: false, message: '' },
        hidePublicEnvVars: true,
        target: featureTarget,
      },
    });
    await flushPromises();

    expect((buttonByText(wrapper, '自定义变量')?.element as HTMLButtonElement).disabled).toBe(false);
    expect((buttonByText(wrapper, '导入')?.element as HTMLButtonElement).disabled).toBe(false);
    expect((buttonByText(wrapper, '编辑')?.element as HTMLButtonElement).disabled).toBe(false);
    expect((buttonByText(wrapper, '删除')?.element as HTMLButtonElement).disabled).toBe(false);
  });
});

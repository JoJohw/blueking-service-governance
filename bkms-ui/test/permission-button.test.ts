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

import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import PermissionButton from '~/components/permission-button.vue';

interface PermissionState {
  allowed: boolean;
  loading: boolean;
  message: string;
}

function createTooltipsDirective() {
  const calls: { content: string; disabled: boolean }[] = [];
  const directive = {
    mounted(el: HTMLElement, binding: { value: { content: string; disabled: boolean } }) {
      calls.push(binding.value);
      el.setAttribute('data-tooltip', binding.value.content);
      el.setAttribute('data-tooltip-disabled', String(binding.value.disabled));
    },
    updated(el: HTMLElement, binding: { value: { content: string; disabled: boolean } }) {
      calls.push(binding.value);
      el.setAttribute('data-tooltip', binding.value.content);
      el.setAttribute('data-tooltip-disabled', String(binding.value.disabled));
    },
  };
  return { calls, directive };
}

function makePermission(partial: Partial<PermissionState> = {}): PermissionState {
  return {
    allowed: true,
    loading: false,
    message: '',
    ...partial,
  };
}

const popoverStub = {
  name: 'Popover',
  template: '<div class="permission-retry-popover"><slot /><slot name="content" /></div>',
};
const i18nTStub = {
  name: 'I18nT',
  template: '<span class="i18n-t-stub"><slot name="action" /></span>',
};

function renderButton(props: Record<string, unknown> = {}, slot = '部署') {
  const tooltip = createTooltipsDirective();
  const wrapper = mount(PermissionButton, {
    props,
    slots: { default: slot },
    global: {
      directives: { 'bk-tooltips': tooltip.directive },
    },
  });
  return { tooltip, wrapper };
}

function tooltipOf(wrapper: ReturnType<typeof renderButton>['wrapper']) {
  const button = wrapper.find('button');
  return {
    content: button.attributes('data-tooltip'),
    disabled: button.attributes('data-tooltip-disabled') === 'true',
  };
}

describe('PermissionButton', () => {
  it('enables the button and emits click when permission allowed and no page restriction', async () => {
    const { wrapper } = renderButton({ permission: makePermission() });
    const button = wrapper.find('button');

    expect(button.attributes('disabled')).toBeUndefined();
    expect(button.classes()).toContain('bk-button');
    expect(button.text()).toBe('部署');
    expect(tooltipOf(wrapper)).toEqual({ content: '', disabled: true });

    await button.trigger('click');
    expect(wrapper.emitted('click')).toHaveLength(1);
  });

  it('disables the button, shows permission tooltip and blocks click when permission disabled', async () => {
    const { wrapper } = renderButton({
      permission: makePermission({ allowed: false, message: '暂无部署权限' }),
    });
    const button = wrapper.find('button');

    expect(button.attributes('disabled')).toBeDefined();
    expect(tooltipOf(wrapper)).toEqual({ content: '暂无部署权限', disabled: false });

    await button.trigger('click');
    expect(wrapper.emitted('click')).toBeUndefined();
  });

  it('updates fallback tooltip when permission changes', async () => {
    const { wrapper } = renderButton({
      permission: makePermission({ allowed: false, message: '暂无部署权限' }),
    });
    expect(tooltipOf(wrapper)).toEqual({ content: '暂无部署权限', disabled: false });

    await wrapper.setProps({ permission: makePermission({ allowed: false, message: '空间角色已变更' }) });
    expect(tooltipOf(wrapper)).toEqual({ content: '空间角色已变更', disabled: false });
  });

  it('does not show permission tooltip when disabled only by page condition and permission allowed', () => {
    const { wrapper } = renderButton({
      disabled: true,
      permission: makePermission({ allowed: true, message: '暂无部署权限' }),
    });

    expect(wrapper.find('button').attributes('disabled')).toBeDefined();
    expect(tooltipOf(wrapper)).toEqual({ content: '', disabled: true });
  });

  it('shows loading and blocks click when page loading or permission loading is true', async () => {
    const pageLoading = renderButton({ loading: true, permission: makePermission() });
    expect(pageLoading.wrapper.find('.bk-button-loading').exists()).toBe(true);
    await pageLoading.wrapper.find('button').trigger('click');
    expect(pageLoading.wrapper.emitted('click')).toBeUndefined();

    const permissionLoading = renderButton({
      permission: makePermission({ allowed: true, loading: true }),
    });
    expect(permissionLoading.wrapper.find('.bk-button-loading').exists()).toBe(true);
    expect(permissionLoading.wrapper.find('button').attributes('disabled')).toBeUndefined();
    await permissionLoading.wrapper.find('button').trigger('click');
    expect(permissionLoading.wrapper.emitted('click')).toBeUndefined();
  });

  it('ignores permission disabled, loading and tooltip when permission is omitted', async () => {
    const { wrapper } = renderButton({});
    const button = wrapper.find('button');

    expect(button.attributes('disabled')).toBeUndefined();
    expect(wrapper.find('.bk-button-loading').exists()).toBe(false);
    expect(tooltipOf(wrapper)).toEqual({ content: '', disabled: true });
    await button.trigger('click');
    expect(wrapper.emitted('click')).toHaveLength(1);
  });

  it('ignores permission when ignorePermission is true', async () => {
    const { wrapper } = renderButton({
      ignorePermission: true,
      permission: makePermission({ allowed: false, loading: true, message: '暂无部署权限' }),
    });
    const button = wrapper.find('button');

    expect(button.attributes('disabled')).toBeUndefined();
    expect(wrapper.find('.bk-button-loading').exists()).toBe(false);
    expect(tooltipOf(wrapper)).toEqual({ content: '', disabled: true });
    await button.trigger('click');
    expect(wrapper.emitted('click')).toHaveLength(1);
  });

  it('passes through attrs to the inner Button', () => {
    const { wrapper } = renderButton({
      class: 'mr-[10px]',
      permission: makePermission(),
      text: true,
      theme: 'primary',
    });
    const button = wrapper.find('button');

    expect(button.classes()).toContain('mr-[10px]');
    expect(button.classes()).toContain('is-text');
  });

  it('权限拒绝时权限提示优先于业务提示，有权限时使用业务提示', async () => {
    const { wrapper } = renderButton({
      bkTooltips: { content: '当前正在部署中', disabled: false },
      permission: makePermission({ allowed: false, message: '暂无部署权限' }),
    });

    expect(tooltipOf(wrapper)).toEqual({ content: '暂无部署权限', disabled: false });

    await wrapper.setProps({
      permission: makePermission(),
    });

    expect(tooltipOf(wrapper)).toEqual({ content: '当前正在部署中', disabled: false });
  });

  it('falls back to permission tooltip when business tooltip is hidden', () => {
    const { wrapper } = renderButton({
      bkTooltips: { content: '当前正在部署中', disabled: true },
      permission: makePermission({ allowed: false, message: '暂无部署权限' }),
    });

    expect(tooltipOf(wrapper)).toEqual({ content: '暂无部署权限', disabled: false });
  });

  it('加载失败且带重试回调时，在浮层中提供重试入口', async () => {
    const retry = vi.fn();
    const tooltip = createTooltipsDirective();
    const wrapper = mount(PermissionButton, {
      props: {
        permission: {
          allowed: false,
          loading: false,
          message: '权限加载失败，请重试',
          errorSource: 'workspace',
          retry,
        },
      },
      slots: { default: '部署' },
      global: {
        directives: { 'bk-tooltips': tooltip.directive },
        stubs: { Popover: popoverStub, 'i18n-t': i18nTStub },
        mocks: { $t: (key: string) => key },
      },
    });

    expect(wrapper.find('.permission-retry-popover').exists()).toBe(true);
    expect(tooltip.calls).toHaveLength(0);

    const retryButton = wrapper.findAll('button').find(button => button.text() === '请重试');
    expect(retryButton).toBeTruthy();
    await retryButton?.trigger('click');
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('无权限拒绝态不渲染重试浮层，仍走 tooltips 提示', () => {
    const { wrapper } = renderButton({ permission: makePermission({ allowed: false, message: '暂无部署权限' }) });

    expect(wrapper.find('.permission-retry-popover').exists()).toBe(false);
    expect(tooltipOf(wrapper)).toEqual({ content: '暂无部署权限', disabled: false });
  });
});

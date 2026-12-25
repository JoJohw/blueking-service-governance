<!--
 - TencentBlueKing is pleased to support the open source community by making
 - 蓝鲸智云 - 服务治理 (BlueKing Service Governance) available.
 - Copyright (C) Tencent. All rights reserved.
 - Licensed under the MIT License (the "License"); you may not use this file except
 - in compliance with the License. You may obtain a copy of the License at
 -
 -  http://opensource.org/licenses/MIT
 -
 - Unless required by applicable law or agreed to in writing, software distributed under
 - the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND,
 - either express or implied. See the License for the specific language governing permissions and
 - limitations under the License.
 -
 - We undertake not to change the open source license (MIT license) applicable
 - to the current version of the project delivered to anyone in the future.
-->

<!--
  设计理念：把权限结果的“展示形态”从业务中解耦出来。
  - 视觉解耦：hook 只算权限结果，页面按需拼装 permission；组件统一收敛
    disabled / loading / tooltip / 点击拦截，不依赖 store/hook。
  - 权限从属：业务条件与权限状态取或，权限只能收紧不能解除业务限制；
    无权限且权限提示存在时优先展示权限提示，否则展示外部业务 tooltip。
  - 空目标忽略：permission 省略或 ignorePermission 为 true 表示尚未选择目标应用/环境，
    hook 对空目标的“无权限”不是真正拒绝，跳过权限状态只保留页面自身禁用逻辑。
-->
<template>
  <component
    :is="is"
    v-bk-tooltips="tooltipConfig"
    v-bind="$attrs"
    :disabled="mergedDisabled"
    :loading="isButton ? mergedLoading : undefined"
    @click="handleClick"
  >
    <slot :disabled="effectiveDisabled" />
  </component>
</template>

<script lang="ts">
  export interface PermissionButtonState {
    /** 权限是否禁用按钮 */
    disabled?: boolean;
    /**
     * 忽略权限校验：没有目标应用/环境时 hook 会判成无权限，不能当成权限拒绝；
     * 例如尚未选择环境、环境名尚为空时，组件跳过权限的 disabled/loading/tooltip，
     * 只保留页面自身条件（如 !curEnv）。
     */
    ignorePermission?: boolean;
    /** 权限是否加载中 */
    loading?: boolean;
    /** 权限兜底提示 */
    tooltip?: string;
  }
</script>

<script lang="ts" setup>
  import { computed } from 'vue';
  import type { Component } from 'vue';

  import { Button } from 'bkui-vue';

  interface BkTooltipsConfig extends Record<string, unknown> {
    content?: string;
    disabled?: boolean;
  }

  interface Props {
    /** 透传给触发元素的 tooltip 配置；无权限提示存在时会被权限提示覆盖 */
    bkTooltips?: BkTooltipsConfig | string;
    /** 仅拦截点击，不驱动原生 disabled 视觉；用于没有原生 disabled 能力的触发器 */
    clickDisabled?: boolean;
    /** 页面自身的业务禁用条件，与权限禁用取或 */
    disabled?: boolean;
    /** 触发元素组件，默认 Button；非 Button（如 Tag）时点击经组件统一拦截 */
    is?: Component | string;
    /** 页面自身 loading，与权限 loading 取或 */
    loading?: boolean;
    /** 按钮权限状态：disabled/loading/tooltip/ignorePermission 由消费者拼装后传入 */
    permission?: PermissionButtonState;
  }

  defineOptions({ inheritAttrs: false });

  const props = withDefaults(defineProps<Props>(), {
    clickDisabled: false,
    disabled: false,
    loading: false,
    is: () => Button,
  });

  const emit = defineEmits<{
    click: [event: MouseEvent];
  }>();

  /** 把权限状态统一收口：无目标或 ignorePermission 时全部视为未启用 */
  const permissionState = computed(() => {
    const active = Boolean(props.permission && !props.permission.ignorePermission);
    const disabled = active && Boolean(props.permission?.disabled);
    return {
      disabled,
      loading: active && Boolean(props.permission?.loading),
      tooltip: disabled ? props.permission?.tooltip || '' : '',
    };
  });
  /** 页面禁用条件与权限禁用取或 */
  const mergedDisabled = computed(() => props.disabled || permissionState.value.disabled);
  const mergedLoading = computed(() => props.loading || permissionState.value.loading);
  /** 业务、权限、loading 合并后的最终禁用态，供插槽和点击拦截使用 */
  const effectiveDisabled = computed(() => mergedDisabled.value || mergedLoading.value);
  /** 额外点击拦截只影响点击，不改变原生禁用视觉 */
  const clickDisabled = computed(() => effectiveDisabled.value || props.clickDisabled);
  const externalTooltip = computed<BkTooltipsConfig | undefined>(() =>
    typeof props.bkTooltips === 'string' ? { content: props.bkTooltips } : props.bkTooltips,
  );
  const tooltipConfig = computed<BkTooltipsConfig>(() => {
    const externalConfig = externalTooltip.value;
    // 无权限原因对用户更关键，覆盖业务提示，避免只看到“暂不可用”类业务原因
    if (permissionState.value.tooltip) {
      return {
        ...externalConfig,
        content: permissionState.value.tooltip,
        disabled: false,
      };
    }
    // 无权限提示时按业务状态展示；外部提示被禁用则不展示任何 tooltip
    if (externalConfig && !externalConfig.disabled) return externalConfig;
    return {
      ...externalConfig,
      content: '',
      disabled: true,
    };
  });

  const isButton = computed(() => props.is === Button);

  function handleClick(event: MouseEvent) {
    /** 防止禁用/加载期间由事件冒泡或异步状态切换绕过原生 disabled 拦截，确保不触发业务动作 */
    if (clickDisabled.value) return;
    emit('click', event);
  }
</script>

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
  设计理念：补齐 bkui DropdownItem 缺失的 disabled 能力。
  - 常规禁用：只接收业务 disabled，不感知权限；禁用时由组件统一处理
    aria-disabled / 禁用样式 / 点击拦截，并阻止冒泡避免关闭下拉。
  - 权限解耦：权限禁用与提示由外层 PermissionButton 合并后透传 disabled，
    本组件不直接依赖 permission 状态。
-->

<template>
  <Dropdown.DropdownItem
    :aria-disabled="disabled ? 'true' : 'false'"
    :class="['dropdown-menu-item', { 'is-disabled': disabled }]"
    @click="handleClick"
  >
    <slot />
  </Dropdown.DropdownItem>
</template>

<script lang="ts" setup>
  import { Dropdown } from 'bkui-vue';

  interface Props {
    /** 是否禁用，bkui DropdownItem 当前版本没有原生 disabled 能力 */
    disabled?: boolean;
  }

  const props = withDefaults(defineProps<Props>(), {
    disabled: false,
  });

  const emit = defineEmits<{
    click: [event: MouseEvent];
  }>();

  function handleClick(event: MouseEvent) {
    if (props.disabled) {
      // 阻止事件冒泡到 Dropdown 内容层，避免点击禁用项时关闭下拉
      event.stopPropagation();
      return;
    }
    emit('click', event);
  }
</script>

<style scoped>
  .dropdown-menu-item.is-disabled {
    color: var(--bkms-text-disabled);
    cursor: not-allowed;
  }

  .dropdown-menu-item.is-disabled:hover {
    background-color: transparent;
  }
</style>

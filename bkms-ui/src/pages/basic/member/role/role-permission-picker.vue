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

<template>
  <div>
    <div class="flex items-center gap-[8px] mb-[16px]">
      <span class="text-[12px] leading-[20px] bkms-text-body">{{ $t('快捷筛选') }}：</span>
      <Button
        :class="[
          'h-[32px] px-[16px] leading-[32px] cursor-pointer bg-bkms-neutral-6 text-[12px]',
          viewChecked
            ? '!bkms-text-brand !bkms-bg-brand-soft border-bkms-brand-4'
            : 'border-transparent hover:bkms-text-body hover:bkms-bg-brand-soft',
        ]"
        :selected="viewChecked"
        @click="handleViewShortcut(!viewChecked)"
      >
        {{ $t('查看权限') }}
      </Button>
      <Button
        :class="[
          'h-[32px] px-[16px] leading-[32px] cursor-pointer bg-bkms-neutral-6 text-[12px]',
          operateChecked
            ? '!bkms-text-brand !bkms-bg-brand-soft border-bkms-brand-4'
            : 'border-transparent hover:bkms-text-body hover:bkms-bg-brand-soft',
        ]"
        :selected="operateChecked"
        @click="handleOperateShortcut(!operateChecked)"
      >
        {{ $t('操作权限') }}
      </Button>
      <span
        v-if="error"
        class="text-[12px] leading-[20px] text-bkms-danger-2"
        >{{ error }}</span
      >
    </div>
    <div class="border bkms-line-default">
      <div
        v-for="group in groups"
        :key="group.resource"
        class="flex items-center border-b bkms-line-default last:border-b-0"
      >
        <div
          class="w-[100px] shrink-0 self-stretch flex items-center px-[16px] py-[8px] bg-bkms-neutral-8 bkms-text-body"
        >
          {{ $t(group.resource) }}
        </div>
        <div class="flex-1 px-[16px] py-[8px]">
          <Checkbox.Group
            class="perm-checks grid items-center gap-x-[16px] gap-y-[8px]"
            :model-value="effectiveValue"
            :style="{ gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))` }"
            @change="(value: (number | string)[]) => handleChange(group.items, value)"
          >
            <Checkbox
              v-for="item in group.items"
              :key="item.key"
              v-bk-tooltips="{
                content: $t('观测数据只能按环境隔离，不能按应用隔离：成员能看到生效范围内环境里所有应用的观测数据。'),
                disabled: item.key !== OBSERVATION_PERMISSION_KEY,
              }"
              :disabled="BASE_PERMISSION_KEYS.includes(item.key)"
              :label="item.key"
            >
              {{ $t(item.operation) }}
            </Checkbox>
          </Checkbox.Group>
        </div>
      </div>
    </div>
    <!-- 新建角色时选择器在 FormItem 里，会继承表单内容区 32px 的行高，提示条要用回组件默认的 18px -->
    <ObservationScopeAlert
      :app-limited="appLimited"
      class="mt-[12px] leading-[18px]"
      :has-observation-permission="modelValue.includes(OBSERVATION_PERMISSION_KEY)"
    />
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue';

  import { Button, Checkbox } from 'bkui-vue';
  import {
    availablePermissions,
    BASE_PERMISSION_KEYS,
    OBSERVATION_PERMISSION_KEY,
    permissionGroups,
  } from '~/common/permissions';
  import { useSpaceRolesStore } from '~/stores/space-roles';

  import ObservationScopeAlert from './observation-scope-alert.vue';

  const props = defineProps<{
    /** 角色指定了应用时，观测数据会越出应用范围 */
    appLimited: boolean;
    error?: string;
    modelValue: string[];
  }>();
  const emits = defineEmits<{
    'update:modelValue': [value: string[]];
  }>();

  const spaceRolesStore = useSpaceRolesStore();
  const effectiveValue = computed(() => [...new Set([...BASE_PERMISSION_KEYS, ...props.modelValue])]);
  const items = computed(() => availablePermissions(spaceRolesStore.permissions));
  const groups = computed(() => permissionGroups(spaceRolesStore.permissions));
  /** 列数取操作最多的那一组，各行同一列才能左对齐 */
  const columnCount = computed(() => Math.max(...groups.value.map(group => group.items.length)));
  const viewKeys = computed(() => items.value.filter(item => item.key.endsWith('.view')).map(item => item.key));
  const operateKeys = computed(() => items.value.filter(item => !item.key.endsWith('.view')).map(item => item.key));

  const viewChecked = computed(() => viewKeys.value.every(key => props.modelValue.includes(key)));
  const operateChecked = computed(() => operateKeys.value.every(key => props.modelValue.includes(key)));

  /** 查看勾上全部查看项，操作勾上其余项；再点一次取消这一组 */
  function applyShortcut(keys: string[], checked: boolean) {
    const optional = keys.filter(key => !BASE_PERMISSION_KEYS.includes(key));
    const keySet = new Set(optional);
    const rest = props.modelValue.filter(key => !keySet.has(key));
    emits('update:modelValue', checked ? [...rest, ...optional] : rest);
  }

  /** 每一行是一个独立的 Checkbox.Group，change 只回传这一行勾选的项，要和其他行合并 */
  function handleChange(rowItems: { key: string }[], value: (number | string)[]) {
    const rowKeys = new Set(rowItems.map(item => item.key));
    const selected = value.map(item => String(item));
    const next = [
      ...props.modelValue.filter(key => !rowKeys.has(key) || BASE_PERMISSION_KEYS.includes(key)),
      ...selected,
    ];
    emits('update:modelValue', [...new Set([...BASE_PERMISSION_KEYS, ...next])]);
  }

  function handleOperateShortcut(checked: boolean) {
    applyShortcut(operateKeys.value, checked);
  }

  function handleViewShortcut(checked: boolean) {
    applyShortcut(viewKeys.value, checked);
  }
</script>

<style lang="postcss" scoped>
  .perm-checks :deep(.bk-checkbox) {
    justify-self: start;
    margin-left: 0;
  }

  .perm-checks :deep(.bk-checkbox-label) {
    font-size: 12px;
    line-height: 20px;
    white-space: nowrap;
  }
</style>

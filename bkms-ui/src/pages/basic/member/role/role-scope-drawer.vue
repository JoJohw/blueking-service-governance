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
  <Sideslider
    :is-show="isShow"
    :width="800"
    @update:is-show="emits('update:isShow', $event)"
  >
    <template #header>
      <DividerHeader
        :title="$t('编辑生效范围')"
        title-size="16"
      >
        <span class="font-normal">{{ $t('角色') }}：{{ role?.name || '--' }}</span>
      </DividerHeader>
    </template>
    <div class="px-[24px] pt-[18px]">
      <Alert
        v-if="notices.length"
        class="mb-[16px]"
        theme="warning"
      >
        <div
          v-for="notice in notices"
          :key="notice"
        >
          {{ notice }}
        </div>
      </Alert>
      <Form form-type="vertical">
        <ScopeForm
          ref="scopeRef"
          v-model="draft"
          :app-list="appList"
          :env-list="envList"
        />
      </Form>
    </div>
    <template #footer>
      <Button
        :loading="saving"
        theme="primary"
        @click="handleSubmit"
        >{{ $t('确定') }}</Button
      >
      <Button
        class="ml-[8px]"
        @click="emits('update:isShow', false)"
        >{{ $t('取消') }}</Button
      >
    </template>
  </Sideslider>
</template>

<script setup lang="ts">
  import { computed, reactive, ref, watch } from 'vue';

  import { Alert, Button, Form, Sideslider } from 'bkui-vue';
  import { useI18n } from 'vue-i18n';
  import { OBSERVATION_PERMISSION_KEY } from '~/common/permissions';

  import {
    type UpdateScopeParams,
    toAppScopeInput,
    toEnvScopeInput,
    useSpaceRoleUpdate,
  } from '../composables/use-space-role-update';
  import ScopeForm from './role-scope-form.vue';

  import type { AppInfoOutputObj } from '~/@types/v1/app';
  import type { EnvOutput } from '~/@types/v1/env';
  import type { SpaceRoleOutputObj } from '~/api/modules-temp/v1/space-roles.d';

  const props = defineProps<{
    appList: AppInfoOutputObj[];
    envList: EnvOutput[];
    isShow: boolean;
    role: null | SpaceRoleOutputObj;
  }>();

  const emits = defineEmits<{
    (e: 'update:isShow', value: boolean): void;
    (e: 'saved'): void;
  }>();

  const { t } = useI18n();
  const { updateScope } = useSpaceRoleUpdate();

  const saving = ref(false);
  const scopeRef = ref<InstanceType<typeof ScopeForm>>();
  const draft = reactive({
    appIDs: [] as string[],
    appMode: 'all' as 'all' | 'apps',
    envMode: 'all' as 'all' | 'envs' | 'types',
    envNames: [] as string[],
    envTypes: [] as string[],
  });

  const notices = computed(() => {
    const role = props.role;
    if (!role) return [];
    const items: string[] = [];
    if (role.members.length) items.push(t('修改后会同时影响这个角色下的 {0} 位成员。', [role.members.length]));
    if (role.permissions.includes(OBSERVATION_PERMISSION_KEY) && draft.appMode === 'apps') {
      items.push(t('观测数据只能按环境隔离，指定应用后，成员仍能看到所选环境里其他应用的观测数据。'));
    }
    return items;
  });

  async function handleSubmit() {
    const role = props.role;
    if (!role || role.builtin || !(await scopeRef.value?.validate())) return;
    saving.value = true;
    try {
      const envIDs = props.envList.filter(env => draft.envNames.includes(env.name || '')).map(env => env.id!);
      const params: UpdateScopeParams = {
        role,
        appScope: toAppScopeInput(draft.appMode, draft.appIDs),
        envScope: toEnvScopeInput(draft.envMode, envIDs, draft.envTypes),
      };
      await updateScope(params);
      emits('saved');
      emits('update:isShow', false);
    } finally {
      saving.value = false;
    }
  }

  watch(
    () => props.isShow,
    show => {
      if (!show || !props.role) return;
      Object.assign(draft, {
        appMode: props.role.appScope.mode,
        appIDs: props.role.appScope.apps.map(app => app.id),
        envMode: props.role.envScope.mode,
        envTypes: [...props.role.envScope.envTypes],
        envNames: props.role.envScope.envs.map(env => env.name),
      });
      scopeRef.value?.clearValidate();
    },
  );
</script>

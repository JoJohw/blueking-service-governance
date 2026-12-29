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

import { ref } from 'vue';

import { EnvService } from '~/api/modules/v1/env';
import { ENV_LIST } from '~/common/permissions';
import { useLoadStatus } from '~/composables/use-load-status';
import { useRequestDedup } from '~/composables/use-request-dedup';
import { useAppDetail } from '~/stores/app-detail';

import type { EnvOutput } from '~/@types/v1/env';

export interface AppEnvAccessOptions {
  withDeploy?: boolean;
}

/** 应用环境访问数据源：负责可见环境和可部署环境的按应用加载、缓存和请求保护。 */
export function createAppEnvAccessSource() {
  const appDetailStore = useAppDetail();
  const appID = ref('');
  const envList = ref<EnvOutput[]>([]);
  const deployableEnvNames = ref<Set<string>>(new Set());
  const envLoadStatus = useLoadStatus();
  const deployLoadStatus = useLoadStatus();
  const envRequestDedup = useRequestDedup<string>();
  const deployRequestDedup = useRequestDedup<string>();

  function toEnvNameSet(envs: EnvOutput[]) {
    return new Set(envs.map(env => env.name).filter((name): name is string => !!name));
  }

  function resetAppContext(targetAppID: string) {
    if (appID.value === targetAppID) return;

    // 让旧请求失效
    envRequestDedup.invalidate();
    deployRequestDedup.invalidate();

    // 清理旧应用数据
    appID.value = targetAppID;
    envList.value = [];
    deployableEnvNames.value = new Set();

    // 重置加载状态
    envLoadStatus.reset();
    deployLoadStatus.reset();
  }

  /** 可见环境列表失败时保留 error，不把失败伪装成空列表缓存。 */
  async function requestEnvList(targetAppID: string, seq: number) {
    envLoadStatus.start();
    try {
      const list = await EnvService.listAppEnvs({ appID: targetAppID });
      if (!envRequestDedup.isCurrent(seq)) return;
      envList.value = list;
      envLoadStatus.succeed();
    } catch {
      if (!envRequestDedup.isCurrent(seq)) return;
      envList.value = [];
      envLoadStatus.fail();
    }
  }

  /** 同一 app 的缓存或在途请求直接复用。 */
  async function loadEnvList(targetAppID: string) {
    if (envLoadStatus.isLoaded.value && !envLoadStatus.isError.value) return;
    await envRequestDedup.run(targetAppID, seq => requestEnvList(targetAppID, seq));
  }

  /** 可部署范围直接使用服务端 perm=deploy 结果，不由前端角色模板推导。 */
  async function requestDeployableEnvs(targetAppID: string, seq: number) {
    try {
      const list = await EnvService.listAppEnvs({ appID: targetAppID, perm: ENV_LIST.PERM_DEPLOY });
      if (!deployRequestDedup.isCurrent(seq)) return;
      deployableEnvNames.value = toEnvNameSet(list);
      deployLoadStatus.succeed();
    } catch {
      if (!deployRequestDedup.isCurrent(seq)) return;
      deployableEnvNames.value = new Set();
      deployLoadStatus.fail();
    }
  }

  /** 可部署范围同样复用已完成数据和在途请求。 */
  async function loadDeployableEnvs(targetAppID: string) {
    if (deployLoadStatus.isLoaded.value && !deployLoadStatus.isError.value) return;
    await deployRequestDedup.run(targetAppID, seq => {
      deployLoadStatus.start();
      return requestDeployableEnvs(targetAppID, seq);
    });
  }

  function updateEnvList(targetAppID: string, nextEnvList: EnvOutput[]) {
    if (appID.value !== targetAppID) return;
    envRequestDedup.invalidate();
    envList.value = nextEnvList;
    envLoadStatus.succeed();
  }

  function updateDeployableEnvs(targetAppID: string, nextEnvNames: string[]) {
    if (appID.value !== targetAppID) return;
    deployRequestDedup.invalidate();
    deployableEnvNames.value = new Set(nextEnvNames);
    deployLoadStatus.succeed();
  }

  /** 先同步 app 上下文，再按需加载可见环境和部署范围。 */
  async function loadAppEnvAccess(options: AppEnvAccessOptions = {}) {
    const targetAppID = appDetailStore.appID;
    if (!targetAppID) {
      resetAppContext('');
      return;
    }
    resetAppContext(targetAppID);
    await loadEnvList(targetAppID);
    if (options.withDeploy) await loadDeployableEnvs(targetAppID);
  }

  return {
    deployableEnvNames,
    deployLoadStatus,
    envList,
    envLoadStatus,
    loadAppEnvAccess,
    updateDeployableEnvs,
    updateEnvList,
  };
}

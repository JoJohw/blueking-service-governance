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

import { computed, ref } from 'vue';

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
  const deployableEnvList = ref<EnvOutput[]>([]);
  const deployableEnvNames = computed(
    () => new Set(deployableEnvList.value.map(env => env.name).filter((name): name is string => !!name)),
  );
  /**
   * WHY：loadStatus 描述请求走到哪一步，stale 描述已拿到的数据是否过期，两者需要分开维护。
   * REASON：
   * 1. 业务变更只代表缓存过期，不代表正在请求；若复用 loadStatus 表达失效，reset 会丢掉已加载结论，也无法准确表达「旧数据可用但需重拉」；
   * 2. 失效时只置 stale 可保留旧数据、重拉期间不闪空列表，而重拉的 loading 以及失败后「只能手动重试」的规则仍由 loadStatus 独立判断。
   */
  const envLoadStatus = useLoadStatus();
  const deployLoadStatus = useLoadStatus();
  const envStale = ref(false);
  const deployStale = ref(false);
  const envRequestDedup = useRequestDedup<string>();
  const deployRequestDedup = useRequestDedup<string>();

  /** 切换应用时清理旧环境范围和加载状态。 */
  function resetAppContext(targetAppID: string) {
    if (appID.value === targetAppID) return;

    // 让旧请求失效
    envRequestDedup.invalidate();
    deployRequestDedup.invalidate();

    // 清理旧应用数据
    appID.value = targetAppID;
    envList.value = [];
    deployableEnvList.value = [];

    // 重置加载状态与缓存有效性
    envLoadStatus.reset();
    deployLoadStatus.reset();
    envStale.value = false;
    deployStale.value = false;
  }

  /** 可见环境列表失败时保留 error，不把失败伪装成空列表缓存。 */
  async function requestEnvList(targetAppID: string, seq: number) {
    envLoadStatus.start();
    try {
      const list = await EnvService.listAppEnvs({ appID: targetAppID });
      if (!envRequestDedup.isCurrent(seq)) return;
      envList.value = list;
      envStale.value = false;
      envLoadStatus.succeed();
    } catch {
      if (!envRequestDedup.isCurrent(seq)) return;
      envList.value = [];
      envStale.value = true;
      envLoadStatus.fail();
    }
  }

  /** 可部署范围直接使用服务端 perm=deploy 结果，不由前端角色模板推导。 */
  async function requestDeployableEnvs(targetAppID: string, seq: number) {
    deployLoadStatus.start();
    try {
      const list = await EnvService.listAppEnvs({ appID: targetAppID, perm: ENV_LIST.PERM_DEPLOY });
      if (!deployRequestDedup.isCurrent(seq)) return;
      deployableEnvList.value = list;
      deployStale.value = false;
      deployLoadStatus.succeed();
    } catch {
      if (!deployRequestDedup.isCurrent(seq)) return;
      deployableEnvList.value = [];
      deployStale.value = true;
      deployLoadStatus.fail();
    }
  }

  /**
   * 标记缓存失效；保留旧数据并作废在途请求。
   * reload 为 true 时立即重拉两份数据，否则留待下次读取权限时按需加载。
   */
  async function invalidateAppEnvAccess({ reload = false }: { reload?: boolean } = {}) {
    envRequestDedup.invalidate();
    deployRequestDedup.invalidate();
    envStale.value = true;
    deployStale.value = true;
    if (reload) await loadAppEnvAccess({ withDeploy: true });
  }

  /** 先同步 app 上下文，再按需加载可见环境和部署范围。 */
  async function loadAppEnvAccess(options: AppEnvAccessOptions = {}) {
    const targetAppID = appDetailStore.appID;
    if (!targetAppID) {
      resetAppContext('');
      return;
    }
    resetAppContext(targetAppID);

    const shouldLoadEnvList = envStale.value || !envLoadStatus.isLoaded.value;
    const shouldLoadDeployableEnvs = options.withDeploy && (deployStale.value || !deployLoadStatus.isLoaded.value);

    const requests: Promise<void>[] = [];
    if (shouldLoadEnvList) {
      requests.push(envRequestDedup.run(targetAppID, seq => requestEnvList(targetAppID, seq)));
    }
    if (shouldLoadDeployableEnvs) {
      requests.push(deployRequestDedup.run(targetAppID, seq => requestDeployableEnvs(targetAppID, seq)));
    }
    await Promise.all(requests);
  }

  /** 权限环境数据统一取值入口：读前先确保缓存有效并触发必要加载。 */
  function readEnvAccess(options: AppEnvAccessOptions = { withDeploy: true }) {
    const withDeploy = options.withDeploy === true;
    if (!envLoadStatus.isError.value && (!withDeploy || !deployLoadStatus.isError.value)) {
      void loadAppEnvAccess({ withDeploy });
    }
    return {
      deployableEnvNames: deployableEnvNames.value,
      envList: envList.value,
      isLoading: envLoadStatus.isLoading.value || (withDeploy && deployLoadStatus.isLoading.value),
    };
  }

  return {
    deployLoadStatus,
    envLoadStatus,
    invalidateAppEnvAccess,
    loadAppEnvAccess,
    readEnvAccess,
  };
}

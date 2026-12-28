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
import { useLatestRequest } from '~/composables/use-latest-request';
import { useLoadStatus } from '~/composables/use-load-status';
import { useAppDetail } from '~/stores/app-detail';

import type { EnvOutput } from '~/@types/v1/env';

export interface AppEnvAccessOptions {
  withDeploy?: boolean;
}

interface PendingRequest {
  appID: string;
  promise: Promise<void>;
}

/** 应用环境访问数据源：负责可见环境和可部署环境的按应用加载、缓存和请求保护。 */
export function createAppEnvAccessSource() {
  const appDetailStore = useAppDetail();
  function toEnvNameSet(envs: EnvOutput[]) {
    return new Set(envs.map(env => env.name).filter((name): name is string => !!name));
  }
  // appID 只用于 source 内部识别缓存归属，不作为业务权限结果暴露。
  const appID = ref('');
  const envList = ref<EnvOutput[]>([]);
  const deployableEnvNames = ref<Set<string>>(new Set());
  // 环境列表和可部署范围的生命周期不同，分别维护加载状态。
  const envLoadStatus = useLoadStatus();
  const deployLoadStatus = useLoadStatus();
  // 两类请求分别守卫，避免一类数据刷新时误作废另一类请求。
  const envRequestGuard = useLatestRequest();
  const deployRequestGuard = useLatestRequest();
  // 同一 app 的并发调用共享在途请求，完成后才允许下一次重新加载。
  let pendingEnv: null | PendingRequest = null;
  let pendingDeploy: null | PendingRequest = null;

  function resetState(targetAppID: string) {
    appID.value = targetAppID;
    envList.value = [];
    deployableEnvNames.value = new Set();
  }

  /** 清空上下文和在途请求，供无 appID 或切换到空上下文时使用。 */
  function reset() {
    envRequestGuard.invalidate();
    deployRequestGuard.invalidate();
    pendingEnv = null;
    pendingDeploy = null;
    resetState('');
    envLoadStatus.reset();
    deployLoadStatus.reset();
  }

  /** 切换 app 时先清除旧上下文，迟到响应由 request guard 丢弃。 */
  function switchApp(targetAppID: string) {
    if (appID.value === targetAppID) return;
    envRequestGuard.invalidate();
    deployRequestGuard.invalidate();
    pendingEnv = null;
    pendingDeploy = null;
    resetState(targetAppID);
    envLoadStatus.reset();
    deployLoadStatus.reset();
  }

  /** 可见环境列表失败时保留 error，不把失败伪装成空列表缓存。 */
  async function requestEnvList(targetAppID: string, seq: number) {
    envLoadStatus.start();
    try {
      const list = await EnvService.listAppEnvs({ appID: targetAppID });
      if (!envRequestGuard.isCurrent(seq)) return;
      envList.value = list;
      envLoadStatus.succeed();
    } catch {
      if (!envRequestGuard.isCurrent(seq)) return;
      envList.value = [];
      envLoadStatus.fail();
    } finally {
      if (envRequestGuard.isCurrent(seq)) pendingEnv = null;
    }
  }

  /** 命中同 app 缓存或在途请求时复用，避免多个页面重复拉取可见环境。 */
  async function loadEnvList(targetAppID: string) {
    if (envLoadStatus.isLoaded.value) return;
    if (pendingEnv?.appID === targetAppID) return pendingEnv.promise;
    const seq = envRequestGuard.next();
    const promise = requestEnvList(targetAppID, seq);
    pendingEnv = { appID: targetAppID, promise };
    return promise;
  }

  /** 可部署范围直接使用服务端 perm=deploy 结果，不由前端角色模板推导。 */
  async function requestDeployableEnvs(targetAppID: string, seq: number) {
    try {
      const list = await EnvService.listAppEnvs({ appID: targetAppID, perm: ENV_LIST.PERM_DEPLOY });
      if (!deployRequestGuard.isCurrent(seq)) return;
      deployableEnvNames.value = toEnvNameSet(list);
      deployLoadStatus.succeed();
    } catch {
      if (!deployRequestGuard.isCurrent(seq)) return;
      deployableEnvNames.value = new Set();
      deployLoadStatus.fail();
    } finally {
      if (deployRequestGuard.isCurrent(seq)) pendingDeploy = null;
    }
  }

  /** 可部署范围只复用同 app 的在途请求，完成后下次按需重新获取。 */
  async function loadDeployableEnvs(targetAppID: string) {
    if (pendingDeploy?.appID === targetAppID) return pendingDeploy.promise;
    const seq = deployRequestGuard.next();
    deployLoadStatus.start();
    const promise = requestDeployableEnvs(targetAppID, seq);
    pendingDeploy = { appID: targetAppID, promise };
    return promise;
  }

  /** 普通环境页面只调用这条链路，不触发可部署范围请求。 */
  async function ensureAppEnvList(targetAppID = appDetailStore.appID) {
    if (!targetAppID) {
      reset();
      return;
    }
    switchApp(targetAppID);
    await loadEnvList(targetAppID);
  }

  /** 部署相关入口显式调用这条链路，按需加载服务端可部署范围。 */
  async function ensureDeployableEnvs(targetAppID = appDetailStore.appID) {
    if (!targetAppID) {
      reset();
      return;
    }
    switchApp(targetAppID);
    await loadDeployableEnvs(targetAppID);
  }

  /** 对外入口：默认只准备可见环境，withDeploy=true 时再准备部署范围。 */
  async function ensureAppEnvAccess(options: AppEnvAccessOptions = {}) {
    await ensureAppEnvList();
    if (options.withDeploy) await ensureDeployableEnvs();
  }

  /** 对外刷新入口：强制刷新可见环境，部署范围是否刷新由调用方显式决定。 */
  async function refreshAppEnvAccess(options: AppEnvAccessOptions = {}) {
    const targetAppID = appID.value || appDetailStore.appID;
    if (!targetAppID) return;
    switchApp(targetAppID);
    envRequestGuard.invalidate();
    pendingEnv = null;
    envLoadStatus.reset();
    await loadEnvList(targetAppID);
    if (options.withDeploy) await loadDeployableEnvs(targetAppID);
  }

  // 只暴露状态数据和两个对外命令，缓存键、请求守卫和细粒度加载方法保持私有。
  return {
    deployableEnvNames,
    deployLoadStatus,
    ensureAppEnvAccess,
    envList,
    envLoadStatus,
    refreshAppEnvAccess,
  };
}

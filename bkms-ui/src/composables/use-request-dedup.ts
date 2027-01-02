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
 * 单活跃上下文的请求守卫：同上下文并发请求复用同一个在途 promise，上下文切换后丢弃旧响应。
 *
 * 契约：
 * 1. 一个实例只服务一个数据源的一个上下文（如「当前 appID 的环境列表」）；
 * 2. 切换上下文前必须先调用 invalidate()，否则 run 会复用旧上下文的在途结果；
 * 3. next()/isCurrent() 保留给手动管理竞态的场景（如共享 loading 状态的保护）。
 */
export function useRequestDedup() {
  let sequence = 0;
  let pending: { promise: Promise<unknown> } | null = null;

  function next() {
    sequence += 1;
    return sequence;
  }

  function isCurrent(requestSequence: number) {
    return requestSequence === sequence;
  }

  /** 上下文切换或清理时调用：作废在途请求，下次 run 重新发起。 */
  function invalidate() {
    sequence += 1;
    pending = null;
  }

  /** 当前上下文的 single-flight：在途则复用，否则发起并登记，完成后自动清除。 */
  function run<Result>(request: (requestSequence: number) => Promise<Result>): Promise<Result> {
    if (pending) return pending.promise as Promise<Result>;
    const requestSequence = next();
    const promise = request(requestSequence).finally(() => {
      if (pending?.promise === promise) pending = null;
    });
    pending = { promise };
    return promise;
  }

  return { invalidate, isCurrent, next, run };
}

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

interface PendingRequest<Key, Result> {
  key: Key;
  promise: Promise<Result>;
}

/** 同 key 请求复用，并在上下文切换后丢弃旧响应。 */
export function useRequestDedup<Key>() {
  let sequence = 0;
  const pending = new Map<Key, PendingRequest<Key, unknown>>();

  function next() {
    sequence += 1;
    return sequence;
  }

  function invalidate() {
    sequence += 1;
    pending.clear();
  }

  function isCurrent(requestSequence: number) {
    return requestSequence === sequence;
  }

  function run<Result>(key: Key, request: (requestSequence: number) => Promise<Result>) {
    const existing = pending.get(key);
    if (existing) return existing.promise as Promise<Result>;

    const requestSequence = ++sequence;
    const promise = request(requestSequence).finally(() => {
      if (pending.get(key)?.promise === promise) pending.delete(key);
    });
    pending.set(key, { key, promise });
    return promise;
  }

  return { invalidate, isCurrent, next, run };
}

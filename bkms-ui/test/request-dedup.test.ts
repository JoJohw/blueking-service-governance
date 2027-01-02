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

import { describe, expect, it, vi } from 'vitest';
import { useRequestDedup } from '~/composables/use-request-dedup';

describe('useRequestDedup', () => {
  it('同上下文并发 run 复用同一个在途请求，完成后允许重新请求', async () => {
    const dedup = useRequestDedup();
    let resolveRequest!: (value: string) => void;
    const request = vi.fn(
      () =>
        new Promise<string>(resolve => {
          resolveRequest = resolve;
        }),
    );

    const first = dedup.run(() => request());
    const second = dedup.run(() => request());
    expect(second).toBe(first);
    resolveRequest('first');

    await expect(second).resolves.toBe('first');
    expect(request).toHaveBeenCalledTimes(1);

    await expect(dedup.run(() => Promise.resolve('second'))).resolves.toBe('second');
    expect(request).toHaveBeenCalledTimes(1);
    await first;
  });

  it('invalidate 后在途请求过期，新 run 重新发起且不再复用旧 promise', async () => {
    const dedup = useRequestDedup();
    let oldSequence = 0;
    let resolveOld!: (value: string) => void;
    const oldRequest = dedup.run(sequence => {
      oldSequence = sequence;
      return new Promise<string>(resolve => {
        resolveOld = resolve;
      });
    });

    dedup.invalidate();
    const newRequest = dedup.run(sequence => {
      expect(dedup.isCurrent(sequence)).toBe(true);
      return Promise.resolve('new');
    });

    resolveOld('old');
    await expect(oldRequest).resolves.toBe('old');
    await expect(newRequest).resolves.toBe('new');
    expect(dedup.isCurrent(oldSequence)).toBe(false);
  });

  it('共享 loading 状态用 next/isCurrent 保护，invalidate 后旧守卫失效', () => {
    const dedup = useRequestDedup();
    const seq = dedup.next();
    expect(dedup.isCurrent(seq)).toBe(true);

    dedup.invalidate();
    expect(dedup.isCurrent(seq)).toBe(false);
    expect(dedup.isCurrent(dedup.next())).toBe(true);
  });
});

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
  it('同 key 复用同一个在途请求，并在完成后允许重新请求', async () => {
    const dedup = useRequestDedup<string>();
    let resolveRequest!: (value: string) => void;
    const request = vi.fn(
      () =>
        new Promise<string>(resolve => {
          resolveRequest = resolve;
        }),
    );

    const first = dedup.run('app-a', () => request());
    const second = dedup.run('app-a', () => request());
    resolveRequest('first');

    await expect(second).resolves.toBe('first');
    expect(request).toHaveBeenCalledTimes(1);

    await expect(dedup.run('app-a', () => Promise.resolve('second'))).resolves.toBe('second');
    expect(request).toHaveBeenCalledTimes(1);
    await first;
  });

  it('上下文失效后，旧请求不再是当前请求', async () => {
    const dedup = useRequestDedup<string>();
    let oldSequence = 0;
    const oldRequest = dedup.run('app-a', sequence => {
      oldSequence = sequence;
      return Promise.resolve('old');
    });

    dedup.invalidate();
    const newRequest = dedup.run('app-b', sequence => {
      expect(dedup.isCurrent(sequence)).toBe(true);
      return Promise.resolve('new');
    });

    await expect(oldRequest).resolves.toBe('old');
    await expect(newRequest).resolves.toBe('new');
    expect(dedup.isCurrent(oldSequence)).toBe(false);
  });
});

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

import { render, screen } from '@testing-library/vue';
import { createPinia, setActivePinia } from 'pinia';
import { beforeAll, expect, it, vi } from 'vitest';
import WorkspaceBasic from '~/pages/basic/base-info/basic.vue';

import { i18nGlobalMocks, I18nTStub } from './helpers/mock-i18n';
import { installVxeShims } from './helpers/mock-table';

vi.mock('@blueking/table', async () => (await import('./helpers/mock-table')).tableMockFactory());
vi.mock('vue-i18n', async () => (await import('./helpers/mock-i18n')).i18nMockFactory());
vi.mock('vue-router', async () => (await import('./helpers/mock-router')).createRouterMock());
vi.mock('~/api/modules/v1', () => ({
  WorkspaceService: {
    getWorkspace: vi.fn().mockResolvedValue({ id: 'ws-1', state: 'Ready' }),
  },
}));
vi.mock('~/stores/space', () => ({
  useSpaceStore: () => ({
    currentSpace: 'ws-1',
    spaceState: { Ready: 'Ready' },
    getRepositoryTypeName: () => '',
  }),
}));

beforeAll(() => {
  installVxeShims();
});

it('成员管理已从基本信息页迁到独立页面', () => {
  const pinia = createPinia();
  setActivePinia(pinia);
  render(WorkspaceBasic, {
    global: {
      plugins: [pinia],
      mocks: i18nGlobalMocks,
      components: { 'i18n-t': I18nTStub },
      directives: { 'bk-tooltips': {} },
    },
  });

  expect(screen.queryByPlaceholderText('搜索用户名')).not.toBeInTheDocument();
  expect(screen.queryByText('成员管理')).not.toBeInTheDocument();
});

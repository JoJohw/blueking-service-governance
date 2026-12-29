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

import { i18n } from '~/modules/i18n';

import type { PermissionKey } from './catalog';

export type PermissionMessageInput =
  | { permission: PermissionKey; state: 'denied'; target?: PermissionMessageTarget }
  | { source: 'deployable-env' | 'env-list' | 'workspace'; state: 'error' }
  | { state: 'loading' };

export type PermissionMessageTarget = { displayName?: string; name?: string };

const ACTION_TEXT: Partial<Record<PermissionKey, string>> = {
  'app.observation.view': '查看观测数据',
  'env.delete': '删除',
  'env.deploy': '部署',
  'env.edit': '编辑',
};

export function buildPermissionMessage(input: PermissionMessageInput): string {
  if (input.state === 'loading') return translate('正在加载权限，请稍候。');
  if (input.state === 'error') {
    if (input.source === 'env-list') return translate('应用环境加载失败，请重试。');
    if (input.source === 'deployable-env') return translate('可部署环境加载失败，请重试。');
    return translate('权限加载失败，请重试。');
  }

  const action = getActionText(input.permission);
  if (input.target) {
    return translate('你暂无 {env} 环境的{action}权限，请联系空间管理员申请。', {
      action,
      env: input.target.displayName || input.target.name || translate('该环境'),
    });
  }
  return translate('你暂无{action}的权限，请联系空间管理员申请。', { action });
}

function getActionText(permission: PermissionKey) {
  return translate(ACTION_TEXT[permission] || permission);
}

function translate(key: string, values?: Record<string, number | string>) {
  return values ? i18n.global.t(key, values) : i18n.global.t(key);
}

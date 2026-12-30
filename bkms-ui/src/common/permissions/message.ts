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

/*
 * 置灰提示（Tips）：鼠标悬停在置灰按钮或选项上时显示对应原因。
 * 将「{环境类型}」和「{环境名称}」替换为页面实际显示的名称。
 *
 * | 置灰位置及条件 | 提示文案 |
 * | --- | --- |
 * | 新建环境：没有可创建的标准环境类型 | 你暂无创建标准环境的权限，请联系空间管理员申请。 |
 * | 新建环境 → 环境类型：该类型未授权 | 你暂无创建「{环境类型}」环境的权限，请联系空间管理员申请。 |
 * | 基本信息 → 删除应用：无当前应用的删除权限 | 你暂无删除该应用的权限，请联系空间管理员申请。 |
 * | 应用配置 → 更新策略 → 编辑：无当前应用的编辑权限 | 你暂无编辑该应用配置的权限，请联系空间管理员申请。 |
 * | 部署总览 → 部署：有可用环境，但均无部署权限 | 你暂无将该应用部署到任何环境的权限，请联系空间管理员申请。 |
 * | 实例列表 → 立即部署：无当前环境的部署权限 | 你暂无将该应用部署到「{环境名称}」的权限，请联系空间管理员申请。 |
 * | 部署总览 → 部署：当前应用没有可用环境 | 当前应用暂无可用环境，请先创建环境或联系空间管理员创建。 |
 * | 权限加载中 | 正在加载权限，请稍候。 |
 * | 权限加载失败 | 权限加载失败，请重试 |
 * | 应用环境列表加载失败 | 应用环境加载失败，请重试 |
 * | 可部署环境列表加载失败 | 可部署环境加载失败，请重试 |
 */

import { i18n } from '~/modules/i18n';

import { PERMISSION_KEY } from './catalog';

import type { PermissionKey } from './catalog';

/** 拒绝提示按是否有具体目标分为通用动作和目标动作两种文案。 */
export type DeniedPermissionTip = {
  default: PermissionTip;
  targeted?: PermissionTip;
};

export type PermissionErrorSource = Extract<PermissionMessageInput, { state: 'error' }>['source'];

export type PermissionMessageInput =
  | { permission: PermissionKey; reason?: 'no-app-env'; state: 'denied'; target?: PermissionMessageTarget }
  | { source: 'deployable-env' | 'env-list' | 'workspace'; state: 'error' }
  | { state: 'loading' };

export type PermissionMessageTarget = { displayName?: string; name?: string };

/** 动作先独立翻译，再注入提示模板，支持动作自身包含 {env} 占位符。 */
export type PermissionTip = {
  action?: string;
  template: string;
};

const DENIED_TEMPLATE = '你暂无{action}的权限，请联系空间管理员申请。';

/** 不依赖具体权限 key 的固定提示。 */
const STATIC_TIPS = {
  loading: { template: '正在加载权限，请稍候。' },
  noAppEnv: { template: '当前应用暂无可用环境，请先创建环境或联系空间管理员创建。' },
} satisfies Record<'loading' | 'noAppEnv', PermissionTip>;

/** 按错误来源集中维护；{action} 由「请重试」按钮渲染，整句与单据文案一致。新增来源时由 Record 约束同步补齐文案。 */
const ERROR_TIPS: Record<PermissionErrorSource, PermissionTip> = {
  'deployable-env': { action: '请重试', template: '可部署环境加载失败，{action}' },
  'env-list': { action: '请重试', template: '应用环境加载失败，{action}' },
  workspace: { action: '请重试', template: '权限加载失败，{action}' },
};

/** 供浮层重试入口按来源取词条：template 作为 i18n-t 的 keypath，{action} 插槽渲染为重试按钮。 */
export function getPermissionErrorTip(source: PermissionErrorSource): PermissionTip {
  return ERROR_TIPS[source];
}

/** 仅配置有专属提示的权限，其余权限统一走 FALLBACK_ACTION。 */
const DENIED_TIPS: Partial<Record<PermissionKey, DeniedPermissionTip>> = {
  [PERMISSION_KEY.ENV_CREATE]: {
    default: { action: '创建标准环境', template: DENIED_TEMPLATE },
    targeted: { action: '创建「{env}」环境', template: DENIED_TEMPLATE },
  },
  [PERMISSION_KEY.APP_DELETE]: {
    default: { action: '删除该应用', template: DENIED_TEMPLATE },
  },
  [PERMISSION_KEY.APP_EDIT]: {
    default: { action: '编辑该应用配置', template: DENIED_TEMPLATE },
  },
  [PERMISSION_KEY.ENV_DEPLOY]: {
    default: { action: '将该应用部署到任何环境', template: DENIED_TEMPLATE },
    targeted: { action: '将该应用部署到「{env}」', template: DENIED_TEMPLATE },
  },
};

/** 未配置专属提示的已知权限动作文案兜底；未收录权限仍回退到原始 key。 */
const FALLBACK_ACTION: Partial<Record<PermissionKey, string>> = {
  [PERMISSION_KEY.APP_OBSERVATION_VIEW]: '查看观测数据',
  [PERMISSION_KEY.ENV_DELETE]: '删除',
  [PERMISSION_KEY.ENV_EDIT]: '编辑',
};

export function buildPermissionMessage(input: PermissionMessageInput): string {
  const tip = resolveTip(input);
  if (tip) return renderTip(tip, input.state === 'denied' ? input.target : undefined);
  if (input.state !== 'denied') return '';

  return renderTip({
    action: FALLBACK_ACTION[input.permission] || input.permission,
    template: DENIED_TEMPLATE,
  });
}

/** 统一处理动作翻译与目标名称注入，避免各类提示重复实现。 */
function renderTip(tip: PermissionTip, target?: PermissionMessageTarget): string {
  if (!tip.action) return translate(tip.template);

  const env = target?.displayName || target?.name || '';
  const action = translate(tip.action, env ? { env } : undefined);
  return translate(tip.template, { action });
}

/** 先处理状态级提示，再处理按权限 key 区分的拒绝提示。 */
function resolveTip(input: PermissionMessageInput): null | PermissionTip {
  if (input.state === 'loading') return STATIC_TIPS.loading;
  if (input.state === 'error') return ERROR_TIPS[input.source];
  if (input.reason === 'no-app-env') return STATIC_TIPS.noAppEnv;

  const deniedTip = DENIED_TIPS[input.permission];
  if (!deniedTip) return null;

  const hasTarget = Boolean(input.target?.displayName || input.target?.name);
  return hasTarget && deniedTip.targeted ? deniedTip.targeted : deniedTip.default;
}

function translate(key: string, values?: Record<string, number | string>) {
  return values ? i18n.global.t(key, values) : i18n.global.t(key);
}

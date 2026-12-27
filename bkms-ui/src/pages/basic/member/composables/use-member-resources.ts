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

import { type InjectionKey, type Ref, inject, provide } from 'vue';

import type { AppInfoOutputObj } from '~/@types/v1/app';
import type { EnvOutput } from '~/@types/v1/env';

/** 成员页面共享的应用与环境候选列表 */
export interface MemberResources {
  appList: Ref<AppInfoOutputObj[]>;
  envList: Ref<EnvOutput[]>;
}

export const MEMBER_RESOURCES_KEY: InjectionKey<MemberResources> = Symbol('memberResources');

/** 由成员页面提供应用与环境候选列表 */
export function provideMemberResources(resources: MemberResources) {
  provide(MEMBER_RESOURCES_KEY, resources);
}

/** 获取成员页面提供的应用与环境候选列表 */
export function useMemberResources(): MemberResources {
  const resources = inject(MEMBER_RESOURCES_KEY);
  if (!resources) {
    throw new Error('useMemberResources must be used within a member page provider');
  }
  return resources;
}

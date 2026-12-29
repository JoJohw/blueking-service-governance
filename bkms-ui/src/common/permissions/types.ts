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

import type { PERMISSION_KEY, PermissionKey } from './catalog';
import type { EnvOutput } from '~/@types/v1/env';

export type PermissionEnvTarget = EnvOutput & Required<Pick<EnvOutput, 'id' | 'name'>>;

export type PermissionTarget<K extends PermissionKey> = PermissionTargetMap[K];

/**
 * 将权限 key 映射到对应的判定 target。
 *
 * - 空间级和应用创建权限不需要 target。
 * - 应用级权限默认使用当前应用，也支持传入指定 appID。
 * - 创建环境权限可选传入环境类型。
 * - 部署权限可判断当前应用整体，或传入具体环境。
 * - 其他环境权限必须传入环境对象。
 */
export type PermissionTargetMap = {
  [K in PermissionKey]: K extends
    | typeof PERMISSION_KEY.APP_CREATE
    | typeof PERMISSION_KEY.SPACE_DELETE
    | typeof PERMISSION_KEY.SPACE_EDIT
    | typeof PERMISSION_KEY.SPACE_VIEW
    ? undefined
    : K extends typeof PERMISSION_KEY.APP_DELETE | typeof PERMISSION_KEY.APP_EDIT | typeof PERMISSION_KEY.APP_VIEW
      ? undefined | { appID: string }
      : K extends typeof PERMISSION_KEY.ENV_CREATE
        ? undefined | { envType?: string }
        : K extends typeof PERMISSION_KEY.ENV_DEPLOY
          ? PermissionEnvTarget | undefined
          : PermissionEnvTarget;
};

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

/* eslint-disable */
// 临时手写：GET /workspaces/{workspaceID} 原有的 workspace 接口新增 currentUserIsSpaceAdmin。
// 后端 swagger 更新后，删除 modules-temp，以 gen:api:v1 生成的 workspace 类型为准。

import type { WorkspaceDetailOutputObj } from '~/@types/v1/workspace';

export type WorkspaceDetailWithAdminOutputObj = WorkspaceDetailOutputObj & {
  currentUserIsSpaceAdmin: boolean;
};

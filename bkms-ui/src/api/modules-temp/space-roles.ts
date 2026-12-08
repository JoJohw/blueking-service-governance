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
// 临时接口层：结构与 gen-api-v1 输出保持一致，字段以后端对接文档为准。
// 后端 swagger 更新后可删除 modules-temp，改用 pnpm gen:api:v1 生成结果。
export { SpaceRoleService } from './v1/space-roles';

export type {
  AddSpaceRoleUsersRequest,
  AddWorkspaceRoleUserRequest,
  CreateSpaceRoleRequest,
  DeleteSpaceRoleRequest,
  EmptyOutput,
  EnvDeployerOutputObj,
  EnvDeployersOutputObj,
  ListEnvDeployersRequest,
  ListSpaceRoleUsersRequest,
  ListSpaceRolesRequest,
  ListWorkspaceUsersRequest,
  RemoveSpaceRoleUserRequest,
  RemoveWorkspaceUserRequest,
  SpaceRoleAppMode,
  SpaceRoleAppRef,
  SpaceRoleAppScope,
  SpaceRoleAppScopeInput,
  SpaceRoleEnvMode,
  SpaceRoleEnvRef,
  SpaceRoleEnvScope,
  SpaceRoleEnvScopeInput,
  SpaceRoleInput,
  SpaceRoleListOutput,
  SpaceRoleOutputObj,
  SpaceRoleRef,
  UpdateSpaceRoleInput,
  UpdateSpaceRoleRequest,
  WorkspaceMemberOutputObj,
} from './v1/space-roles.d';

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
// 临时手写：bkms-server swagger 尚未包含这些接口；字段以后端对接文档为准。
// 后端 swagger 更新后可删除本目录，改用 gen:api:v1 生成结果。

export type EmptyOutput = Record<string, never>;

export type SpaceRoleAppMode = 'all' | 'apps';
export type SpaceRoleEnvMode = 'all' | 'envs' | 'types';

export interface SpaceRoleAppRef {
  id: string;
  name: string;
}

export interface SpaceRoleEnvRef {
  id: string;
  name: string;
  type: string;
}

export interface SpaceRoleRef {
  builtin: boolean;
  id: string;
  name: string;
  roleCode: string;
}

/** 响应：appIDs 在后端展示为 apps */
export interface SpaceRoleAppScope {
  apps: SpaceRoleAppRef[];
  mode: SpaceRoleAppMode;
}


/** 请求：指定应用时传 appIDs */
export interface SpaceRoleAppScopeInput {
  appIDs?: string[];
  mode: SpaceRoleAppMode;
}

/** 响应：指定环境在后端展示为 envs */
export interface SpaceRoleEnvScope {
  envs: SpaceRoleEnvRef[];
  envTypes: string[];
  mode: SpaceRoleEnvMode;
}

/** 请求：指定环境时传标准环境 ID */
export interface SpaceRoleEnvScopeInput {
  envIDs?: string[];
  envTypes?: string[];
  mode: SpaceRoleEnvMode;
}

export interface SpaceRoleOutputObj {
  appScope: SpaceRoleAppScope;
  builtin: boolean;
  description?: string;
  envScope: SpaceRoleEnvScope;
  id: string;
  memberCount: number;
  members: string[];
  name: string;
  permissions: string[];
  roleCode: string;
}

export interface SpaceRoleListOutput {
  data: SpaceRoleOutputObj[];
  permissions: string[];
}

export interface SpaceRoleInput {
  appScope?: SpaceRoleAppScopeInput;
  cloneFrom?: string;
  description?: string;
  envScope?: SpaceRoleEnvScopeInput;
  members?: string[];
  name?: string;
  permissions?: string[];
}

export interface UpdateSpaceRoleInput {
  appScope: SpaceRoleAppScopeInput;
  description?: string;
  envScope: SpaceRoleEnvScopeInput;
  name: string;
  permissions: string[];
}

export interface WorkspaceMemberOutputObj {
  appScope: {
    all: boolean;
    apps: SpaceRoleAppRef[];
  };
  canDeploy: boolean;
  envScope: {
    all: boolean;
    envs: SpaceRoleEnvRef[];
    envTypes: string[];
  };
  roles: SpaceRoleRef[];
  username: string;
}

/** 成员列表项（成员视角），与 WorkspaceMemberOutputObj 同一份结构 */
export type WorkspaceUserOutputObj = WorkspaceMemberOutputObj;

/** 成员所属角色引用 */
export type WorkspaceUserRoleRef = SpaceRoleRef;

export interface EnvDeployerOutputObj {
  allApps: boolean;
  apps: SpaceRoleAppRef[];
  roles: SpaceRoleRef[];
  username: string;
}

export interface EnvDeployersOutputObj {
  deployers: EnvDeployerOutputObj[];
  envID: string;
  envName: string;
}

export interface ListSpaceRolesRequest {
  workspaceID: string;
}

export type CreateSpaceRoleRequest = SpaceRoleInput & {
  workspaceID: string;
};

export type UpdateSpaceRoleRequest = UpdateSpaceRoleInput & {
  roleCode: string;
  workspaceID: string;
};

export interface DeleteSpaceRoleRequest {
  roleCode: string;
  workspaceID: string;
}

export interface ListSpaceRoleUsersRequest {
  roleCode: string;
  workspaceID: string;
}

export type AddSpaceRoleUsersRequest = {
  userIDs: string[];
} & ListSpaceRoleUsersRequest;

export type AddWorkspaceRoleUserRequest = AddSpaceRoleUsersRequest;

export interface RemoveSpaceRoleUserRequest {
  roleCode: string;
  userID: string;
  workspaceID: string;
}

export interface ListWorkspaceUsersRequest {
  roleCode?: string;
  workspaceID: string;
}

export interface RemoveWorkspaceUserRequest {
  userID: string;
  workspaceID: string;
}

export interface ListEnvDeployersRequest {
  workspaceID: string;
}

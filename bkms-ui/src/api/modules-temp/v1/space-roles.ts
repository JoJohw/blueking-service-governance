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
// 临时手写接口层：结构与 gen-api-v1 输出保持一致。
// 后端 swagger 更新后，删除 modules-temp，改用 pnpm gen:api:v1 生成结果。
import type { Config } from '~/api/interceptors';
import type { NoInfer } from '~/api/ts-helpers';
import { v1Fetch } from '~/api/clients';
import type {
  AddWorkspaceRoleUserRequest,
  CreateSpaceRoleRequest,
  DeleteSpaceRoleRequest,
  EmptyOutput,
  EnvDeployersOutputObj,
  ListEnvDeployersRequest,
  ListSpaceRoleUsersRequest,
  ListSpaceRolesRequest,
  ListWorkspaceUsersRequest,
  RemoveSpaceRoleUserRequest,
  RemoveWorkspaceUserRequest,
  SpaceRoleListOutput,
  SpaceRoleOutputObj,
  UpdateSpaceRoleRequest,
  WorkspaceMemberOutputObj,
} from './space-roles.d';

export const SpaceRoleService = {
  /**
   * 角色列表（含权限项清单）
   *
   * @method GET
   * @path /workspaces/{workspaceID}/roles
   * @response 200 SpaceRoleListOutput OK
   */
  listSpaceRoles: async <Request extends ListSpaceRolesRequest = ListSpaceRolesRequest, ResponseData = SpaceRoleListOutput>(
    params?: NoInfer<Request>,
    config?: Config,
  ) => await v1Fetch.get<Request, ResponseData>('/workspaces/{workspaceID}/roles')(params, { ...config, needRes: true }),

  /**
   * 新建 / 克隆自定义角色
   *
   * @method POST
   * @path /workspaces/{workspaceID}/roles
   * @response 200 SpaceRoleOutputObj OK
   */
  createSpaceRole: async <Request extends CreateSpaceRoleRequest = CreateSpaceRoleRequest, ResponseData = SpaceRoleOutputObj>(
    params?: NoInfer<Request>,
    config?: Config,
  ) => await v1Fetch.post<Request, ResponseData>('/workspaces/{workspaceID}/roles')(params, config),

  /**
   * 修改自定义角色
   *
   * @method PUT
   * @path /workspaces/{workspaceID}/roles/{roleCode}
   * @response 200 EmptyOutput OK
   */
  updateSpaceRole: async <Request extends UpdateSpaceRoleRequest = UpdateSpaceRoleRequest, ResponseData = EmptyOutput>(
    params?: NoInfer<Request>,
    config?: Config,
  ) => await v1Fetch.put<Request, ResponseData>('/workspaces/{workspaceID}/roles/{roleCode}')(params, config),

  /**
   * 删除自定义角色
   *
   * @method DELETE
   * @path /workspaces/{workspaceID}/roles/{roleCode}
   * @response 200 EmptyOutput OK
   */
  deleteSpaceRole: async <Request extends DeleteSpaceRoleRequest = DeleteSpaceRoleRequest, ResponseData = EmptyOutput>(
    params?: NoInfer<Request>,
    config?: Config,
  ) => await v1Fetch.delete<Request, ResponseData>('/workspaces/{workspaceID}/roles/{roleCode}')(params, config),

  /**
   * 查看角色成员
   *
   * @method GET
   * @path /workspaces/{workspaceID}/roles/{roleCode}/users
   * @response 200 ListRoleUsersOutput OK
   */
  listRoleUsers: async <Request extends ListSpaceRoleUsersRequest = ListSpaceRoleUsersRequest, ResponseData = string[]>(
    params?: NoInfer<Request>,
    config?: Config,
  ) => await v1Fetch.get<Request, ResponseData>('/workspaces/{workspaceID}/roles/{roleCode}/users')(params, config),

  /**
   * 给角色添加成员
   *
   * @method POST
   * @path /workspaces/{workspaceID}/roles/{roleCode}/users
   * @response 200 EmptyOutput OK
   */
  addWorkspaceRoleUser: async <Request extends AddWorkspaceRoleUserRequest = AddWorkspaceRoleUserRequest, ResponseData = EmptyOutput>(
    params?: NoInfer<Request>,
    config?: Config,
  ) => await v1Fetch.post<Request, ResponseData>('/workspaces/{workspaceID}/roles/{roleCode}/users')(params, config),

  /**
   * 把成员移出某个角色
   *
   * @method DELETE
   * @path /workspaces/{workspaceID}/roles/{roleCode}/users/{userID}
   * @response 200 EmptyOutput OK
   */
  removeRoleUser: async <Request extends RemoveSpaceRoleUserRequest = RemoveSpaceRoleUserRequest, ResponseData = EmptyOutput>(
    params?: NoInfer<Request>,
    config?: Config,
  ) => await v1Fetch.delete<Request, ResponseData>('/workspaces/{workspaceID}/roles/{roleCode}/users/{userID}')(params, config),

  /**
   * 成员视角列表，可按角色筛选
   *
   * @method GET
   * @path /workspaces/{workspaceID}/users
   * @response 200 ListWorkspaceUsersOutput OK
   */
  listWorkspaceUsers: async <Request extends ListWorkspaceUsersRequest = ListWorkspaceUsersRequest, ResponseData = WorkspaceMemberOutputObj[]>(
    params?: NoInfer<Request>,
    config?: Config,
  ) => await v1Fetch.get<Request, ResponseData>('/workspaces/{workspaceID}/users')(params, config),

  /**
   * 把成员移出空间全部角色
   *
   * @method DELETE
   * @path /workspaces/{workspaceID}/users/{userID}
   * @response 200 EmptyOutput OK
   */
  removeWorkspaceUser: async <Request extends RemoveWorkspaceUserRequest = RemoveWorkspaceUserRequest, ResponseData = EmptyOutput>(
    params?: NoInfer<Request>,
    config?: Config,
  ) => await v1Fetch.delete<Request, ResponseData>('/workspaces/{workspaceID}/users/{userID}')(params, config),

  /**
   * 各标准环境的可部署人员
   *
   * @method GET
   * @path /workspaces/{workspaceID}/env-deployers
   * @response 200 ListEnvDeployersOutput OK
   */
  listEnvDeployers: async <Request extends ListEnvDeployersRequest = ListEnvDeployersRequest, ResponseData = EnvDeployersOutputObj[]>(
    params?: NoInfer<Request>,
    config?: Config,
  ) => await v1Fetch.get<Request, ResponseData>('/workspaces/{workspaceID}/env-deployers')(params, config),
};

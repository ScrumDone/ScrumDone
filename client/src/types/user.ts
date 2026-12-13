export type UserSummary = {
  id: string;
  name: string;
};

export type UserQueryParams = {
  page?: number;
  limit?: number;
};


export type UserUpdateDto = {
  name?: string | null;   
};

export type UserUpdateAsAdminDto = {
  name?: string | null;
  userName?: string | null;
  email?: string | null;
};

export type UserAddRolesDto = {
  rolesIds: string[];     // camelCase z RolesIds
};

export type RoleSummary = {
  id: string;
  name: string;
};
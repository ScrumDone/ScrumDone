export type UserSummary = {
  id: string;
  name: string;
  profilePictureUrl?: string | null;
};

/** Użytkownik z listy GET /api/users. */
export type UserListItem = UserSummary & {
  /** Podawane tylko adminowi, dla innych null. */
  isBlocked?: boolean | null;
};

export type UserQueryParams = {
  page?: number;
  limit?: number;
};


/** PATCH /api/users/current — zwykły user może zmienić tylko imię. */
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
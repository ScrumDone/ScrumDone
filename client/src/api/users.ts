import { apiDelete, apiGet, apiPatch, apiPut, apiPutForm } from './client';
import type { PagedResult } from '../types/api';
import type {
  RoleSummary,
  UserAddRolesDto,
  UserListItem,
  UserQueryParams,
  UserSummary,
  UserUpdateAsAdminDto,
  UserUpdateDto,
} from '../types/user';

/** Lista użytkowników (paginowana) — GET /api/users */
export function getUsers(params: UserQueryParams = {}) {
  const { page = 1, limit = 10 } = params;
  return apiGet<PagedResult<UserListItem>>('/api/users', { page, limit });
}

/** Jeden użytkownik po id — GET /api/users/{id} */
export function getUser(id: string) {
  return apiGet<UserSummary>(`/api/users/${id}`);
}

/** Zalogowany użytkownik (prawdziwe id + imię) — GET /api/users/current */
export function getCurrentUser() {
  return apiGet<UserSummary>('/api/users/current');
}

/** Edycja własnego imienia — PATCH /api/users/current */
export function updateCurrentUser(dto: UserUpdateDto) {
  return apiPatch<UserSummary, UserUpdateDto>('/api/users/current', dto);
}

/** Upload zdjęcia profilowego — PUT /api/users/current/profile-picture */
export function uploadCurrentProfilePicture(file: File) {
  const formData = new FormData();
  formData.append('File', file);
  return apiPutForm<UserSummary>('/api/users/current/profile-picture', formData);
}

/** Usunięcie zdjęcia profilowego — DELETE /api/users/current/profile-picture */
export function deleteCurrentProfilePicture() {
  return apiDelete('/api/users/current/profile-picture');
}

/** Admin: edycja imienia / loginu / maila — PATCH /api/users/{id} */
export function adminUpdateUser(id: string, dto: UserUpdateAsAdminDto) {
  return apiPatch<UserSummary, UserUpdateAsAdminDto>(`/api/users/${id}`, dto);
}

/**
 * Admin: blokada konta — PUT /api/users/{id}/block
 * Backend nie oczekuje body; apiPut zawsze stringifikuje argument,
 * więc wysyłamy null (jak testy API: PutAsync(..., null)).
 */
export function blockUser(id: string) {
  return apiPut<void, null>(`/api/users/${id}/block`, null);
}

/** Admin: odblokowanie konta — PUT /api/users/{id}/unblock */
export function unblockUser(id: string) {
  return apiPut<void, null>(`/api/users/${id}/unblock`, null);
}

/**
 * Admin: zastąpienie zestawu ról — PUT /api/users/{id}/roles
 * Body: { rolesIds: string[] } — pełna lista id ról, nie „dodaj jedną”.
 */
export function setUserRoles(id: string, dto: UserAddRolesDto) {
  return apiPut<RoleSummary[], UserAddRolesDto>(`/api/users/${id}/roles`, dto);
}

/** Admin: obecne role użytkownika — GET /api/users/{id}/roles */
export function getUserRoles(id: string) {
  return apiGet<RoleSummary[]>(`/api/users/${id}/roles`);
}

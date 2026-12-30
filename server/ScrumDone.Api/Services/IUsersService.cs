using ScrumDone.Api.DTOs.Auth;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Users;
using System;
using System.Collections.Generic;
using System.Threading.Tasks;


namespace ScrumDone.Api.Services
{
    public interface IUsersService
    {
        Task<PagedResultDto<UserSummaryDto>> GetUsersAsync(UserQueryDto query);

        Task<UserSummaryDto> GetUserAsync(Guid userId);
        
        Task<UserSummaryDto> EditUserAsync(Guid userId, UserUpdateDto dto);
        
        Task<UserSummaryDto> EditUserAsAdminAsync(Guid userId, UserUpdateAsAdminDto dto);

        Task BlockUserAsync(Guid userId);

        /// <summary>Role użytkownika. Brak użytkownika = NotFoundException (404).</summary>
        Task<IEnumerable<RoleDto>> GetRolesOfUserAsync(Guid userId);

        /// <summary>
        /// Zastępuje zestaw ról użytkownika. <paramref name="currentUserId"/> = kto wykonuje zmianę;
        /// nie może odebrać roli Admin samemu sobie (BadRequestException, 400).
        /// </summary>
        Task<IEnumerable<RoleDto>> ModifyRolesAsync(Guid id, UserAddRolesDto dto, Guid? currentUserId);

        // Task<UserSummaryDto> GetUserByIdAsync(Guid id); 
        
        // Task<UserSummaryDto> CreateUserAsync(UserCreateDto dto);
        
        // Task<UserSummaryDto> UpdateUserAsync(Guid id, UserUpdateDto dto);
        
        // Task DeleteUserAsync(Guid id);
        
        // Task<IEnumerable<UserPermissionDto>> GetUserRolesAsync();
    }
}
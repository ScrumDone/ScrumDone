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
        /// <summary><paramref name="includeBlocked"/> = czy podać, kto jest zablokowany (tylko dla admina).</summary>
        Task<PagedResultDto<UserListItemDto>> GetUsersAsync(UserQueryDto query, bool includeBlocked);

        Task<UserSummaryDto> GetUserAsync(Guid userId);
        
        Task<UserSummaryDto> EditUserAsync(Guid userId, UserUpdateDto dto);
        
        Task<UserSummaryDto> EditUserAsAdminAsync(Guid userId, UserUpdateAsAdminDto dto);

        /// <summary>Blokuje i wylogowuje konto. Własnego konta nie można zablokować (BadRequestException, 400).</summary>
        Task BlockUserAsync(Guid userId, Guid currentUserId);

        /// <summary>Przywraca możliwość logowania. Dla niezablokowanego konta nic nie zmienia.</summary>
        Task UnblockUserAsync(Guid userId);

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
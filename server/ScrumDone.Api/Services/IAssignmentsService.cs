using FluentValidation;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using ScrumDone.Api.DTOs.Assignments;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Companies;
using ScrumDone.Api.DTOs.Messages;
using ScrumDone.Api.DTOs.Users;

namespace ScrumDone.Api.Services
{
    public interface IAssignmentsService
    {
        //Assignments
        Task<PagedResultDto<AssignmentListItemDto>> GetAssignmentsAsync(AssignmentQueryDto query, Guid? userId = null);

        Task<AssignmentDetailDto> GetAssignmentByIdAsync(Guid id, Guid? userId = null);


        Task<AssignmentDetailDto> CreateAssignmentAsync(AssignmentCreateDto dto, Guid userId);

        Task<AssignmentDetailDto> UpdateAssignmentAsync(Guid id, AssignmentUpdateDto dto, Guid userId);
        Task<AssignmentDetailDto> MinimalUpdateAssignmentAsync(Guid id, AssignmentUpdateDto dto, Guid userId);

        Task DeleteAssignmentAsync(Guid id, Guid userId);

        Task<AssignmentFamilyDto> GetFamilyAsync(Guid id, Guid? userId = null);

        Task<IEnumerable<UserSummaryDto>> UpdateAssigneesAsync(Guid id, AssignmentAssigneesUpdateDto dto, Guid userId);
        Task<IEnumerable<AssignmentLabelDto>> UpdateLabelsAsync(Guid id, AssignmentLabelsUpdateDto dto, Guid? userId = null);

        Task<PagedResultDto<MessageDto>> GetMessagesForAssignmentAsync(Guid id, MessagesQueryDto query, Guid userId, bool isStandardUser);
        Task<MessageDto> CreateMessageForAssignmentAsync(Guid id, MessageCreateDto dto, Guid authorId);
        Task<MessageDto> CreateMessageWithFilesAsync(
            Guid id, MessageCreateDto dto, IReadOnlyList<IFormFile> files, Guid authorId, CancellationToken ct);

        Task<IEnumerable<AssignmentStatusDto>> GetStatusesAsync();
        Task<IEnumerable<AssignmentPriorityDto>> GetPrioritiesAsync();
    }
}

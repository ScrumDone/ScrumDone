using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Notifications;

namespace ScrumDone.Api.Services
{
    public interface INotificationsService
    {
        Task<PagedResultDto<NotificationDto>> GetNotificationsAsync(NotificationQueryDto query, Guid userId);
        Task MarkAsReadAsync(Guid id, Guid userId);
        Task MarkAllAsReadAsync(Guid userId);

        // Call it after the change itself is saved. Never throws: a failed notification must not break the action.
        // With a resourceId, unread notifications of the same type and resource are grouped into one.
        Task NotifyAsync(
            string typeName, IEnumerable<Guid> userIds, Guid? authorId, Guid? resourceId, params NotificationItem[] items);

        Task SendDeadlineRemindersAsync(DateTimeOffset now);
    }
}
